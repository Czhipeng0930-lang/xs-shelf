import { Battle, type Setup } from './battle';
import type { Policy } from './bots';
import { createRng } from './rng';

/**
 * 走神的真人：一只手，两三秒才动一下，偶尔愣几秒；小费一半时候去扫，扫要占手；
 * 四分之一的时候没看见能合的，合成方向随便，三成货摆错位，本事随便挑，不看变身提示。
 * 只给测试和量数用，不进游戏。打法照第 7 版评委甲的来，别为了数字好看去改它。
 */
export function playHuman(setup: Setup, seed = 1, limit = 1500, plead = true, how: Policy = {}): Battle {
  const b = how.battle ?? new Battle({ luck: seed * 7717, ...setup });
  const g = createRng(seed * 104729 + 71);
  const no = new Set(how.ban);
  const step = 1 / 20;
  let cd = 2;
  let n = 0;
  let seen = 0;
  let box = 0;
  while (!b.over && b.t < limit && n++ < 80000) {
    if (b.phase === 'down') {
      if (plead && g.next() < 0.85) b.plead();
      else b.giveUp();
      continue;
    }
    if (b.phase === 'gift') {
      const own = b.bays.flatMap((s, i) => (s && s.tier < b.maxTier ? [i] : []));
      const top = own.reduce((x, y) => (b.bays[y]!.tier > b.bays[x]!.tier ? y : x));
      b.gift(g.next() < 0.6 ? top : g.pick(own));
      continue;
    }
    if (b.phase === 'perk') {
      if (no.has('perk')) {
        b.pick(0);
        b.perks = [];
        continue;
      }
      if (b.risk && g.next() < 0.15 && b.gamble()) continue;
      b.pick(g.int(b.choice.length));
      continue;
    }
    b.update(step);
    how.watch?.(b, step);
    b.events.length = 0;
    // 地上来了快递：愣两到六秒才看见，十回里有两回压根没看见
    if (b.parcels.sent > seen) {
      seen = b.parcels.sent;
      box = g.next() < 0.2 ? Infinity : b.t + 2 + g.next() * 4;
    }
    if ((cd -= step) > 0) continue;
    cd = 2 + g.next() + (g.next() < 0.06 ? 4 : 0);
    if (b.parcel && b.t >= box && !no.has('parcel') && b.unpack()) continue;
    if (b.tips.length && !no.has('tips') && g.next() < 0.5) {
      for (const p of b.tips.slice(0, 2)) b.sweep(p.x, p.y, 0.9);
      cd = 0.9;
      continue;
    }
    const ripe = b.bays.findIndex((_, i) => b.ripe(i));
    if (ripe >= 0 && !no.has('evolve') && g.next() < 0.6) {
      b.evolve(ripe);
      continue;
    }
    if (b.fever >= b.feverNeed && !no.has('sale') && g.next() < 0.45) {
      b.sale();
      continue;
    }
    const own = b.bays.flatMap((s, i) => (s ? [i] : []));
    if (b.shoutT <= 0 && b.guests.length && own.length && !no.has('shout') && g.next() < 0.3) {
      b.shout(g.pick(own));
      continue;
    }
    const pairs = own.filter((i) => b.twins(i).length);
    if (pairs.length && !no.has('merge') && g.next() < 0.75) {
      const i = g.pick(pairs);
      b.drag(i, g.pick(b.twins(i)));
      continue;
    }
    if (own.length > 1 && g.next() < 0.05) {
      b.drag(g.pick(own), g.int(b.bays.length));
      continue;
    }
    const lock = b.rented.findIndex((x) => !x);
    if (lock >= 0 && !no.has('rent') && b.coins >= b.def.map.bays[lock].rent && b.wave > 0 && g.next() < (b.free().length ? 0.1 : 0.5) && b.rent(lock)) continue;
    const can = b.offers.map((o, i) => ({ o, i })).filter((c) => b.priceOf(c.o) <= b.coins);
    const m = can.filter((c) => own.some((i) => b.bays[i]!.kind === c.o.kind && b.bays[i]!.tier === c.o.tier));
    const free = b.free();
    if (m.length && g.next() < 0.7) {
      b.buy(m[0].i, free.length && g.next() < 0.3 ? g.pick(free) : undefined);
      continue;
    }
    if (can.length && free.length) {
      b.buy(g.pick(can).i, g.next() < 0.3 ? g.pick(free) : undefined);
      continue;
    }
    // 满级的能补货：一半时候想得起来，也不看人多人少
    const fill = !free.length && !no.has('stock') ? can.find((c) => b.stockSpot(c.o.kind) >= 0) : undefined;
    if (fill && b.guests.length && g.next() < 0.5) {
      b.buy(fill.i);
      continue;
    }
    if (!free.length && b.coins > 40 && g.next() < 0.4) {
      b.reroll();
      continue;
    }
    if (b.wave === 0) b.call();
    else if (b.canCall && b.hearts >= 4 && b.guests.length < 3 && g.next() < 0.1) b.call();
  }
  return b;
}
