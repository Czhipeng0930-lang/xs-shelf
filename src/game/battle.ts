import { GUESTS, KINDS, MAX_TIER, SIG_TIER, SIGS, TIER_POWER, type GuestKind, type KindId, type Tier } from './kinds';
import { demandOf, evenOf, waveOf, type LevelDef, type Wave } from './levels';
import { along, bayCenter, coverage, pathLength, type Pt } from './maps';
import { drawOrder, type Order, type OrderKind } from './orders';
import { PERK_IDS, PERKS, RISK_IDS, RISKS, type BoonId, type PerkId, type RiskId } from './perks';
import { createRng, type Rng } from './rng';

/**
 * 一局营业：顾客一波波从后墙进来，沿通道往正门走。
 * 货架把货递到顾客手上，要的东西买够了就高高兴兴付钱；没买够就走出正门，掉一点口碑。
 * 两件一样的货架合成更高一级，旗舰以上加上专属本事还能变身。口碑掉光就关门。
 * 纯逻辑，不碰画面；同样的种子 + 同样的操作时刻，结果一定相同。
 */

export const RULES = {
  offers: 3,
  /** 每进一次货，下一次贵这么多 */
  inflation: 1,
  reroll: 6,
  /** 两波之间留多久 */
  rest: 4,
  /** 提前叫下一波，每省一秒给多少 */
  hurry: 3,
  /** 攒满一次大促要接待多少（按街坊算） */
  fever: 15,
  feverTime: 8,
  feverRate: 3,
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
  /** 一位街坊付多少：底数 + 每波多一点 */
  pay: 10,
  payGrow: 0.9,
  /** 点货架吆喝：店员跑过去，这一件猛出货一阵，隔一会儿才能再喊 */
  shout: 3.5,
  shoutRate: 2.2,
  shoutEvery: 5,
  /** 买够的顾客留下一份小费，手指扫过去才拿得到，过一会儿就没了 */
  tipLife: 4.5,
  tipShare: 0.3,
  tipReach: 0.75,
  /** 每扫一份，嗓子早好几秒 */
  tipVoice: 0.15,
  /** 连着扫，两份之间最多隔多久 */
  sweepGap: 1.4,
  /** 连着招呼，两位之间最多隔多久 */
  streakGap: 1.7,
  zoneTime: 2.6,
  /** 花钱租来的是旺铺：摆在上面的货架更能卖 */
  prime: 1.2,
  /** 大老板每买满几分之一先付一笔 */
  parts: 5,
  partShare: 0.08,
} as const;

/** 连着招呼到这么多位，各奖一次 */
export const STREAKS = [8, 16, 30, 50, 80, 120, 180] as const;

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
  /** 已经变身成招牌货架 */
  sig: boolean;
}

/** 地上的小费 */
export interface Tip {
  id: number;
  x: number;
  y: number;
  coins: number;
  t: number;
}

/** 抢购台砸出来的圈 */
export interface Zone {
  id: number;
  x: number;
  y: number;
  r: number;
  t: number;
  power: number;
  shelf: number;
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
  /** 被冰雪屋定住，还剩几秒 */
  stop: number;
  /** 放出话去多请来的那位老板 */
  extra: boolean;
  /** 大老板已经付过几笔定金 */
  part?: number;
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
  sig: boolean;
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
  /** 大老板买满一截，先付一笔；part 从 1 数 */
  | { kind: 'deposit'; x: number; y: number; coins: number; part: number }
  /** 扫到一份小费，n 是连着第几份 */
  | { kind: 'sweep'; x: number; y: number; coins: number; n: number }
  /** 连着招呼到第 n 位；coins > 0 是到了一档有奖 */
  | { kind: 'streak'; x: number; y: number; n: number; coins: number }
  | { kind: 'order'; order: Order }
  /** 变身成招牌货架 */
  | { kind: 'evolve'; bay: number; shelf: KindId }
  | { kind: 'zone'; x: number; y: number; r: number }
  | { kind: 'pop'; x: number; y: number; r: number }
  | { kind: 'freeze'; bay: number; range: number }
  | { kind: 'risk'; risk: RiskId }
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
  /** 上一局输了，这一局开局挑的帮手 */
  boon?: BoonId;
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
  heartsMax: number;
  coins: number;
  bays: (Shelf | null)[];
  rented: boolean[];
  guests: Guest[] = [];
  shots: Shot[] = [];
  offers: Offer[] = [];
  buys = 0;
  perks: PerkId[] = [];
  choice: PerkId[] = [];
  /** 挑本事时旁边那张冒险牌，不一定有 */
  risk: RiskId | null = null;
  tips: Tip[] = [];
  zones: Zone[] = [];
  /** 正挂着的街坊小单 */
  order: Order | null = null;
  /** 连着招呼了几位、断掉还有几秒 */
  streak = 0;
  streakT = 0;
  bestStreak = 0;
  /** 连着扫了几份小费 */
  sweeps = 0;
  sweepT = 0;
  /** 最后走掉的那位还差几成没买够，输了讲给玩家听 */
  lastLeak: { kind: GuestKind; short: number } | null = null;
  /** 给首页的目标攒数 */
  stats = { tips: 0, golds: 0, sigs: 0, bosses: 0, orders: 0 };
  readonly boon: BoonId | null;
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
  private queue: { at: number; kind: GuestKind; extra?: boolean }[] = [];
  private spawnT = 0;
  private nextId = 1;
  private ranks: Partial<Record<KindId, number>>;
  private charged = false;
  private jobs: Rng;
  private luck: number;
  private orderT = 0;
  /** 上一张没做成，下一张来个最简单的 */
  private missed = false;
  /** 这一波每位多要还是少要 */
  private even = 1;
  private freeRoll = true;
  private lastOrder: OrderKind | null = null;
  private waveLeaks = 0;
  private burstT = 0;
  private rushT = 0;
  private taxed = false;
  /** 下一波多来一位老板；伺候好了多挑一次 */
  private boast = false;
  private again = 0;
  /** 三样全要了，下一次没得挑 */
  private skip = false;
  private gifted = 0;

  constructor(s: Setup) {
    this.def = s.def;
    this.seed = s.seed;
    this.deck = s.deck;
    this.ranks = s.ranks ?? {};
    const luck = s.luck ?? s.seed;
    this.rng = createRng(luck ^ 0x51ed270b);
    this.drops = createRng(luck ^ 0x2f6e2b1);
    this.length = pathLength(s.def.map.path);
    this.luck = luck;
    this.jobs = createRng(luck ^ 0x3c6ef372);
    this.boon = s.boon ?? null;
    this.hearts = this.heartsMax = s.def.hearts + (s.boon === 'heart' ? 2 : 0);
    this.coins = s.def.coins + (s.extra ?? 0) + (s.boon === 'cash' ? 60 : s.boon === 'perk' ? -30 : 0);
    // 第一关先攒好一半大促，一分钟内就能放一场
    if (s.def.id === 1) this.fever = RULES.fever * 0.45;
    this.bays = s.def.map.bays.map(() => null);
    this.rented = s.def.map.bays.map((b) => b.rent === 0);
    // 头一手一定有一对，开局十秒内就能合一次
    const first = this.drops.pick(this.deck);
    const other = this.drops.pick(this.deck.filter((k) => k !== first));
    this.offers = this.drops.shuffle([{ kind: first, tier: 1 as Tier }, { kind: first, tier: 1 as Tier }, { kind: other ?? first, tier: 1 as Tier }]);
    if (s.boon === 'shelf') {
      const kind = other ?? first;
      const at = this.bestFree(kind);
      if (at !== null) this.bays[at] = { ...this.fresh(kind, 3), paid: KINDS[kind].price };
    }
    if (s.boon === 'perk') this.perks.push(other ?? first);
  }

  private fresh(kind: KindId, tier: Tier): Shelf {
    return { id: this.nextId++, kind, tier, paid: 0, cool: 0.2, stun: 0, hot: 0, sold: 0, hits: 0, sig: false };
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
    const half = this.boon === 'price' && this.buys < 10 ? 0.5 : 1;
    return Math.round((KINDS[o.kind].price + this.buys * step) * half * (o.tier === 2 ? 1.75 : 1) * (this.taxed ? 1.1 : 1));
  }

  refundOf(bay: number): number {
    const s = this.bays[bay];
    return s ? Math.round(s.paid * RULES.refund) : 0;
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
    let p = k.power * TIER_POWER[s.tier - 1] * (1 + RANK_POWER * (this.ranks[s.kind] ?? 0));
    if (s.sig) p *= SIGS[s.kind].power;
    if (this.prime(bay)) p *= RULES.prime;
    if (same === 1 && this.has('single')) p *= 2.5;
    if (same >= 3 && this.has('set')) p *= 1.5;
    if (s.tier <= 3 && this.has('small')) p *= 2.2;
    if (this.has('cash')) p *= 1 + Math.min(0.35, Math.floor(this.coins / 50) * 0.07);
    return p;
  }

  /** 租来的旺铺 */
  prime(bay: number): boolean {
    return this.def.map.bays[bay].rent > 0;
  }

  /** 隔多久出一次货 */
  paceOf(bay: number): number {
    const s = this.bays[bay]!;
    let rate = 1;
    if (s.hot > 0) rate *= RULES.shoutRate + (this.boon === 'voice' ? 1 : 0);
    if (this.feverT > 0) rate *= RULES.feverRate;
    if (this.burstT > 0) rate *= 2;
    if (this.rushT > 0) rate *= 2;
    if (this.has('opening') && this.waveT < 12 && this.phase === 'wave') rate *= 2;
    if (s.kind === 'bulk') rate *= 1 + 0.2 * this.has('bulk');
    if (s.tier >= 4) rate *= this.has('shine') ? 1.2 : 1;
    for (const n of this.near(bay)) {
      const q = this.bays[n];
      if (!q || q.stun > 0) continue;
      if (q.kind === 'daily') rate *= 1.08 + 0.04 * q.tier + (q.sig ? 0.5 : 0);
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

  /** 这件点一下就能变身 */
  ripe(bay: number): boolean {
    const s = this.bays[bay];
    return !!s && !s.sig && s.tier >= SIG_TIER && this.has(s.kind) > 0 && !this.bays.some((q) => q?.sig && q.kind === s.kind);
  }

  /** 挑本事时，这一项和店里的货架有什么关系：now 马上能变身，soon 合到旗舰就能变身 */
  noteOf(p: PerkId): 'now' | 'soon' | null {
    const kind = PERKS[p].kind;
    if (!kind || this.has(p) > 0) return null;
    const own = this.bays.filter((s) => s?.kind === kind && !s.sig);
    return own.some((s) => s!.tier >= SIG_TIER) ? 'now' : own.length ? 'soon' : null;
  }

  free(): number[] {
    return this.bays.flatMap((s, i) => (!s && this.rented[i] ? [i] : []));
  }

  /** 点一下卡片时放哪儿：空位里够得着通道最长的 */
  bestFree(kind: KindId): number | null {
    let best: number | null = null;
    let top = -1;
    for (const i of this.free()) {
      const c = coverage(this.def.map, i, this.rangeOf(kind, 1)) * (this.prime(i) ? RULES.prime : 1);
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
    const lucky = o.tier === 1 && this.has('lucky') > 0 && this.rng.next() < 0.4 * this.has('lucky');
    const tier = (lucky && !there ? 2 : o.tier) as Tier;
    if (there && !(there.kind === o.kind && there.tier === tier && tier < MAX_TIER)) return 'no';
    this.coins -= price;
    this.buys++;
    this.freeRoll = true;
    const fresh: Shelf = { ...this.fresh(o.kind, tier), paid: price };
    if (there) this.fuse(at, there, fresh);
    else {
      this.bays[at] = fresh;
      this.events.push({ kind: 'place', bay: at, tier });
    }
    this.offers[i] = this.draw();
    return 'ok';
  }

  /** 换一批要多少；有「老主顾价」时，每进一次货送一次 */
  get rerollPrice() {
    return this.has('thrift') && this.freeRoll ? 0 : RULES.reroll;
  }

  /** 换一批 */
  reroll(): boolean {
    if (this.over || this.halted || this.coins < this.rerollPrice) return false;
    this.coins -= this.rerollPrice;
    this.freeRoll = false;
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
    if (!a || from === to || this.over || this.phase === 'gift' || !this.rented[to]) return 'no';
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
    const jump = up < 4 && this.has('jump') > 0 && this.rng.next() < 0.2 * this.has('jump');
    const tier = Math.min(MAX_TIER, up + (jump ? 1 : 0)) as Tier;
    this.bays[at] = { id: this.nextId++, kind: a.kind, tier, paid: a.paid + b.paid, cool: RULES.setup, stun: 0, hot: Math.max(a.hot, b.hot), sold: a.sold + b.sold, hits: 0, sig: a.sig || b.sig };
    this.merges++;
    if (this.has('refund')) this.clearOut(at, this.bays[at]!);
    if (this.has('burst')) this.burstT = 3;
    if (this.feverT > 0 && this.has('fever')) this.feverT += 2;
    this.events.push({ kind: 'merge', bay: at, tier, jump });
    this.progress('merge');
    this.reached(tier);
  }

  private reached(tier: Tier) {
    if (tier >= 4) this.stats.golds++;
    if (tier >= 3) this.progress('gold');
    this.bestTier = Math.max(this.bestTier, tier) as Tier;
  }

  /** 点一下变身：旗舰以上 + 专属本事 */
  evolve(bay: number): boolean {
    if (this.over || this.halted || !this.ripe(bay)) return false;
    const s = this.bays[bay]!;
    s.sig = true;
    s.id = this.nextId++;
    s.stun = 0;
    s.cool = 0.4;
    s.hot = RULES.shout;
    this.stats.sigs++;
    this.events.push({ kind: 'evolve', bay, shelf: s.kind });
    return true;
  }

  /** 手指扫过地上：把够得着的小费都捡起来，返回捡了几份 */
  sweep(x: number, y: number, reach: number = RULES.tipReach): number {
    if (this.over || this.halted) return 0;
    let n = 0;
    this.tips = this.tips.filter((p) => {
      if (Math.hypot(p.x - x, p.y - y) > reach) return true;
      n++;
      this.sweeps++;
      this.sweepT = RULES.sweepGap;
      this.stats.tips++;
      this.shoutT = Math.max(0, this.shoutT - RULES.tipVoice);
      // 连着扫，每 10 份多给一份大的
      const coins = p.coins * (this.sweeps % 10 === 0 ? 4 : 1);
      this.coins += coins;
      this.events.push({ kind: 'sweep', x: p.x, y: p.y, coins, n: this.sweeps });
      this.progress('tips');
      if (this.has('sweep')) this.nudge();
      return false;
    });
    return n;
  }

  /** 卖得最猛的那件跟着猛出货一下 */
  private nudge() {
    let best = -1;
    let top = 0;
    this.bays.forEach((s, i) => {
      if (!s || s.stun > 0) return;
      const v = this.powerOf(i) / KINDS[s.kind].every;
      if (v > top) {
        top = v;
        best = i;
      }
    });
    if (best >= 0) this.bays[best]!.hot = Math.max(this.bays[best]!.hot, 1.6);
  }

  private progress(kind: OrderKind, n = 1) {
    const o = this.order;
    if (!o || o.kind !== kind) return;
    o.have = kind === 'streak' ? Math.max(o.have, n) : o.have + n;
    if (o.have < o.need) return;
    o.have = o.need;
    this.stats.orders++;
    this.unhang(1.6);
    if (o.reward === 'coins') this.coins += o.coins;
    else if (o.reward === 'voice') this.shoutT = 0;
    else if (o.reward === 'card') {
      const i = this.offers.findIndex((q) => q.tier === 1);
      if (i >= 0) this.offers[i] = { ...this.offers[i], tier: 2 };
      else this.coins += o.coins;
    } else this.charge(this.feverNeed * 0.2);
    this.events.push({ kind: 'order', order: o });
  }

  private charge(n: number) {
    this.fever = Math.min(this.feverNeed, this.fever + n);
    if (this.charged || this.fever < this.feverNeed) return;
    this.charged = true;
    this.events.push({ kind: 'charged' });
  }

  sell(bay: number): boolean {
    if (!this.bays[bay] || this.over || this.halted) return false;
    this.coins += this.refundOf(bay);
    if (this.has('refund')) this.clearOut(bay, this.bays[bay]!);
    this.bays[bay] = null;
    return true;
  }

  /** 清仓甩卖：合掉、拆掉的那件剩下的货，当场分给身边的人 */
  private clearOut(bay: number, s: Shelf) {
    const c = bayCenter(this.def.map.bays[bay]);
    const r = this.rangeOf(s.kind, s.tier);
    const power = this.dps(bay) * 10;
    for (const g of this.guests) if (g.want > 0 && Math.hypot(g.x - c.x, g.y - c.y) <= r) this.take(g, power, s, true, s.tier);
    this.events.push({ kind: 'pop', x: c.x, y: c.y, r });
  }

  rent(bay: number): boolean {
    const price = this.def.map.bays[bay]?.rent ?? 0;
    if (this.over || this.halted || this.rented[bay] || this.coins < price) return false;
    this.coins -= price;
    this.rented[bay] = true;
    this.events.push({ kind: 'place', bay, tier: 1 });
    return true;
  }

  /** 点一下货架：吆喝。被弄乱的也能马上理好 */
  shout(bay: number): boolean {
    const s = this.bays[bay];
    if (!s || this.over || this.halted || this.shoutT > 0) return false;
    const long = RULES.shout + (this.boon === 'voice' ? 1 : 0);
    s.hot = long;
    s.stun = 0;
    s.cool = Math.min(s.cool, 0.1);
    if (this.has('relay')) for (const n of this.near(bay)) if (this.bays[n]) this.bays[n]!.hot = Math.max(this.bays[n]!.hot, long);
    this.shoutT = this.shoutEvery;
    this.events.push({ kind: 'shout', bay });
    this.progress('shout');
    return true;
  }

  get shoutEvery() {
    return RULES.shoutEvery * (this.boon === 'voice' ? 0.8 : 1);
  }

  get feverNeed() {
    return RULES.fever * (this.has('charge') ? 0.3 : 1);
  }

  /** 一场大促放多久（合成还能再延的不算） */
  get feverLong() {
    return RULES.feverTime + 2 * this.has('fever');
  }

  /** 放大促：全店出货翻倍几秒 */
  sale(): boolean {
    if (this.over || this.halted || this.fever < this.feverNeed) return false;
    this.fever = 0;
    this.charged = false;
    this.feverT = this.feverLong;
    this.events.push({ kind: 'fever' });
    return true;
  }

  /** 这一波的人都进门了，就可以叫下一波；该挑本事、厂家要来的时候得先招呼完 */
  get canCall() {
    return this.phase === 'ready' || (this.phase === 'wave' && this.queue.length === 0 && this.wave < this.def.waves && !this.perkDue && !this.giftDue() && !this.again);
  }

  /** 放话请来的老板伺候好了，还欠着几次挑本事 */
  get owed() {
    return this.again > 0;
  }

  /** 现在叫下一波能拿多少 */
  get callBonus() {
    if (this.wave === 0) return 0;
    // 人还没走完就叫，这一波的清场钱一起给，不吃亏
    return Math.round((this.phase === 'wave' ? RULES.rest + 3 : Math.min(RULES.rest, this.rest)) * RULES.hurry) + (this.phase === 'wave' ? this.clearBonus : 0);
  }

  private get clearBonus() {
    return 14 + this.wave * 3 + (this.boon === 'cash' ? 15 : 0) + (this.has('interest') ? 30 + Math.min(90, Math.floor(this.coins / 40) * 18) : 0);
  }

  private get perkDue() {
    return this.wave % RULES.perkEvery === 0 && this.wave < this.def.waves;
  }

  call(): boolean {
    if (!this.canCall) return false;
    this.coins += this.callBonus;
    if (this.wave > 0) {
      // 早叫几秒，嗓子也早好几秒
      this.shoutT = Math.max(0, this.shoutT - (this.phase === 'wave' ? RULES.rest : this.rest));
      if (this.has('rush')) this.rushT = 15;
    }
    this.startWave();
    return true;
  }

  pick(i: number): boolean {
    const p = this.choice[i];
    if (this.phase !== 'perk' || !p) return false;
    this.learn(p);
    this.resume();
    return true;
  }

  private learn(p: PerkId) {
    this.perks.push(p);
    if (p === 'heart') this.heartsMax += 2;
    if (p === 'heart') this.hearts = this.heartsMax;
    if (p === 'echo') this.charge(this.feverNeed);
  }

  private resume() {
    this.choice = [];
    this.risk = null;
    this.offer();
  }

  /** 还欠几次本事就接着挑，挑完再往下走 */
  private offer() {
    if (this.again > 0) {
      this.again--;
      this.deal();
      if (this.choice.length) {
        this.phase = 'perk';
        return;
      }
    }
    this.next();
  }

  /** 这一波的事都办完了：厂家该来就来，不然歇一会儿等下一波 */
  private next() {
    if (this.giftDue() && this.gifted !== this.wave && this.bays.some((s) => s && s.tier < MAX_TIER)) {
      this.gifted = this.wave;
      this.phase = 'gift';
      return;
    }
    this.phase = 'ready';
    this.rest = RULES.rest;
  }

  /** 先赊一批能到手多少 */
  get loanCoins() {
    return 120 + this.wave * 40;
  }

  /** 接下冒险牌：不挑那三样，换这个（三样全要、赊货除外） */
  gamble(): boolean {
    const r = this.risk;
    if (this.phase !== 'perk' || !r || this.hearts <= RISKS[r].hearts) return false;
    this.hearts -= RISKS[r].hearts;
    if (r === 'dare') {
      for (const p of this.choice) this.learn(p);
      this.skip = true;
    }
    else if (r === 'stake') {
      const own = this.bays.flatMap((s, i) => (s && s.tier < MAX_TIER ? [i] : []));
      own.sort((x, y) => this.bays[y]!.tier - this.bays[x]!.tier).slice(0, 2).forEach((i) => this.lift(i));
    } else if (r === 'boast') this.boast = true;
    else {
      this.coins += this.loanCoins;
      this.taxed = true;
    }
    this.events.push({ kind: 'risk', risk: r });
    // 赊货不耽误挑本事
    if (r === 'loan') {
      this.risk = null;
      return true;
    }
    this.resume();
    return true;
  }

  private lift(bay: number) {
    const s = this.bays[bay]!;
    s.tier = (s.tier + 1) as Tier;
    s.id = this.nextId++;
    s.stun = 0;
    this.events.push({ kind: 'merge', bay, tier: s.tier, jump: false });
    this.reached(s.tier);
  }

  private riskFor(): RiskId | null {
    if (this.wave % 4 !== 0 || this.again > 0) return null;
    const rng = createRng(this.luck ^ Math.imul(this.wave, 0x51ab) ^ 0x7f4a);
    const ok = RISK_IDS.filter((r) => this.hearts > RISKS[r].hearts && !(r === 'loan' && this.taxed) && !(r === 'boast' && this.wave + 1 >= this.def.waves) && !(r === 'stake' && !this.bays.some((s) => s && s.tier < MAX_TIER)));
    return ok.length ? rng.pick(ok) : null;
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
    this.lift(bay);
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

  /** 星星：最多掉一点口碑三颗，剩六成以上两颗，撑过去就有一颗 */
  get stars(): number {
    if (this.phase !== 'won') return 0;
    if (this.pleaded) return 1;
    return this.hearts >= this.heartsMax - 1 ? 3 : this.hearts >= this.heartsMax * 0.6 ? 2 : 1;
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
    this.burstT = Math.max(0, this.burstT - dt);
    this.rushT = Math.max(0, this.rushT - dt);
    this.sweepT = Math.max(0, this.sweepT - dt);
    if (this.sweepT === 0) this.sweeps = 0;
    this.streakT = Math.max(0, this.streakT - dt);
    if (this.streakT === 0) this.streak = 0;
    this.tips = this.tips.filter((p) => (p.t += dt) < RULES.tipLife);
    this.hang(dt);
    if (this.phase === 'ready') {
      this.rest -= dt;
      if (this.rest <= 0) this.startWave();
    }
    if (this.phase === 'wave') {
      this.waveT += dt;
      this.spawnT += dt;
      while (this.queue.length && this.queue[0].at <= this.spawnT) {
        const q = this.queue.shift()!;
        this.enter(q.kind, q.extra);
      }
    }
    this.walk(dt);
    this.serve(dt);
    this.crowd(dt);
    this.fly(dt);
    this.settle();
  }

  /** 街坊小单：挂一张，限时做，过时不候，马上换下一张 */
  private hang(dt: number) {
    if (this.phase !== 'wave') return;
    if (this.order) {
      if ((this.order.t -= dt) <= 0) {
        this.unhang(0.6);
        this.missed = true;
      }
      return;
    }
    if ((this.orderT -= dt) > 0) return;
    this.order = drawOrder(this.jobs, this.nextId++, {
      wave: this.wave, crowd: this.queue.length + this.guests.length, last: this.lastOrder,
      merge: this.bays.some((_, i) => this.twins(i).length > 0) || this.offers.some((o) => this.priceOf(o) <= this.coins && this.bays.some((s) => s?.kind === o.kind && s.tier === o.tier)),
      easy: this.missed,
      gold: this.bays.some((s, i) => !!s && s.tier >= 2 && this.twins(i).length > 0),
    });
    this.missed = false;
  }

  private unhang(wait: number) {
    this.lastOrder = this.order?.kind ?? null;
    this.order = null;
    this.orderT = wait;
  }

  private startWave() {
    this.wave++;
    this.phase = 'wave';
    this.waveT = 0;
    this.spawnT = 0;
    this.queue = [];
    this.waveLeaks = 0;
    let at = 0;
    let boss = false;
    const wave = this.preview(this.wave);
    this.even = evenOf(this.def, wave, this.wave);
    for (const g of wave) {
      at += g.wait;
      for (let i = 0; i < g.n; i++) {
        this.queue.push({ at, kind: g.kind });
        at += g.gap;
      }
      if (g.kind === 'boss') boss = true;
    }
    if (this.boast) {
      this.boast = false;
      this.queue.push({ at: at + 0.5, kind: 'boss', extra: true });
      boss = true;
    }
    this.queue.sort((a, b) => a.at - b.at);
    if (this.has('echo')) this.charge(this.feverNeed * 0.7);
    this.events.push({ kind: 'wave', n: this.wave, boss });
  }

  private enter(kind: GuestKind, extra = false) {
    const d = GUESTS[kind];
    const base = demandOf(this.def, this.wave) * this.even;
    // 放出话去请来的老板，要得比平常多五成
    const full = base * d.hp * (extra ? 1.5 : kind === 'boss' ? this.def.boss : 1);
    const at = along(this.def.map.path, 0, { x: 0, y: 0, face: 0 });
    this.guests.push({
      id: this.nextId++, kind, want: full, full, dist: 0, x: at.x, y: at.y, face: at.face,
      armor: base * d.armor * 0.5, speed: d.speed, slow: 0, slowT: 0, taste: 0,
      coins: d.coins * (RULES.pay + this.wave * RULES.payGrow), trick: kind === 'boss' ? 5 : 1.5, bump: 0, stop: 0, extra,
    });
    if (kind === 'boss') this.events.push({ kind: 'boss' });
  }

  private walk(dt: number) {
    const stars = this.guests.filter((g) => g.kind === 'star');
    for (const g of this.guests) {
      g.slowT = Math.max(0, g.slowT - dt);
      if (g.slowT === 0) g.slow = 0;
      g.bump = Math.max(0, g.bump - dt * 5);
      g.stop = Math.max(0, g.stop - dt);
      let v = g.stop > 0 ? 0 : g.speed * (1 - g.slow);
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
      const late = Math.max(-0.05, s.cool);
      inside.sort((a, b) => b.dist - a.dist);
      const power = this.powerOf(i);
      // 多走的零头留着，快机慢机出货一样多
      s.cool = this.paceOf(i) + late;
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
        if (s.sig && s.hits % 3 === 0) {
          for (const g of inside) g.stop = Math.max(g.stop, g.kind === 'boss' ? 0.6 : 1.4);
          this.events.push({ kind: 'freeze', bay: i, range });
        }
        continue;
      }
      let targets = [inside[0]];
      if (s.kind === 'drink') {
        // 已经在路上的货够他买了，就招呼下一位
        const n = 1 + (s.tier >= 3 ? 1 : 0) + this.has('drink') + (s.sig ? 4 : 0);
        targets = inside.slice(0, n);
      } else if (s.kind === 'bulk') {
        targets = [inside.reduce((a, b) => (b.want > a.want ? b : a))];
      }
      const odds = (s.kind === 'snack' ? (s.tier >= 3 ? 0.28 : 0.16) : 0) + 0.1 * this.has('crit');
      for (const g of targets) {
        const crit = this.rng.next() < odds;
        const far = Math.hypot(g.x - c.x, g.y - c.y);
        this.shots.push({
          id: this.nextId++, kind: s.kind, tier: s.tier, from: { x: c.x, y: c.y }, target: g.id, to: { x: g.x, y: g.y }, t: 0,
          time: (s.kind === 'bulk' ? 0.42 : s.kind === 'promo' ? 0.36 : 0.2) + far * 0.03,
          power: power * (crit ? (s.kind === 'snack' && this.has('snack') ? 4.5 : RULES.crit) : 1), crit,
          bounce: s.kind === 'ice' ? (s.sig ? 8 : 2 + (s.tier >= 3 ? 2 : 0) + 4 * this.has('ice')) : 0, seen: [g.id], shelf: s.id, sig: s.sig,
        });
      }
      this.events.push({ kind: 'shot', bay: i, shelf: s.kind });
      if (s.kind === 'daily') {
        const each = s.tier >= 3 ? 5 : 7;
        if (s.hits % each === 0) {
          const coins = Math.round((s.tier >= 3 ? s.tier * 3 : 3) * (this.has('daily') ? 2 : 1) * (s.sig ? 3 : 1));
          this.coins += coins;
          this.events.push({ kind: 'tip', bay: i, coins });
        }
      }
    }
  }

  /** 抢购圈里的人一直在买 */
  private crowd(dt: number) {
    this.zones = this.zones.filter((z) => {
      const s = this.bays.find((q) => q?.id === z.shelf) ?? null;
      for (const g of this.guests) if (g.want > 0 && Math.hypot(g.x - z.x, g.y - z.y) <= z.r) this.take(g, z.power * dt, s, false, 1, true);
      return (z.t -= dt) > 0;
    });
  }

  private fly(dt: number) {
    const more: Shot[] = [];
    this.shots = this.shots.filter((b) => {
      b.t += dt;
      const g = this.guests.find((q) => q.id === b.target);
      if (g) b.to = { x: g.x, y: g.y };
      if (b.t < b.time) return true;
      const s = this.bays.find((q) => q?.id === b.shelf) ?? null;
      const splash = b.kind === 'promo' ? (1.05 + (b.tier >= 3 ? 0.35 : 0)) * (this.has('promo') ? 1.6 : 1) : 0;
      if (splash) {
        for (const q of this.guests) if (q.want > 0 && Math.hypot(q.x - b.to.x, q.y - b.to.y) <= splash) this.take(q, b.power, s, b.crit);
        if (b.sig) {
          this.zones.push({ id: this.nextId++, x: b.to.x, y: b.to.y, r: splash * 0.95, t: RULES.zoneTime, power: b.power * 0.27, shelf: b.shelf });
          if (this.zones.length > 14) this.zones.shift();
          this.events.push({ kind: 'zone', x: b.to.x, y: b.to.y, r: splash * 0.95 });
        }
      } else if (g && g.want > 0) {
        const over = b.power - g.want;
        this.take(g, b.power, s, b.crit, b.tier);
        if (b.sig) this.spread(b, g, s, over, more);
      }
      this.events.push({ kind: 'hit', x: b.to.x, y: b.to.y, shelf: b.kind, power: b.power, crit: b.crit, splash });
      if (b.bounce > 0) {
        const next = this.guests
          .filter((q) => q.want > 0 && !b.seen.includes(q.id) && Math.hypot(q.x - b.to.x, q.y - b.to.y) < 2.6)
          .sort((p, q) => Math.hypot(p.x - b.to.x, p.y - b.to.y) - Math.hypot(q.x - b.to.x, q.y - b.to.y))[0];
        if (next) more.push({ ...b, id: this.nextId++, from: b.to, target: next.id, to: { x: next.x, y: next.y }, t: 0, time: 0.16, power: b.power * (b.sig ? 1 : 0.85), bounce: b.bounce - 1, seen: [...b.seen, next.id] });
      }
      return false;
    });
    this.shots.push(...more);
  }

  /** 招牌货架命中以后各自的花样 */
  private spread(b: Shot, g: Guest, s: Shelf | null, over: number, more: Shot[]) {
    if (b.kind === 'snack' && b.crit) {
      for (const q of this.guests) if (q !== g && q.want > 0 && Math.hypot(q.x - g.x, q.y - g.y) < 1.6) this.take(q, b.power * 0.5, s, false);
      this.events.push({ kind: 'pop', x: g.x, y: g.y, r: 1.6 });
    } else if (b.kind === 'bulk' && b.seen.length < 5) {
      const q = this.guests.filter((x) => x.want > 0 && !b.seen.includes(x.id) && Math.hypot(x.x - g.x, x.y - g.y) < 3).sort((x, y) => y.dist - x.dist)[0];
      if (q) more.push({ ...b, id: this.nextId++, from: b.to, target: q.id, to: { x: q.x, y: q.y }, t: 0, time: 0.18, power: Math.max(over, b.power * 0.4), seen: [...b.seen, q.id] });
    } else if (b.kind === 'fresh') {
      for (const q of this.guests) if (q !== g && q.want > 0 && q.taste < g.taste && Math.hypot(q.x - g.x, q.y - g.y) < 1.6) q.taste = Math.min(g.taste, q.taste + 1);
    }
  }

  /** 顾客收下一份货；trickle 是抢购圈里细水长流的，不按件挑剔 */
  private take(g: Guest, power: number, s: Shelf | null, crit: boolean, tier: Tier = 1, trickle = false) {
    if (g.want <= 0) return;
    let p = power;
    if (s?.kind === 'fresh') {
      const max = (tier >= 3 ? 14 : 9) * (this.has('fresh') ? 2 : 1);
      p *= 1 + 0.16 * g.taste;
      g.taste = Math.min(max, g.taste + 1);
    }
    if (s?.kind === 'bulk' && (g.kind === 'cart' || g.kind === 'boss')) p *= tier >= 3 ? 1.35 : 1.2;
    if ((g.kind === 'cart' || g.kind === 'boss') && this.has('bigfish')) p *= 1 + 0.6 * this.has('bigfish');
    if (g.slowT > 0 && this.has('chill')) p *= 1.12;
    if (this.has('last') && g.dist > this.length * 0.72) p *= 1.6;
    p = trickle ? (g.armor > 0 ? p * 0.7 : p) : Math.max(p * 0.2, p - g.armor);
    const real = Math.min(p, g.want);
    g.want -= p;
    if (!trickle) g.bump = crit ? 1 : Math.max(g.bump, 0.5);
    if (s) {
      s.sold += real;
      this.sold[s.kind] = (this.sold[s.kind] ?? 0) + real;
    }
  }

  private settle() {
    const word = this.has('word');
    const stay: Guest[] = [];
    const gone: Guest[] = [];
    for (const g of this.guests) {
      if (g.want <= 0) {
        const coins = Math.max(1, Math.round(g.coins));
        this.coins += coins;
        this.served++;
        if (g.kind === 'boss') this.stats.bosses++;
        if (g.extra) this.again = 2;
        this.charge(GUESTS[g.kind].coins * (this.feverT > 0 ? 0.3 : 1));
        this.events.push({ kind: 'paid', x: g.x, y: g.y, coins, guest: g.kind });
        this.drop(g, coins * RULES.tipShare, g.kind === 'boss' ? 8 : g.kind === 'cart' ? 3 : 1);
        this.streak++;
        this.streakT = RULES.streakGap;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        const step = (STREAKS as readonly number[]).indexOf(this.streak);
        const prize = step >= 0 ? 4 + step * 4 + this.wave : 0;
        this.coins += prize;
        this.events.push({ kind: 'streak', x: g.x, y: g.y, n: this.streak, coins: prize });
        this.progress('serve');
        this.progress('streak', this.streak);
        if (word) for (const q of this.guests) if (q !== g && q.want > 0 && Math.hypot(q.x - g.x, q.y - g.y) < 1.5) q.want -= g.full * 0.18 * word;
        continue;
      }
      if (g.kind === 'cart' && !g.part && g.want < g.full / 2) {
        g.part = 1;
        this.drop(g, g.coins * RULES.partShare, 2);
      }
      if (g.kind === 'boss') {
        // 老板买满一截先付一笔，顺手撒几份小费
        const part = Math.floor((1 - g.want / g.full) * RULES.parts);
        if (part > (g.part ?? 0)) {
          g.part = part;
          const coins = Math.round(g.coins * RULES.partShare);
          this.coins += coins;
          this.drop(g, coins * RULES.tipShare, 2);
          this.events.push({ kind: 'deposit', x: g.x, y: g.y, coins, part });
        }
      }
      if (g.dist >= this.length) {
        const hearts = GUESTS[g.kind].hearts;
        this.hearts = Math.max(0, this.hearts - hearts);
        this.leaks[g.kind] = (this.leaks[g.kind] ?? 0) + 1;
        this.lastLeak = { kind: g.kind, short: g.want / g.full };
        this.waveLeaks++;
        gone.push(g);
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
      // 害得口碑掉光的那几位也算在店里，求情时一起劝回来
      else this.guests.push(...gone);
      return;
    }
    if (this.phase === 'wave' && this.queue.length === 0 && this.guests.length === 0) this.clearWave();
  }

  /** 小费撒在脚边；大客户一撒一片 */
  private drop(g: Guest, coins: number, n: number) {
    const { cols, rows } = this.def.map.board;
    for (let i = 0; i < n; i++) {
      const a = g.id + (i * 6.283) / n;
      const r = n > 1 ? 0.55 : 0;
      this.tips.push({
        id: this.nextId++, x: Math.max(0.3, Math.min(cols - 0.3, g.x + Math.cos(a) * r)), y: Math.max(-0.5, Math.min(rows - 0.3, g.y + Math.sin(a) * r)),
        coins: Math.max(1, Math.round(coins / n)), t: 0,
      });
    }
  }

  private clearWave() {
    if (this.waveLeaks === 0 && this.has('heart')) this.hearts = Math.min(this.heartsMax, this.hearts + 1);
    if (this.wave >= this.def.waves) {
      this.phase = 'won';
      this.events.push({ kind: 'won' });
      return;
    }
    const coins = this.clearBonus;
    this.coins += coins;
    this.events.push({ kind: 'clear', n: this.wave, coins });
    this.shots = [];
    this.zones = [];
    if (this.perkDue) {
      if (!this.skip) this.again++;
      this.skip = false;
    }
    this.offer();
  }

  /** 发三项本事。单独一套随机数：每日挑战里人人看到的都一样 */
  private deal() {
    const rng = createRng(this.luck ^ Math.imul(this.wave + this.again * 64, 0x9e3779b1) ^ 0x2545f491);
    const pool = PERK_IDS.filter((p) => {
      const d = PERKS[p];
      return this.has(p) < d.max && (!d.kind || this.deck.includes(d.kind));
    });
    rng.shuffle(pool);
    // 没拿过的专属本事单独算机会：波数少的关来得勤，过半前大约一半人能凑成变身
    const fresh = (p: PerkId) => !!PERKS[p].kind && this.has(p) === 0;
    const tier = (p: PerkId) => Math.max(0, ...this.bays.map((s) => (s && !s.sig && s.kind === PERKS[p].kind ? s.tier : 0)));
    const mine = pool.filter(fresh);
    // 店里已经摆着的那几种优先，等级越高越先来
    const best = rng.next() < 0.6 ? mine.reduce<PerkId | undefined>((a, p) => (a && tier(a) >= tier(p) ? a : p), undefined) : mine[0];
    const own = rng.next() < Math.min(0.75, 4.5 / Math.min(12, this.def.waves)) ? best : undefined;
    const rest = pool.filter((p) => !fresh(p));
    this.choice = own ? rng.shuffle([own, ...rest.slice(0, 2)]) : rest.slice(0, 3);
    this.risk = this.riskFor();
  }
}
