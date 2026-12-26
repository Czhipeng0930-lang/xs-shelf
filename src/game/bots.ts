import { Battle, RULES, type Setup } from './battle';
import { TIER_POWER, type KindId } from './kinds';
import { RISKS, type PerkId, type RiskId } from './perks';
import { coverage } from './maps';
import { createRng } from './rng';

/** 三种模拟玩家：乱点的、普通的、熟练的。只用来验证难度，不进游戏 */
export type Skill = 'random' | 'casual' | 'skilled';

const REACT: Record<Skill, number> = { random: 1.6, casual: 1.5, skilled: 0.6 };
const SWEEP: Record<Skill, number> = { random: 3, casual: 1.1, skilled: 0.45 };
/** 看见地上的快递到点下去，快的几秒、慢的几秒（之后还得等手空下来）；乱点的是碰巧点中，六回里一回 */
const SEE: Record<Skill, [number, number]> = { random: [5, 30], casual: [1, 4], skilled: [0.4, 1.4] };
const GOOD = ['jump', 'set', 'shine', 'lucky', 'burst', 'relay', 'thrift', 'word', 'opening', 'crit', 'sweep', 'interest', 'cash', 'rush', 'bigfish', 'last', 'bulk', 'drink', 'promo', 'chill', 'snack', 'fresh', 'ice', 'fever', 'echo', 'charge', 'small', 'single', 'daily', 'refund', 'heart'];

/** 换一种打法：比较“两种都说得通”的选择，或者拿掉某样操作看过关率掉多少。游戏里用不到 */
export interface Policy {
  /** 不用哪几样 */
  ban?: ('shout' | 'sale' | 'perk' | 'rent' | 'tips' | 'merge' | 'evolve' | 'parcel' | 'stock')[];
  /** 吆喝怎么喊：随便点一件、和随便点一样勤但会挑货架、好了就挑一件喊、挑好了还等人聚拢 */
  shout?: 'any' | 'aim' | 'best' | 'wait';
  /** 有空位就先铺开，铺满了才合 */
  wide?: boolean;
  /** 手上总留这么多钱不花 */
  save?: number;
  /** 提前叫波：从不、稳的时候、能叫就叫 */
  early?: 'never' | 'safe' | 'always';
  /** 大促：攒满就放、等人扎堆或老板来（熟练的默认就等） */
  sale?: 'now' | 'wait';
  /** 冒险牌：、口碑宽裕时、或只看这一张 */
  risk?: 'never' | 'safe' | 'always' | RiskId;
  /** 只让这一种变身 */
  only?: KindId;
  /** 头一次挑本事时一定拿这项 */
  first?: PerkId;
  /** 接着打一局现成的 */
  battle?: Battle;
  /** 每一步看一眼，量数用 */
  watch?: (b: Battle, dt: number) => void;
}

export function playBot(setup: Setup, skill: Skill, seed = 1, limit = 1500, plead = true, how: Policy = {}): Battle {
  const b = how.battle ?? new Battle({ luck: seed * 7717, ...setup });
  const rng = createRng(seed * 7919 + 13);
  const ban = new Set(how.ban);
  let cd = 0.5;
  let sweepCd = 1;
  let seen = 0;
  let box = 0;
  const step = 1 / 20;
  let stuck = 0;
  let forced = how.first;
  let shown = false;
  while (!b.over && b.t < limit && stuck < 400) {
    if (b.phase === 'down') {
      if (plead) b.plead();
      else b.giveUp();
      continue;
    }
    if (b.phase === 'gift') {
      const own = b.bays.flatMap((s, i) => (s && s.tier < b.maxTier ? [i] : []));
      b.gift(skill === 'random' ? rng.pick(own) : own.reduce((x, y) => (b.bays[y]!.tier > b.bays[x]!.tier ? y : x)));
      continue;
    }
    if (b.phase === 'perk') {
      stuck++;
      if (ban.has('perk')) {
        b.pick(0);
        b.perks = [];
        continue;
      }
      if (forced) {
        b.choice = [forced];
        b.pick(0);
        forced = undefined;
        continue;
      }
      // 比较某张冒险牌时，让它一定出现
      if (how.risk && how.risk in RISKS && b.wave === 4 && !shown) {
        b.risk = how.risk as RiskId;
        shown = true;
      }
      const calm = b.risk ? b.hearts - RISKS[b.risk].hearts >= 3 : false;
      const dare = how.risk === 'never' ? false : how.risk === 'always' ? true : how.risk === 'safe' ? calm : how.risk ? b.risk === how.risk && b.wave === 4 && calm : skill === 'skilled' ? calm && b.hearts >= 4 : rng.next() < 0.25;
      if (b.risk && dare && b.gamble()) continue;
      // 普通玩家一半时候会跟着“离变身很近”的提示走
      const near = b.choice.findIndex((p) => b.noteOf(p));
      b.pick(skill === 'skilled' ? best(b) : skill === 'casual' && near >= 0 && rng.next() < 0.5 ? near : rng.int(b.choice.length));
      continue;
    }
    b.update(step);
    how.watch?.(b, step);
    b.events.length = 0;
    // 手闲着的时候扫一把地上的小费：一次划过一小段
    sweepCd -= step;
    if (sweepCd <= 0 && b.tips.length && !ban.has('tips')) {
      sweepCd = SWEEP[skill] * (0.7 + rng.next() * 0.6);
      const p = b.tips[0];
      b.sweep(p.x, p.y, 1.2);
    }
    // 快递落地：过一会儿才看见，手空了再去点；拖到收走就错过了
    if (b.parcels.sent > seen) {
      seen = b.parcels.sent;
      const [lo, hi] = SEE[skill];
      box = b.t + lo + rng.next() * (hi - lo);
    }
    cd -= step;
    if (cd > 0) continue;
    cd = REACT[skill] * (0.7 + rng.next() * 0.6);
    if (b.parcel && b.t >= box && !ban.has('parcel') && b.unpack(skill === 'skilled' ? lift(b) : undefined)) continue;
    if (skill === 'random') {
      const r = rng.next();
      if (r < 0.5) b.buy(rng.int(3), b.free().length ? rng.pick(b.free()) : undefined);
      else if (r < 0.75) b.drag(rng.int(b.bays.length), rng.int(b.bays.length));
      else if (r < 0.8) b.sale();
      if (b.wave === 0 && b.t > 8) b.call();
      continue;
    }
    act(b, skill, rng.next(), how);
  }
  return b;
}

/** 熟练的把快递拖给谁：能升到旗舰的先来，其次卖得最多的；都够大了就点一下换钱 */
function lift(b: Battle): number | undefined {
  const own = b.bays.flatMap((_, i) => (b.canUnpack(i) ? [i] : []));
  return own.length ? own.reduce((x, y) => (b.bays[y]!.tier - b.bays[x]!.tier || b.dps(y) - b.dps(x)) > 0 ? y : x) : undefined;
}

/** 熟练的怎么挑本事：能凑变身的先拿，缺口碑先补 */
function best(b: Battle): number {
  const now = b.choice.findIndex((p) => b.noteOf(p) === 'now');
  const soon = b.choice.findIndex((p) => b.noteOf(p) === 'soon');
  const score = b.choice.map((p) => (p === 'heart' ? (b.hearts <= 2 ? 99 : 1) : 30 - GOOD.indexOf(p)));
  const i = score.indexOf(Math.max(...score));
  if (b.choice[i] === 'heart') return i;
  return now >= 0 ? now : soon >= 0 && !b.bays.some((s) => s?.sig) ? soon : i;
}

function pair(b: Battle): [number, number] | null {
  let best: [number, number] | null = null;
  let low = 9;
  for (let i = 0; i < b.bays.length; i++) {
    const t = b.twins(i);
    if (t.length && b.bays[i]!.tier < low) {
      low = b.bays[i]!.tier;
      // 合到位置更好的那一格
      const range = b.rangeOf(b.bays[i]!.kind, 1);
      const worth = (j: number) => coverage(b.def.map, j, range) * (b.prime(j) ? RULES.prime : 1);
      best = worth(i) >= worth(t[0]) ? [t[0], i] : [i, t[0]];
    }
  }
  return best;
}

export function act(b: Battle, skill: Skill, r: number, how: Policy = {}) {
  const no = (x: NonNullable<Policy['ban']>[number]) => how.ban?.includes(x) ?? false;
  const danger = b.guests.some((g) => g.dist > b.length * 0.7 && g.want > g.full * 0.35);
  // 存钱的打法：前几波照样花，后面留一笔；眼看要漏人了再动用
  const purse = b.coins - (how.save && b.wave >= 4 && !danger ? how.save : 0);
  if (!no('evolve') && (skill === 'skilled' || r < 0.5)) {
    const ripe = b.bays.findIndex((s, i) => b.ripe(i) && (!how.only || s!.kind === how.only));
    if (ripe >= 0 && b.evolve(ripe)) return;
  }
  // 挑了连轴转就是冲着提前叫去的：人快走完了，先想着叫
  if (b.has('rush') && how.early !== 'never' && b.wave > 0 && b.canCall && !danger && b.guests.length < 4 && (skill === 'skilled' || r > 0.6) && b.call()) return;
  const boss = b.guests.some((g) => g.kind === 'boss' && g.dist > 3);
  if (!no('sale') && b.fever >= b.feverNeed && (how.sale === 'now' ? true : how.sale === 'wait' || skill === 'skilled' ? boss || danger || b.guests.length >= 10 : r < 0.5)) {
    b.sale();
    return;
  }
  if (!no('shout') && b.shoutT <= 0 && b.guests.length) {
    const way = how.shout ?? (skill === 'casual' ? 'any' : 'wait');
    if (way === 'aim') {
      const { at } = loudest(b);
      if (at >= 0 && r < 0.4 && b.shout(at)) return;
    } else if (way === 'any') {
      const own = b.bays.flatMap((s, i) => (s ? [i] : []));
      if (own.length && r < 0.4 && b.shout(own[Math.floor(r * 211) % own.length])) return;
    } else {
      const { at, ears } = loudest(b);
      // 会挑时候的：人聚到三位以上、来了大单、或者眼看要漏人才喊
      const big = b.guests.some((g) => g.kind === 'boss' || g.kind === 'cart');
      if (at >= 0 && (way === 'best' || ears >= 3 || big || danger || b.bays[at]!.stun > 0) && b.shout(at)) return;
    }
  }
  const p = no('merge') || (how.wide && b.free().length) ? null : pair(b);
  if (p) {
    b.drag(p[0], p[1]);
    return;
  }
  const owned = (k: KindId, t: number) => b.bays.some((s) => s && s.kind === k && s.tier === t);
  const cards = b.offers.map((o, i) => ({ o, i, price: b.priceOf(o) })).filter((c) => c.price <= purse);
  const match = cards.filter((c) => owned(c.o.kind, c.o.tier));
  const free = b.free();
  const locked = b.rented.findIndex((x) => !x);
  const canRent = !no('rent') && locked >= 0 && purse >= b.def.map.bays[locked]?.rent;
  // 到顶的货架还能补货：有人在跟前才值得花这个钱
  const fill = no('stock') || match.length ? undefined : cards.find((c) => (c.o.tier <= 2 || purse > c.price * 2) && b.stockSpot(c.o.kind) >= 0 && b.earsOf(b.stockSpot(c.o.kind)) >= (skill === 'casual' ? 1 : 2));
  if (skill === 'casual') {
    if (fill && !free.length && r < 0.6 && b.buy(fill.i, b.stockSpot(fill.o.kind)) === 'ok') return;
    const c = (r < 0.7 ? match[0] : undefined) ?? (free.length ? cards[Math.floor(r * 97) % Math.max(1, cards.length)] : undefined);
    // 店里满了，或者钱够了一时兴起，就去租
    if (canRent && b.wave > 0 && (!free.length || r > 0.8) && b.rent(locked)) return;
    if (c) b.buy(c.i);
    else if (!free.length && purse > 40 && r < 0.5) b.reroll();
    else if (b.wave > 0 && b.canCall && how.early === 'always') b.call();
    else if (b.wave > 0 && b.canCall && how.early !== 'never' && b.hearts >= 3 && !danger && b.guests.length < 4 && r > 0.8) b.call();
    if (b.wave === 0 && !c) b.call();
    return;
  }
  // 好货架放好位置：旺铺和够得着通道长的那几格留给最能卖的
  const spots = b.bays.map((s, i) => ({ i, p: s ? TIER_POWER[s.tier - 1] : 0, c: coverage(b.def.map, i, 2.4) * (b.prime(i) ? RULES.prime : 1) })).filter((x) => b.rented[x.i]);
  if (b.twist?.id !== 'stay') for (const x of spots) for (const y of spots) if (x.p > y.p * 2 && y.c > x.c * 1.2) {
    b.drag(x.i, y.i);
    return;
  }
  // 熟练：有空位先铺开，没空位只买能合的；钱多就租旺铺、换一批
  if (canRent && (b.wave >= 2 || !free.length)) {
    b.rent(locked);
    return;
  }
  if (match.length) {
    b.buy(match[0].i);
    return;
  }
  if (free.length > 0 && cards.length) {
    const c = cards.sort((x, y) => value(b, y.o.kind) - value(b, x.o.kind))[0];
    b.buy(c.i);
    return;
  }
  if (fill && !free.length && b.buy(fill.i, b.stockSpot(fill.o.kind)) === 'ok') return;
  if ((free.length === 0 && purse > 60 || b.rerollPrice === 0 && purse >= 20 && b.bays.some(Boolean))) {
    b.reroll();
    return;
  }
  if (b.wave === 0) b.call();
  else if (how.early !== 'never' && b.canCall && (how.early === 'always' || (b.guests.length < 3 && b.hearts === b.heartsMax))) b.call();
}

/** 对着哪件喊最划算：当场那一份乘人数，加上后面几秒多卖的；快走到门口的人更要紧 */
function loudest(b: Battle): { at: number; ears: number } {
  let at = -1;
  let top = 0;
  let ears = 0;
  const all = b.bays.flatMap((s, i) => (s ? [b.dps(i)] : []));
  const mean = all.reduce((x, y) => x + y, 0) / Math.max(1, all.length);
  b.bays.forEach((s, i) => {
    if (!s) return;
    const c = { x: b.def.map.bays[i].x + 1, y: b.def.map.bays[i].y + 0.5 };
    const near = b.guests.filter((g) => Math.hypot(g.x - c.x, g.y - c.y) < b.earshot(i));
    if (!near.length) return;
    const each = b.dps(i);
    const v = near.reduce((n, g) => n + Math.min(g.want, (each * (1 - RULES.shoutShare) + mean * RULES.shoutShare) * RULES.shoutGrab) * (0.6 + g.dist / b.length) * (g.heard ? RULES.shoutStale : 1) * (g.bored === s.kind ? RULES.bored : 1), 0) + each * RULES.shout * (RULES.shoutRate - 1) + (s.stun > 0 ? each * 2 : 0);
    if (v > top) {
      top = v;
      at = i;
      ears = near.length;
    }
  });
  return { at, ears };
}

function value(b: Battle, k: KindId) {
  const n = b.bays.filter((s) => s?.kind === k).length;
  return k === 'chill' ? (n ? 0 : 5) : k === 'daily' ? (n ? 0 : b.wave < 4 ? 6 : 1) : 3 - n * 0.5;
}
