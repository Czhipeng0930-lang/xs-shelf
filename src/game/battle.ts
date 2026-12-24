import { GUESTS, KINDS, MAX_TIER, TIER_POWER, type GuestKind, type KindId, type Tier } from './kinds';
import { demandOf, waveOf, type LevelDef, type Wave } from './levels';
import { along, bayCenter, coverage, pathLength, type Pt } from './maps';
import { PERK_IDS, PERKS, type PerkId } from './perks';
import { createRng, type Rng } from './rng';

/**
 * 一局营业：顾客一波波从后墙进来，沿通道往正门走。
 * 货架把货递到顾客手上，要的东西买够了就高高兴兴付钱；没买够就走出正门，掉一点口碑。
 * 两件一样的货架合成更高一级。口碑掉光就关门。
 * 纯逻辑，不碰画面；同样的种子 + 同样的操作时刻，结果一定相同。
 */

export const RULES = {
  offers: 3,
  /** 每进一次货，下一次贵这么多 */
  inflation: 2,
  reroll: 6,
  /** 两波之间留多久 */
  rest: 4.5,
  /** 提前叫下一波，每省一秒给多少 */
  hurry: 3,
  /** 攒满一次大促要接待多少（按街坊算） */
  fever: 15,
  feverTime: 5,
  feverRate: 2,
  /** 拆货架退多少 */
  refund: 0.6,
  /** 刚合成的货架要理货，停这么久 */
  setup: 0.7,
  stun: 2.6,
  /** 第几波后挑一项本事 */
  perkEvery: 2,
  /** 求街坊再给一次机会，回几点口碑 */
  plea: 2,
  crit: 3,
  /** 点货架吆喝：店员跑过去，这一件猛出货一阵，隔一会儿才能再喊 */
  shout: 3.5,
  shoutRate: 2.6,
  shoutEvery: 7,
} as const;

export interface Shelf {
  id: number;
  kind: KindId;
  tier: Tier;
  /** 买下它总共花了多少，拆的时候按这个退 */
  paid: number;
  cool: number;
  stun: number;
  /** 正被吆喝，还剩几秒 */
  hot: number;
  /** 一共卖出多少，结算时看谁是台柱子 */
  sold: number;
  hits: number;
}

export interface Guest {
  id: number;
  kind: GuestKind;
  /** 还想买多少 / 一共想买多少 */
  want: number;
  full: number;
  dist: number;
  x: number;
  y: number;
  face: number;
  armor: number;
  speed: number;
  slow: number;
  slowT: number;
  /** 试吃叠了几层 */
  taste: number;
  coins: number;
  /** 老板摆谱、捣蛋鬼捣乱的倒计时 */
  trick: number;
  /** 被货砸中的抖动，只给画面用 */
  bump: number;
}

export interface Shot {
  id: number;
  kind: KindId;
  tier: Tier;
  from: Pt;
  target: number;
  to: Pt;
  t: number;
  time: number;
  power: number;
  crit: boolean;
  bounce: number;
  seen: number[];
  shelf: number;
}

export interface Offer {
  kind: KindId;
  tier: Tier;
}

/** gift：厂家来升级，等玩家点一件；down：口碑掉光了，还能求一次情 */
export type Phase = 'ready' | 'wave' | 'perk' | 'gift' | 'down' | 'won' | 'lost';

export type BattleEvent =
  | { kind: 'shot'; bay: number; shelf: KindId }
  | { kind: 'hit'; x: number; y: number; shelf: KindId; power: number; crit: boolean; splash: number }
  | { kind: 'pulse'; bay: number; range: number }
  | { kind: 'paid'; x: number; y: number; coins: number; guest: GuestKind }
  | { kind: 'leak'; x: number; y: number; hearts: number; guest: GuestKind }
  | { kind: 'merge'; bay: number; tier: Tier; jump: boolean }
  | { kind: 'place'; bay: number; tier: Tier }
  | { kind: 'stun'; bay: number }
  | { kind: 'wave'; n: number; boss: boolean }
  | { kind: 'clear'; n: number; coins: number }
  | { kind: 'shout'; bay: number }
  | { kind: 'fever' }
  | { kind: 'charged' }
  | { kind: 'boss' }
  | { kind: 'tip'; bay: number; coins: number }
  | { kind: 'won' }
  | { kind: 'lost' };

export interface Setup {
  def: LevelDef;
  seed: number;
  /** 带哪几种货架 */
  deck: KindId[];
  /** 每种货架的熟练度（局外成长），每级 +5% */
  ranks?: Partial<Record<KindId, number>>;
  /** 抽货、抽本事用的种子；不给就跟 seed 一样 */
  luck?: number;
  /** 开局多给的钱：这一关刚输过，街坊帮衬的 */
  extra?: number;
}

export const RANK_POWER = 0.05;

export class Battle {
  readonly def: LevelDef;
  readonly seed: number;
  readonly deck: KindId[];
  readonly length: number;
  t = 0;
  phase: Phase = 'ready';
  wave = 0;
  hearts: number;
  readonly heartsMax: number;
  coins: number;
  bays: (Shelf | null)[];
  rented: boolean[];
  guests: Guest[] = [];
  shots: Shot[] = [];
  offers: Offer[] = [];
  buys = 0;
  perks: PerkId[] = [];
  choice: PerkId[] = [];
  /** 离下一波自动开门还有几秒；第一波等玩家自己开 */
  rest = Infinity;
  fever = 0;
  feverT = 0;
  /** 这一局已经求过情了 */
  pleaded = false;
  /** 嗓子歇好还要几秒 */
  shoutT = 0;
  events: BattleEvent[] = [];
  served = 0;
  merges = 0;
  bestTier: Tier = 1;
  waveT = 0;
  sold: Partial<Record<KindId, number>> = {};
  /** 上一位没买够就走的人，输了以后讲原因用 */
  leaks: Partial<Record<GuestKind, number>> = {};

  private rng: Rng;
  private drops: Rng;
  private queue: { at: number; kind: GuestKind }[] = [];
  private spawnT = 0;
  private nextId = 1;
  private ranks: Partial<Record<KindId, number>>;
  private charged = false;

  constructor(s: Setup) {
    this.def = s.def;
    this.seed = s.seed;
    this.deck = s.deck;
    this.ranks = s.ranks ?? {};
    const luck = s.luck ?? s.seed;
    this.rng = createRng(luck ^ 0x51ed270b);
    this.drops = createRng(luck ^ 0x2f6e2b1);
    this.length = pathLength(s.def.map.path);
    this.hearts = this.heartsMax = s.def.hearts;
    this.coins = s.def.coins + (s.extra ?? 0);
    this.bays = s.def.map.bays.map(() => null);
    this.rented = s.def.map.bays.map((b) => b.rent === 0);
    // 头一手一定有一对，开局十秒内就能合一次
    const first = this.drops.pick(this.deck);
    const other = this.drops.pick(this.deck.filter((k) => k !== first));
    this.offers = this.drops.shuffle([{ kind: first, tier: 1 as Tier }, { kind: first, tier: 1 as Tier }, { kind: other ?? first, tier: 1 as Tier }]);
  }

  // ---------- 看得见的数 ----------

  has(p: PerkId): number {
    return this.perks.filter((q) => q === p).length;
  }

  /** 下一波来谁 */
  preview(w = this.wave + 1): Wave {
    return waveOf(this.def, this.seed, w);
  }

  get endless() {
    return this.def.waves > 100;
  }

  priceOf(o: Offer): number {
    const step = RULES.inflation * (this.has('thrift') ? 0.5 : 1);
    return Math.round((KINDS[o.kind].price + this.buys * step) * (o.tier === 2 ? 1.75 : 1));
  }

  refundOf(bay: number): number {
    const s = this.bays[bay];
    return s ? Math.round(s.paid * (this.has('refund') ? 1 : RULES.refund)) : 0;
  }

  rangeOf(kind: KindId, tier: Tier): number {
    return KINDS[kind].range + (tier - 1) * 0.08;
  }

  /** 一件货架每秒大约卖多少，界面上比大小用 */
  dps(bay: number): number {
    const s = this.bays[bay];
    return s ? (this.powerOf(bay) / this.paceOf(bay)) * 1 : 0;
  }

  powerOf(bay: number): number {
    const s = this.bays[bay]!;
    const k = KINDS[s.kind];
    const same = this.bays.filter((q) => q?.kind === s.kind).length;
    return k.power * TIER_POWER[s.tier - 1] * (1 + RANK_POWER * (this.ranks[s.kind] ?? 0)) * (this.has('single') && same === 1 ? 1.7 : 1) * (this.has('set') && same >= 3 ? 1.4 : 1);
  }

  /** 隔多久出一次货 */
  paceOf(bay: number): number {
    const s = this.bays[bay]!;
    let rate = 1;
    if (s.hot > 0) rate *= RULES.shoutRate;
    if (this.feverT > 0) rate *= RULES.feverRate;
    if (this.has('opening') && this.waveT < 6 && this.phase === 'wave') rate *= 1.7;
    if (s.kind === 'bulk') rate *= 1 + 0.4 * this.has('bulk');
    if (s.tier >= 4) rate *= this.has('shine') ? 1.3 : 1;
    for (const n of this.near(bay)) {
      const q = this.bays[n];
      if (!q || q.stun > 0) continue;
      if (q.kind === 'daily') rate *= 1.08 + 0.04 * q.tier;
      if (q.tier >= 4) rate *= this.has('shine') ? 1.2 : 1.12;
    }
    return KINDS[s.kind].every / rate;
  }

  /** 上下左右挨着的货位 */
  near(bay: number): number[] {
    const { bays } = this.def.map;
    const a = bays[bay];
    const out: number[] = [];
    bays.forEach((b, i) => {
      if (i !== bay && ((b.y === a.y && Math.abs(b.x - a.x) === 2) || (b.x === a.x && Math.abs(b.y - a.y) === 2))) out.push(i);
    });
    return out;
  }

  free(): number[] {
    return this.bays.flatMap((s, i) => (!s && this.rented[i] ? [i] : []));
  }

  /** 点一下卡片时放哪儿：空位里够得着通道最长的 */
  bestFree(kind: KindId): number | null {
    let best: number | null = null;
    let top = -1;
    for (const i of this.free()) {
      const c = coverage(this.def.map, i, this.rangeOf(kind, 1));
      if (c > top) {
        top = c;
        best = i;
      }
    }
    return best;
  }

  /** 能和 bay 合成的其他货架 */
  twins(bay: number): number[] {
    const a = this.bays[bay];
    if (!a || a.tier >= MAX_TIER) return [];
    return this.bays.flatMap((b, i) => (i !== bay && b && b.kind === a.kind && b.tier === a.tier ? [i] : []));
  }

  // ---------- 玩家能做的事 ----------

  /** 进货。bay 可以是空位，也可以是一件一样的货架（直接合成） */
  buy(i: number, bay?: number): 'ok' | 'poor' | 'full' | 'no' {
    const o = this.offers[i];
    if (!o || this.over || this.halted) return 'no';
    const price = this.priceOf(o);
    if (this.coins < price) return 'poor';
    let at = bay ?? this.bestFree(o.kind);
    if (at === null && bay === undefined) {
      // 满了，但有一样的：直接合上去
      const twin = this.bays.findIndex((s) => s && s.kind === o.kind && s.tier === o.tier && s.tier < MAX_TIER);
      if (twin >= 0) at = twin;
    }
    if (at === null || at === undefined || !this.rented[at]) return 'full';
    const there = this.bays[at];
    const lucky = o.tier === 1 && this.has('lucky') > 0 && this.rng.next() < 0.2 * this.has('lucky');
    const tier = (lucky && !there ? 2 : o.tier) as Tier;
    if (there && !(there.kind === o.kind && there.tier === tier && tier < MAX_TIER)) return 'no';
    this.coins -= price;
    this.buys++;
    const fresh: Shelf = { id: this.nextId++, kind: o.kind, tier, paid: price, cool: 0.2, stun: 0, hot: 0, sold: 0, hits: 0 };
    if (there) this.fuse(at, there, fresh);
    else {
      this.bays[at] = fresh;
      this.events.push({ kind: 'place', bay: at, tier });
    }
    this.offers[i] = this.draw();
    return 'ok';
  }

  /** 换一批 */
  reroll(): boolean {
    if (this.over || this.halted || this.coins < RULES.reroll) return false;
    this.coins -= RULES.reroll;
    this.offers = this.offers.map(() => this.draw());
    return true;
  }

  private draw(): Offer {
    const two = this.wave >= 5 && this.drops.next() < Math.min(0.35, (this.wave - 4) * 0.05);
    return { kind: this.drops.pick(this.deck), tier: two ? 2 : 1 };
  }

  /** 把一件拖到另一个货位：空位就搬过去，一样的就合成，不一样就对调 */
  drag(from: number, to: number): 'move' | 'merge' | 'swap' | 'no' {
    const a = this.bays[from];
    if (!a || from === to || this.over || !this.rented[to]) return 'no';
    const b = this.bays[to];
    if (b && b.kind === a.kind && b.tier === a.tier && a.tier < MAX_TIER) {
      this.bays[from] = null;
      this.fuse(to, b, a);
      return 'merge';
    }
    this.bays[to] = a;
    this.bays[from] = b;
    a.cool = Math.max(a.cool, 0.35);
    if (b) b.cool = Math.max(b.cool, 0.35);
    return b ? 'swap' : 'move';
  }

  private fuse(at: number, a: Shelf, b: Shelf) {
    const up = a.tier + 1;
    const jump = up < 4 && this.has('jump') > 0 && this.rng.next() < 0.15 * this.has('jump');
    const tier = Math.min(MAX_TIER, up + (jump ? 1 : 0)) as Tier;
    this.bays[at] = { id: this.nextId++, kind: a.kind, tier, paid: a.paid + b.paid, cool: RULES.setup, stun: 0, hot: Math.max(a.hot, b.hot), sold: a.sold + b.sold, hits: 0 };
    this.merges++;
    if (tier > this.bestTier) this.bestTier = tier;
    this.events.push({ kind: 'merge', bay: at, tier, jump });
  }

  sell(bay: number): boolean {
    if (!this.bays[bay] || this.over) return false;
    this.coins += this.refundOf(bay);
    this.bays[bay] = null;
    return true;
  }

  rent(bay: number): boolean {
    const price = this.def.map.bays[bay]?.rent ?? 0;
    if (this.over || this.rented[bay] || this.coins < price) return false;
    this.coins -= price;
    this.rented[bay] = true;
    this.events.push({ kind: 'place', bay, tier: 1 });
    return true;
  }

  /** 点一下货架：吆喝。被弄乱的也能马上理好 */
  shout(bay: number): boolean {
    const s = this.bays[bay];
    if (!s || this.over || this.halted || this.shoutT > 0) return false;
    s.hot = RULES.shout;
    s.stun = 0;
    s.cool = Math.min(s.cool, 0.1);
    this.shoutT = RULES.shoutEvery;
    this.events.push({ kind: 'shout', bay });
    return true;
  }

  get feverNeed() {
    return RULES.fever * (this.has('charge') ? 0.6 : 1);
  }

  /** 放大促：全店出货翻倍几秒 */
  sale(): boolean {
    if (this.over || this.halted || this.fever < this.feverNeed) return false;
    this.fever = 0;
    this.charged = false;
    this.feverT = RULES.feverTime + 3 * this.has('fever');
    this.events.push({ kind: 'fever' });
    return true;
  }

  /** 这一波的人都进门了，就可以叫下一波 */
  get canCall() {
    return this.phase === 'ready' || (this.phase === 'wave' && this.queue.length === 0 && this.wave < this.def.waves && !this.perkDue);
  }

  /** 现在叫下一波能拿多少 */
  get callBonus() {
    if (this.wave === 0) return 0;
    return Math.round((this.phase === 'wave' ? RULES.rest + 3 : Math.min(RULES.rest, this.rest)) * RULES.hurry);
  }

  private get perkDue() {
    return this.wave % RULES.perkEvery === 0 && this.wave < this.def.waves;
  }

  call(): boolean {
    if (!this.canCall) return false;
    this.coins += this.callBonus;
    this.startWave();
    return true;
  }

  pick(i: number): boolean {
    const p = this.choice[i];
    if (this.phase !== 'perk' || !p) return false;
    this.perks.push(p);
    this.choice = [];
    if (p === 'heart') this.hearts = Math.min(this.heartsMax, this.hearts + 2);
    this.phase = 'ready';
    this.rest = RULES.rest;
    return true;
  }

  /** 停下来等玩家拿主意 */
  get halted() {
    return this.phase === 'perk' || this.phase === 'gift' || this.phase === 'down';
  }

  /** 厂家在第几波后来升级：一关一次，正好过半；无尽每八波一次 */
  giftDue(w = this.wave): boolean {
    if (this.endless) return w % 8 === 5;
    const half = Math.ceil(this.def.waves / 2);
    return w === (half % 2 ? half : half + 1);
  }

  /** 点一件货架，白升一级 */
  gift(bay: number): boolean {
    const s = this.bays[bay];
    if (this.phase !== 'gift' || !s || s.tier >= MAX_TIER) return false;
    s.tier = (s.tier + 1) as Tier;
    s.id = this.nextId++;
    s.stun = 0;
    if (s.tier > this.bestTier) this.bestTier = s.tier;
    this.events.push({ kind: 'merge', bay, tier: s.tier, jump: false });
    this.phase = 'ready';
    this.rest = RULES.rest;
    return true;
  }

  /** 口碑掉光时求一次情：店里的人回头再逛一圈，全店大促一场，这一局最多一颗星 */
  plead(): boolean {
    if (this.phase !== 'down') return false;
    this.pleaded = true;
    this.hearts = RULES.plea;
    // 街坊把人劝回店里再逛一圈，顺手帮忙放一场大促
    for (const g of this.guests) g.dist = Math.min(g.dist, this.length * 0.3);
    this.feverT = RULES.feverTime;
    this.shoutT = 0;
    this.events.push({ kind: 'fever' });
    this.phase = 'wave';
    return true;
  }

  giveUp() {
    if (this.phase !== 'down') return;
    this.phase = 'lost';
    this.events.push({ kind: 'lost' });
  }

  get over() {
    return this.phase === 'won' || this.phase === 'lost';
  }

  /** 星星：一点口碑没掉三颗，剩一半以上两颗，撑过去就有一颗 */
  get stars(): number {
    if (this.phase !== 'won') return 0;
    if (this.pleaded) return 1;
    return this.hearts >= this.heartsMax ? 3 : this.hearts >= this.heartsMax * 0.6 ? 2 : 1;
  }

  drain(): BattleEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- 时间往前走 ----------

  update(dt: number) {
    if (this.over || this.halted) return;
    this.t += dt;
    this.feverT = Math.max(0, this.feverT - dt);
    this.shoutT = Math.max(0, this.shoutT - dt);
    if (this.phase === 'ready') {
      this.rest -= dt;
      if (this.rest <= 0) this.startWave();
    }
    if (this.phase === 'wave') {
      this.waveT += dt;
      this.spawnT += dt;
      while (this.queue.length && this.queue[0].at <= this.spawnT) this.enter(this.queue.shift()!.kind);
    }
    this.walk(dt);
    this.serve(dt);
    this.fly(dt);
    this.settle();
  }

  private startWave() {
    this.wave++;
    this.phase = 'wave';
    this.waveT = 0;
    this.spawnT = 0;
    this.queue = [];
    let at = 0;
    let boss = false;
    for (const g of this.preview(this.wave)) {
      at += g.wait;
      for (let i = 0; i < g.n; i++) {
        this.queue.push({ at, kind: g.kind });
        at += g.gap;
      }
      if (g.kind === 'boss') boss = true;
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.events.push({ kind: 'wave', n: this.wave, boss });
  }

  private enter(kind: GuestKind) {
    const d = GUESTS[kind];
    const base = demandOf(this.def, this.wave);
    const full = base * d.hp;
    const at = along(this.def.map.path, 0, { x: 0, y: 0, face: 0 });
    this.guests.push({
      id: this.nextId++, kind, want: full, full, dist: 0, x: at.x, y: at.y, face: at.face,
      armor: base * d.armor * 0.5, speed: d.speed, slow: 0, slowT: 0, taste: 0,
      coins: d.coins * (4 + this.wave * 0.25), trick: kind === 'boss' ? 5 : 1.5, bump: 0,
    });
    if (kind === 'boss') this.events.push({ kind: 'boss' });
  }

  private walk(dt: number) {
    const stars = this.guests.filter((g) => g.kind === 'star');
    for (const g of this.guests) {
      g.slowT = Math.max(0, g.slowT - dt);
      if (g.slowT === 0) g.slow = 0;
      g.bump = Math.max(0, g.bump - dt * 5);
      let v = g.speed * (1 - g.slow);
      if (g.kind !== 'star' && stars.some((s) => Math.hypot(s.x - g.x, s.y - g.y) < 2.4)) v *= 1.4;
      g.dist += v * dt;
      along(this.def.map.path, g.dist, g);
      if (g.kind === 'naughty' || g.kind === 'boss') {
        g.trick -= dt;
        if (g.trick <= 0) {
          const near = this.bays.flatMap((s, i) => {
            const c = bayCenter(this.def.map.bays[i]);
            const d = Math.hypot(c.x - g.x, c.y - g.y);
            return s && s.stun <= 0 && d < 1.9 ? [{ i, d }] : [];
          }).sort((a, b) => a.d - b.d)[0];
          if (near) {
            this.bays[near.i]!.stun = RULES.stun;
            g.trick = g.kind === 'boss' ? 6 : 5;
            this.events.push({ kind: 'stun', bay: near.i });
          }
        }
      }
    }
  }

  private serve(dt: number) {
    const bays = this.def.map.bays;
    for (let i = 0; i < this.bays.length; i++) {
      const s = this.bays[i];
      if (!s) continue;
      s.hot = Math.max(0, s.hot - dt);
      if (s.stun > 0) {
        s.stun = Math.max(0, s.stun - dt);
        continue;
      }
      s.cool -= dt;
      if (s.cool > 0) continue;
      const c = bayCenter(bays[i]);
      const range = this.rangeOf(s.kind, s.tier);
      const inside = this.guests.filter((g) => g.want > 0 && g.dist > 0.8 && Math.hypot(g.x - c.x, g.y - c.y) <= range);
      if (!inside.length) {
        s.cool = 0;
        continue;
      }
      inside.sort((a, b) => b.dist - a.dist);
      const power = this.powerOf(i);
      s.cool = this.paceOf(i);
      s.hits++;
      if (s.kind === 'chill') {
        // 冷气一圈圈往外冒，圈里的人都慢下来
        const slow = Math.min(0.62, 0.26 + 0.035 * s.tier + (s.tier >= 3 ? 0.1 : 0));
        for (const g of inside) {
          const hold = g.kind === 'boss' ? 0.5 : 1;
          if (slow * hold >= g.slow) {
            g.slow = slow * hold;
            g.slowT = 1.7;
          }
          this.take(g, power, s, false);
        }
        this.events.push({ kind: 'pulse', bay: i, range });
        continue;
      }
      let targets = [inside[0]];
      if (s.kind === 'drink') {
        // 已经在路上的货够他买了，就招呼下一位
        const n = 1 + (s.tier >= 3 ? 1 : 0) + this.has('drink');
        targets = inside.slice(0, n);
      } else if (s.kind === 'bulk') {
        targets = [inside.reduce((a, b) => (b.want > a.want ? b : a))];
      }
      const odds = (s.kind === 'snack' ? (s.tier >= 3 ? 0.28 : 0.16) : 0) + 0.12 * this.has('crit');
      for (const g of targets) {
        const crit = this.rng.next() < odds;
        const far = Math.hypot(g.x - c.x, g.y - c.y);
        this.shots.push({
          id: this.nextId++, kind: s.kind, tier: s.tier, from: { x: c.x, y: c.y }, target: g.id, to: { x: g.x, y: g.y }, t: 0,
          time: (s.kind === 'bulk' ? 0.42 : s.kind === 'promo' ? 0.36 : 0.2) + far * 0.03,
          power: power * (crit ? (s.kind === 'snack' && this.has('snack') ? 5 : RULES.crit) : 1), crit,
          bounce: s.kind === 'ice' ? 2 + (s.tier >= 3 ? 2 : 0) + 3 * this.has('ice') : 0, seen: [g.id], shelf: s.id,
        });
      }
      this.events.push({ kind: 'shot', bay: i, shelf: s.kind });
      if (s.kind === 'daily') {
        const each = s.tier >= 3 ? 5 : 7;
        if (s.hits % each === 0) {
          const coins = Math.round((s.tier >= 3 ? s.tier : 1) * (this.has('daily') ? 2 : 1));
          this.coins += coins;
          this.events.push({ kind: 'tip', bay: i, coins });
        }
      }
    }
  }

  private fly(dt: number) {
    const more: Shot[] = [];
    this.shots = this.shots.filter((b) => {
      b.t += dt;
      const g = this.guests.find((q) => q.id === b.target);
      if (g) b.to = { x: g.x, y: g.y };
      if (b.t < b.time) return true;
      const s = this.bays.find((q) => q?.id === b.shelf) ?? null;
      const splash = b.kind === 'promo' ? (1.05 + (b.tier >= 3 ? 0.35 : 0)) * (this.has('promo') ? 1.45 : 1) : 0;
      if (splash) {
        for (const q of this.guests) if (q.want > 0 && Math.hypot(q.x - b.to.x, q.y - b.to.y) <= splash) this.take(q, b.power, s, b.crit);
      } else if (g && g.want > 0) this.take(g, b.power, s, b.crit, b.tier);
      this.events.push({ kind: 'hit', x: b.to.x, y: b.to.y, shelf: b.kind, power: b.power, crit: b.crit, splash });
      if (b.bounce > 0) {
        const next = this.guests
          .filter((q) => q.want > 0 && !b.seen.includes(q.id) && Math.hypot(q.x - b.to.x, q.y - b.to.y) < 2.6)
          .sort((p, q) => Math.hypot(p.x - b.to.x, p.y - b.to.y) - Math.hypot(q.x - b.to.x, q.y - b.to.y))[0];
        if (next) more.push({ ...b, id: this.nextId++, from: b.to, target: next.id, to: { x: next.x, y: next.y }, t: 0, time: 0.16, power: b.power * 0.85, bounce: b.bounce - 1, seen: [...b.seen, next.id] });
      }
      return false;
    });
    this.shots.push(...more);
  }

  /** 顾客收下一份货 */
  private take(g: Guest, power: number, s: Shelf | null, crit: boolean, tier: Tier = 1) {
    if (g.want <= 0) return;
    let p = power;
    if (s?.kind === 'fresh') {
      const max = (tier >= 3 ? 14 : 9) * (this.has('fresh') ? 2 : 1);
      p *= 1 + 0.16 * g.taste;
      g.taste = Math.min(max, g.taste + 1);
    }
    if (s?.kind === 'bulk' && (g.kind === 'cart' || g.kind === 'boss')) p *= tier >= 3 ? 1.8 : 1.3;
    if ((g.kind === 'cart' || g.kind === 'boss') && this.has('bigfish')) p *= 1 + 0.4 * this.has('bigfish');
    if (g.slowT > 0 && this.has('chill')) p *= 1.35;
    if (this.has('last') && g.dist > this.length * 0.72) p *= 1.6;
    p = Math.max(p * 0.2, p - g.armor);
    const real = Math.min(p, g.want);
    g.want -= p;
    g.bump = crit ? 1 : Math.max(g.bump, 0.5);
    if (s) {
      s.sold += real;
      this.sold[s.kind] = (this.sold[s.kind] ?? 0) + real;
    }
  }

  private settle() {
    const word = this.has('word');
    const stay: Guest[] = [];
    for (const g of this.guests) {
      if (g.want <= 0) {
        const coins = Math.max(1, Math.round(g.coins));
        this.coins += coins;
        this.served++;
        this.fever = Math.min(this.feverNeed, this.fever + GUESTS[g.kind].coins * (this.feverT > 0 ? 0.3 : 1));
        if (!this.charged && this.fever >= this.feverNeed) {
          this.charged = true;
          this.events.push({ kind: 'charged' });
        }
        this.events.push({ kind: 'paid', x: g.x, y: g.y, coins, guest: g.kind });
        if (word) for (const q of this.guests) if (q !== g && q.want > 0 && Math.hypot(q.x - g.x, q.y - g.y) < 1.5) q.want -= g.full * 0.18 * word;
        continue;
      }
      if (g.dist >= this.length) {
        const hearts = GUESTS[g.kind].hearts;
        this.hearts = Math.max(0, this.hearts - hearts);
        this.leaks[g.kind] = (this.leaks[g.kind] ?? 0) + 1;
        this.events.push({ kind: 'leak', x: g.x, y: g.y, hearts, guest: g.kind });
        continue;
      }
      stay.push(g);
    }
    this.guests = stay;
    if (this.hearts <= 0) {
      // 闯关能求一次情；每日和无尽比的是波数，不给
      this.phase = 'down';
      if (this.pleaded || this.endless) this.giveUp();
      return;
    }
    if (this.phase === 'wave' && this.queue.length === 0 && this.guests.length === 0) this.clearWave();
  }

  private clearWave() {
    if (this.wave >= this.def.waves) {
      this.phase = 'won';
      this.events.push({ kind: 'won' });
      return;
    }
    let coins = 14 + this.wave * 3;
    if (this.has('interest')) coins += Math.min(40, Math.floor(this.coins / 40) * 8);
    this.coins += coins;
    this.events.push({ kind: 'clear', n: this.wave, coins });
    this.shots = [];
    if (this.perkDue) {
      const pool = PERK_IDS.filter((p) => {
        const d = PERKS[p];
        return this.has(p) < d.max && (!d.kind || this.deck.includes(d.kind)) && !(p === 'heart' && this.hearts >= this.heartsMax);
      });
      this.choice = this.rng.shuffle(pool).slice(0, 3);
      this.phase = 'perk';
      return;
    }
    if (this.giftDue() && this.bays.some((s) => s && s.tier < MAX_TIER)) {
      this.phase = 'gift';
      return;
    }
    this.phase = 'ready';
    this.rest = RULES.rest;
  }
}
