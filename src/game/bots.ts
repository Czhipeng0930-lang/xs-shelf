import { Battle, type Setup } from './battle';
import { TIER_POWER, type KindId } from './kinds';
import { RISKS } from './perks';
import { coverage } from './maps';
import { createRng } from './rng';

/** 三种模拟玩家：乱点的、普通的、熟练的。只用来验证难度，不进游戏 */
export type Skill = 'random' | 'casual' | 'skilled';

const REACT: Record<Skill, number> = { random: 1.6, casual: 1.5, skilled: 0.6 };
const SWEEP: Record<Skill, number> = { random: 3, casual: 1.1, skilled: 0.45 };
const GOOD = ['jump', 'set', 'shine', 'lucky', 'burst', 'relay', 'thrift', 'word', 'opening', 'crit', 'sweep', 'interest', 'cash', 'rush', 'bigfish', 'last', 'bulk', 'drink', 'promo', 'chill', 'snack', 'fresh', 'ice', 'fever', 'echo', 'charge', 'small', 'single', 'daily', 'refund', 'heart'];

export function playBot(setup: Setup, skill: Skill, seed = 1, limit = 1500, plead = true): Battle {
  const b = new Battle({ luck: seed * 7717, ...setup });
  const rng = createRng(seed * 7919 + 13);
  let cd = 0.5;
  let sweepCd = 1;
  const step = 1 / 20;
  let stuck = 0;
  while (!b.over && b.t < limit && stuck < 400) {
    if (b.phase === 'down') {
      if (plead) b.plead();
      else b.giveUp();
      continue;
    }
    if (b.phase === 'gift') {
      const own = b.bays.flatMap((s, i) => (s && s.tier < 5 ? [i] : []));
      b.gift(skill === 'random' ? rng.pick(own) : own.reduce((x, y) => (b.bays[y]!.tier > b.bays[x]!.tier ? y : x)));
      continue;
    }
    if (b.phase === 'perk') {
      let i = rng.int(b.choice.length);
      if (skill === 'skilled') {
        const score = b.choice.map((p) => (p === 'heart' ? (b.hearts <= 2 ? 99 : 1) : 30 - GOOD.indexOf(p)));
        i = score.indexOf(Math.max(...score));
      }
      if (skill === 'skilled') {
        // 能凑变身的先拿，冒险只在口碑宽裕时接
        const now = b.choice.findIndex((p) => b.noteOf(p) === 'now');
        const soon = b.choice.findIndex((p) => b.noteOf(p) === 'soon');
        const sigs = b.bays.filter((s) => s?.sig).length;
        if (b.choice[i] !== 'heart') i = now >= 0 ? now : sigs === 0 && soon >= 0 ? soon : i;
        if (b.risk && b.risk !== 'loan' && b.hearts - RISKS[b.risk].hearts >= 4 && b.gamble()) {
          stuck++;
          continue;
        }
      } else if (b.risk && rng.next() < 0.25 && b.gamble()) {
        stuck++;
        continue;
      }
      b.pick(i);
      stuck++;
      continue;
    }
    b.update(step);
    b.events.length = 0;
    // 手闲着的时候扫一把地上的小费：一次划过一小段
    sweepCd -= step;
    if (sweepCd <= 0 && b.tips.length) {
      sweepCd = SWEEP[skill] * (0.7 + rng.next() * 0.6);
      const p = b.tips[0];
      b.sweep(p.x, p.y, 1.2);
    }
    cd -= step;
    if (cd > 0) continue;
    cd = REACT[skill] * (0.7 + rng.next() * 0.6);
    if (skill === 'random') {
      const r = rng.next();
      if (r < 0.5) b.buy(rng.int(3), b.free().length ? rng.pick(b.free()) : undefined);
      else if (r < 0.75) b.drag(rng.int(b.bays.length), rng.int(b.bays.length));
      else if (r < 0.8) b.sale();
      if (b.wave === 0 && b.t > 8) b.call();
      continue;
    }
    act(b, skill, rng.next());
  }
  return b;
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
      best = coverage(b.def.map, i, range) >= coverage(b.def.map, t[0], range) ? [t[0], i] : [i, t[0]];
    }
  }
  return best;
}

export function act(b: Battle, skill: Skill, r: number) {
  if (skill === 'skilled' || r < 0.5) {
    const ripe = b.bays.findIndex((_, i) => b.ripe(i));
    if (ripe >= 0 && b.evolve(ripe)) return;
  }
  const danger = b.guests.some((g) => g.dist > b.length * 0.7 && g.want > g.full * 0.35);
  const boss = b.guests.some((g) => g.kind === 'boss' && g.dist > 3);
  if (b.fever >= b.feverNeed && (skill === 'casual' ? r < 0.5 : boss || danger)) {
    b.sale();
    return;
  }
  if (b.shoutT <= 0 && b.guests.length) {
    if (skill === 'casual') {
      const own = b.bays.flatMap((s, i) => (s ? [i] : []));
      if (own.length && r < 0.4 && b.shout(own[Math.floor(r * 211) % own.length])) return;
    } else {
      let at = -1;
      let top = 0;
      b.bays.forEach((s, i) => {
        if (!s) return;
        const c = { x: b.def.map.bays[i].x + 1, y: b.def.map.bays[i].y + 0.5 };
        const load = b.guests.filter((g) => Math.hypot(g.x - c.x, g.y - c.y) < b.rangeOf(s.kind, s.tier)).reduce((n, g) => n + g.want * (0.4 + g.dist / b.length), 0);
        const v = load > 0 ? b.dps(i) * Math.min(1, load / (b.dps(i) * 3)) * (s.stun > 0 ? 1.4 : 1) : 0;
        if (v > top) {
          top = v;
          at = i;
        }
      });
      if (at >= 0 && b.shout(at)) return;
    }
  }
  const p = pair(b);
  if (p) {
    b.drag(p[0], p[1]);
    return;
  }
  const owned = (k: KindId, t: number) => b.bays.some((s) => s && s.kind === k && s.tier === t);
  const cards = b.offers.map((o, i) => ({ o, i, price: b.priceOf(o) })).filter((c) => c.price <= b.coins);
  const match = cards.filter((c) => owned(c.o.kind, c.o.tier));
  if (skill === 'casual') {
    const c = (r < 0.7 ? match[0] : undefined) ?? cards[Math.floor(r * 97) % Math.max(1, cards.length)];
    if (c) b.buy(c.i);
    if (b.wave === 0 && !cards.length) b.call();
    return;
  }
  // 熟练：有空位先铺开，没空位只买能合的；钱多就租货位、换一批
  const free = b.free();
  if (match.length) {
    b.buy(match[0].i);
    return;
  }
  const locked = b.rented.findIndex((x) => !x);
  if (locked >= 0 && free.length === 0 && b.coins >= b.def.map.bays[locked].rent) {
    b.rent(locked);
    return;
  }
  if (free.length > 0 && cards.length) {
    const c = cards.sort((x, y) => value(b, y.o.kind) - value(b, x.o.kind))[0];
    b.buy(c.i);
    return;
  }
  if (free.length === 0 && b.coins > 60) {
    b.reroll();
    return;
  }
  // 好货架放好位置
  const order = b.bays.map((s, i) => ({ i, s, c: coverage(b.def.map, i, 2.4) }));
  for (const x of order) for (const y of order) if (x.s && b.rented[y.i] && y.c > x.c + 0.4 && TIER_POWER[x.s.tier - 1] > (y.s ? TIER_POWER[y.s.tier - 1] : 0) * 2) {
    b.drag(x.i, y.i);
    return;
  }
  if (b.wave === 0) b.call();
  else if (b.canCall && b.guests.length < 3 && b.hearts === b.heartsMax) b.call();
}

function value(b: Battle, k: KindId) {
  const n = b.bays.filter((s) => s?.kind === k).length;
  return k === 'chill' ? (n ? 0 : 5) : k === 'daily' ? (n ? 0 : b.wave < 4 ? 6 : 1) : 3 - n * 0.5;
}
