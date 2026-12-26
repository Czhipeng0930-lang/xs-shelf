import { describe, expect, it } from 'vitest';
import { Battle, PERK, RULES } from './battle';
import { playBot, type Policy, type Skill } from './bots';
import { playHuman } from './human';
import { GUESTS, KIND_IDS, KINDS, SIGS, type KindId, type Tier } from './kinds';
import { demandOf, endlessDef, evenOf, giftWave, LEVELS, levelDef, TEST_FROM, testWave, waveOf } from './levels';
import { along, coverage, nooks, pathLength } from './maps';
import { drawOrder, rewardText, type Order } from './orders';
import { PERK_IDS, PERKS, type BoonId } from './perks';
import { createRng } from './rng';

const deck: KindId[] = ['snack', 'drink', 'promo'];
const make = (level = 1, seed = 1) => new Battle({ def: levelDef(level), seed, deck });
const put = (b: Battle, bay: number, kind: KindId, tier: Tier = 1) => {
  b.bays[bay] = { id: 1000 + bay, kind, tier, paid: 40, cool: 0, stun: 0, hot: 0, sold: 0, hits: 0, sig: false };
};
const run = (b: Battle, seconds: number) => {
  for (let t = 0; t < seconds && !b.over && b.phase !== 'perk'; t += 0.05) b.update(0.05);
};

describe('进货与合成', () => {
  it('开局三张卡里一定有一对，头十秒就能合一次', () => {
    for (let seed = 1; seed < 40; seed++) {
      const b = make(1, seed);
      const kinds = b.offers.map((o) => o.kind);
      const pair = b.offers.findIndex((o, i) => kinds.indexOf(o.kind) !== i);
      expect(pair).toBeGreaterThan(-1);
      const a = kinds.indexOf(b.offers[pair].kind);
      expect(b.buy(a)).toBe('ok');
      // 补进来的新卡会换掉第一张，成对的另一张还在原位
      expect(b.buy(pair)).toBe('ok');
      const [x, y] = b.bays.flatMap((s, i) => (s ? [i] : []));
      expect(b.drag(x, y)).toBe('merge');
      expect(b.bays[y]!.tier).toBe(2);
      expect(b.bays[x]).toBeNull();
    }
  });

  it('越买越贵，钱不够买不成', () => {
    const b = make();
    const before = b.priceOf(b.offers[0]);
    const coins = b.coins;
    b.buy(0);
    expect(b.coins).toBe(coins - before);
    expect(b.priceOf({ kind: 'snack', tier: 1 })).toBe(Math.round(KINDS.snack.price + RULES.inflation));
    b.coins = 3;
    expect(b.buy(0)).toBe('poor');
  });

  it('不一样的对调，空位搬过去，没租的放不下，顶级不能再合', () => {
    const b = make(5);
    put(b, 0, 'snack');
    put(b, 1, 'drink');
    expect(b.drag(0, 1)).toBe('swap');
    expect(b.bays[0]!.kind).toBe('drink');
    expect(b.drag(0, 4)).toBe('move');
    expect(b.drag(4, 2)).toBe('no');
    put(b, 0, 'snack', 5);
    put(b, 1, 'snack', 5);
    expect(b.drag(0, 1)).toBe('swap');
  });

  it('合成的一件比两件分开卖得多', () => {
    const b = make();
    put(b, 0, 'snack');
    put(b, 1, 'snack');
    const two = b.dps(0) + b.dps(1);
    b.drag(0, 1);
    expect(b.dps(1)).toBeGreaterThan(two);
  });

  it('拆掉退六成，租货位要花钱', () => {
    const b = make(5);
    put(b, 0, 'snack');
    const coins = b.coins;
    b.sell(0);
    expect(b.coins).toBe(coins + 24);
    const price = b.def.map.bays[2].rent;
    b.coins = price - 1;
    expect(b.rent(2)).toBe(false);
    b.coins = price;
    expect(b.rent(2)).toBe(true);
    expect(b.coins).toBe(0);
  });
});

describe('顾客与口碑', () => {
  it('一件货架都不摆，第一波就关门', () => {
    const b = make();
    b.call();
    run(b, 60);
    expect(b.phase).toBe('down');
    b.giveUp();
    expect(b.phase).toBe('lost');
    expect(b.wave).toBe(1);
  });

  it('口碑掉光能求一次情，只有一次，而且最多一颗星；无尽不给', () => {
    const b = make();
    b.call();
    run(b, 60);
    expect(b.plead()).toBe(true);
    expect(b.hearts).toBe(RULES.plea);
    expect(b.feverT).toBeGreaterThan(0);
    run(b, 60);
    expect(b.phase).toBe('lost');
    b.phase = 'won';
    b.hearts = 5;
    expect(b.stars).toBe(1);
    const e = new Battle({ def: endlessDef(1, false), seed: 1, deck });
    e.call();
    run(e, 90);
    expect(e.phase).toBe('lost');
  });

  it('过半时厂家来一趟，点哪件哪件白升一级；一关只有一次', () => {
    const b = make(5);
    expect(LEVELS.every((l) => Array.from({ length: l.waves - 1 }, (_, i) => new Battle({ def: l, seed: 1, deck }).giftDue(i + 1)).filter(Boolean).length === 1)).toBe(true);
    put(b, 0, 'snack', 3);
    b.wave = 5;
    b.phase = 'wave';
    b.update(0.01);
    expect(b.phase).toBe('gift');
    expect(b.buy(0)).toBe('no');
    expect(b.gift(1)).toBe(false);
    expect(b.gift(0)).toBe(true);
    expect(b.bays[0]!.tier).toBe(4);
    expect(b.phase).toBe('ready');
  });

  it('大老板走掉扣四点口碑', () => {
    const b = make(5);
    b.guests.push({ id: 1, kind: 'boss', want: 9, full: 9, dist: b.length, x: 0, y: 0, face: 0, armor: 0, speed: 1, slow: 0, slowT: 0, taste: 0, coins: 1, trick: 9, bump: 0, stop: 0, extra: false });
    b.update(0.01);
    expect(b.hearts).toBe(1);
  });

  it('冷柜让人走慢，吆喝让出货变快、还能理好弄乱的货架', () => {
    const b = make(1);
    put(b, 0, 'chill', 2);
    b.call();
    run(b, 6);
    expect(b.guests.some((g) => g.slow > 0.2)).toBe(true);
    b.bays[0]!.stun = 2;
    const slow = b.paceOf(0);
    expect(b.shout(0)).toBe(true);
    expect(b.bays[0]!.stun).toBe(0);
    expect(b.paceOf(0)).toBeCloseTo(slow / RULES.shoutRate);
    expect(b.shout(0)).toBe(false);
  });

  it('提前叫下一波多给钱；大促要攒满才能放', () => {
    const b = make();
    expect(b.sale()).toBe(false);
    b.fever = b.feverNeed;
    expect(b.sale()).toBe(true);
    b.wave = 1;
    b.phase = 'ready';
    b.rest = 4;
    const coins = b.coins;
    expect(b.call()).toBe(true);
    expect(b.coins).toBe(coins + 4 * RULES.hurry);
  });

  it('同样的种子和操作，结果一模一样', () => {
    const go = () => playBot({ def: levelDef(6), seed: 6000, deck: ['snack', 'drink', 'promo', 'chill'] }, 'skilled', 3);
    const [a, b] = [go(), go()];
    expect([a.wave, a.coins, a.hearts, a.served, a.t]).toEqual([b.wave, b.coins, b.hearts, b.served, b.t]);
  });
});

/** 打开第 1 波，店里站着几位怎么也买不够的 */
const person = (over: object) => ({ id: 1, kind: 'normal' as const, want: 100, full: 100, dist: 4, x: 2, y: 2, face: 0, armor: 0, speed: 0, slow: 0, slowT: 0, taste: 0, coins: 20, trick: 99, bump: 0, stop: 0, extra: false, ...over });
const open = (level = 5) => {
  const b = make(level);
  b.wave = 1;
  b.phase = 'wave';
  return b;
};
const crowd = (b: Battle, n = 6) => {
  for (let i = 0; i < n; i++) b.guests.push(person({ id: 50 + i, x: 20, want: 1e9, full: 1e9 }));
};

describe('变身、小费、小单和冒险', () => {
  it('旗舰以上加专属本事才能变身，一种一件；合成以后招牌还在', () => {
    const b = make(1);
    put(b, 0, 'snack', 2);
    b.perks = ['snack'];
    expect(b.ripe(0)).toBe(false);
    put(b, 0, 'snack', 3);
    b.perks = [];
    expect(b.evolve(0)).toBe(false);
    b.perks = ['snack'];
    const before = b.powerOf(0);
    expect(b.evolve(0)).toBe(true);
    expect(b.powerOf(0)).toBeCloseTo(before * SIGS.snack.power);
    put(b, 1, 'snack', 3);
    expect(b.ripe(1)).toBe(false);
    b.drag(1, 0);
    expect(b.bays[0]).toMatchObject({ tier: 4, sig: true });
  });

  it('招呼完的顾客留下小费：扫到拿全额，没空扫的到点自动收一半', () => {
    const b = make(1);
    b.wave = 1;
    b.phase = 'wave';
    const guest = (id: number) => ({ id, kind: 'normal' as const, want: 0, full: 9, dist: 4, x: 2, y: 2, face: 0, armor: 0, speed: 1, slow: 0, slowT: 0, taste: 0, coins: 10, trick: 9, bump: 0, stop: 0, extra: false });
    b.guests.push(guest(1), { ...guest(2), want: 9, dist: 1 });
    b.update(0.01);
    expect(b.tips).toHaveLength(1);
    const { x, y } = b.tips[0];
    expect(b.sweep(x + 3, y)).toBe(0);
    const coins = b.coins;
    expect(b.sweep(x + 0.2, y)).toBe(1);
    expect(b.coins).toBeGreaterThan(coins);
    b.guests.push(guest(3));
    b.update(0.01);
    const full = b.tips[0].coins;
    b.drain();
    for (let i = 0; i < 100 && b.tips.length; i++) b.update(0.05);
    expect(b.tips).toHaveLength(0);
    expect(b.drain().find((e) => e.kind === 'drop')).toMatchObject({ coins: Math.round(full / 2) });
  });

  it('提前叫下一波不会丢掉清场钱；厂家要来的那一波不能提前叫', () => {
    const b = make(5);
    b.wave = 1;
    b.phase = 'wave';
    expect(b.canCall).toBe(true);
    expect(b.callBonus).toBeGreaterThanOrEqual(14 + 3);
    b.wave = Array.from({ length: 8 }, (_, i) => i + 1).find((w) => b.giftDue(w))!;
    expect(b.canCall).toBe(false);
  });

  it('厂家来的时候不能拆也不能挪，卡不死', () => {
    const b = make(1);
    put(b, 0, 'snack');
    b.phase = 'gift';
    expect(b.sell(0)).toBe(false);
    expect(b.drag(0, 1)).toBe('no');
  });

  it('冒险牌：代价当场付，口碑不够不给接', () => {
    const b = make(6);
    b.phase = 'perk';
    b.choice = ['jump', 'set', 'word'];
    b.risk = 'dare';
    b.hearts = 2;
    expect(b.gamble()).toBe(false);
    b.hearts = 5;
    expect(b.gamble()).toBe(true);
    expect(b.hearts).toBe(3);
    expect(b.perks).toEqual(['jump', 'set', 'word']);
    expect(b.phase).toBe('ready');
  });

  it('赊货：钱马上到手，本事照挑，后面都贵一成；三样全要以后，下一次没得挑', () => {
    const b = make(6);
    b.wave = 4;
    b.phase = 'perk';
    b.choice = ['jump', 'set', 'word'];
    b.risk = 'loan';
    const [coins, price] = [b.coins, b.priceOf({ kind: 'bulk', tier: 1 })];
    b.gamble();
    expect(b.coins).toBe(coins + b.loanCoins);
    expect(b.priceOf({ kind: 'bulk', tier: 1 })).toBeGreaterThan(price);
    expect(b.risk).toBeNull();
    expect(b.phase).toBe('perk');
    b.risk = 'dare';
    b.gamble();
    b.wave = 6;
    b.phase = 'wave';
    b.update(0.01);
    expect(b.phase).not.toBe('perk');
  });

  it('放出话去：下一波多一位老板，伺候好了连挑两次', () => {
    const b = make(6);
    b.wave = 4;
    b.phase = 'perk';
    b.choice = ['jump', 'set', 'word'];
    b.risk = 'boast';
    b.gamble();
    b.call();
    for (let t = 0; t < 60 && !b.guests.some((g) => g.extra); t++) {
      b.guests = b.guests.filter((g) => g.kind === 'boss');
      b.update(0.5);
    }
    const boss = b.guests.find((g) => g.extra)!;
    expect(boss).toBeTruthy();
    b.guests = [boss];
    boss.want = 0;
    for (let t = 0; t < 40 && !b.halted; t++) {
      for (const g of b.guests) g.want = 0;
      b.update(0.5);
    }
    expect(b.phase).toBe('perk');
    b.pick(0);
    expect(b.phase).toBe('perk');
    b.pick(0);
    expect(b.phase).not.toBe('perk');
  });

  it('出货快慢和帧率无关', () => {
    const sold = (fps: number) => {
      const b = make(1);
      put(b, 0, 'drink', 1);
      b.guests.push({ id: 1, kind: 'normal', want: 1e9, full: 1e9, dist: 4, x: 0, y: 0, face: 0, armor: 0, speed: 0, slow: 0, slowT: 0, taste: 0, coins: 1, trick: 9, bump: 0, stop: 0, extra: false });
      b.wave = 1;
      b.phase = 'wave';
      for (let i = 0; i < fps * 20; i++) b.update(1 / fps);
      return b.bays[0]!.hits;
    };
    expect(Math.abs(sold(30) - sold(120))).toBeLessThanOrEqual(2);
  });

  it('旺铺卖得更多；老板买满一截先付一笔；推车客走的时候撒三份小费', () => {
    const b = make(5);
    const at = b.def.map.bays.findIndex((x) => x.rent > 0);
    put(b, 0, 'snack');
    const plain = b.powerOf(0);
    put(b, 0, 'drink');
    put(b, at, 'snack');
    expect(b.powerOf(at)).toBeCloseTo(plain * RULES.prime);
    const guest = { id: 1, kind: 'boss' as const, want: 50, full: 100, dist: 4, x: 2, y: 2, face: 0, armor: 0, speed: 0, slow: 0, slowT: 0, taste: 0, coins: 100, trick: 9, bump: 0, stop: 0, extra: false };
    const c = make(1);
    c.wave = 1;
    c.phase = 'wave';
    c.guests.push(guest, { ...guest, id: 2, kind: 'cart', want: 0 });
    c.update(0.01);
    expect(c.events.find((e) => e.kind === 'deposit')).toMatchObject({ part: 2 });
    expect(c.tips).toHaveLength(7);
  });

  it('小单过时换一张，没做成的下一张是最简单的', () => {
    // 第三轮改过：小单隔一阵才来一张，不再一张接一张
    const b = open(6);
    crowd(b);
    const wait = () => {
      const from = b.t;
      while (!b.order && b.t - from < 60) b.update(0.05);
      return b.t - from;
    };
    expect(wait()).toBeGreaterThan(RULES.orderMiss - 1);
    expect(b.order).toMatchObject({ kind: 'shout', need: 1 });
    const { id, life } = b.order!;
    for (let t = 0; t < life + 1 && b.order?.id === id; t += 0.05) b.update(0.05);
    expect(b.order).toBeNull();
    expect(wait()).toBeGreaterThan(RULES.orderMiss - 2);
    expect(b.order).toMatchObject({ kind: 'shout' });
    // 做成了的，下一张更晚
    b.shoutT = 0;
    put(b, 0, 'snack');
    b.shout(0);
    expect(b.stats.orders).toBe(1);
    expect(wait()).toBeGreaterThan(RULES.orderGap - 1);
  });

  it('本事：老主顾价送换一批，清仓甩卖合成时分货，好评返场加口碑', () => {
    const b = make(1);
    expect(b.rerollPrice).toBe(RULES.reroll);
    b.perks = ['thrift', 'refund'];
    const coins = b.coins;
    expect(b.reroll()).toBe(true);
    expect(b.coins).toBe(coins);
    expect(b.rerollPrice).toBe(RULES.reroll);
    put(b, 0, 'snack');
    put(b, 1, 'snack');
    b.guests.push({ id: 1, kind: 'normal', want: 1e6, full: 1e6, dist: 4, x: 3, y: 1.5, face: 0, armor: 0, speed: 0, slow: 0, slowT: 0, taste: 0, coins: 1, trick: 9, bump: 0, stop: 0, extra: false });
    b.drag(0, 1);
    expect(b.guests[0].want).toBeLessThan(1e6);
    b.phase = 'perk';
    b.choice = ['heart'];
    b.hearts = 2;
    b.pick(0);
    expect([b.hearts, b.heartsMax]).toEqual([5 + PERK.heart, 5 + PERK.heart]);
  });

  it('输了选的帮手，开局就生效', () => {
    const go = (boon: BoonId) => new Battle({ def: levelDef(3), seed: 1, deck, boon });
    expect(go('cash').coins).toBe(levelDef(3).coins + 60);
    expect(go('shelf').bestTier === 3 || go('shelf').bays.some((s) => s?.tier === 3)).toBe(true);
    expect(go('heart').hearts).toBe(7);
    expect(go('perk').perks).toHaveLength(1);
  });
});

describe('第二轮的规矩', () => {
  it('放大促那一下，店里每位当场抢走一截：空店里放就白瞎了', () => {
    const b = open();
    b.fever = b.feverNeed;
    b.guests.push(person({}), person({ id: 2, kind: 'boss' }));
    expect(b.saleNow).toBe(true);
    b.sale();
    expect(b.guests.map((g) => Math.round(g.want))).toEqual([100 - RULES.flash * 100, 100 - RULES.flashBoss * 100]);
    expect(b.drain().find((e) => e.kind === 'fever')).toMatchObject({ n: 2, boss: true });
    expect(open().saleNow).toBe(false);
  });

  it('老板爱凑热闹：旁边有人买够，他跟着买一截，离得远就不管', () => {
    const b = open();
    b.guests.push(person({ want: 0 }), person({ id: 2, kind: 'boss' }), person({ id: 3, kind: 'boss', dist: 14 }));
    b.update(0.001);
    expect(b.guests.map((g) => g.want)).toEqual([100 - RULES.lure * 100, 100]);
  });

  it('普通顾客买一截付一截，加起来不多不少', () => {
    const b = open();
    const g = person({});
    b.guests.push(g, person({ id: 2 }));
    const from = b.coins;
    g.want = 40;
    b.update(0.001);
    expect(b.coins - from).toBe(10);
    g.want = 0;
    b.update(0.001);
    expect(b.coins - from).toBe(20);
  });

  it('歇业时手上还有得合就多等一会儿；没事可做就早点开门', () => {
    const wait = (pair: boolean) => {
      const b = open();
      b.phase = 'ready';
      b.rest = RULES.rest;
      b.coins = 0;
      put(b, 0, 'snack');
      if (pair) put(b, 1, 'snack');
      const from = b.t;
      while (b.phase === 'ready' && b.t < 60) b.update(0.05);
      return b.t - from;
    };
    expect(wait(false)).toBeLessThan(RULES.rest);
    expect(wait(true)).toBeGreaterThan(RULES.holdMax - 1);
    expect(wait(true)).toBeLessThan(RULES.holdMax + RULES.hold + 1);
  });

  it('店快摆满时，卡片里总有一张能直接合上去', () => {
    for (let seed = 1; seed < 30; seed++) {
      const b = make(2, seed);
      b.coins = 9999;
      for (let i = 0; i < 25; i++) {
        b.buy(i % 3);
        if (b.free().length || b.bays.every((s) => s!.tier === 5)) continue;
        expect(b.offers.some((o) => b.bays.some((s) => s!.kind === o.kind && s!.tier === o.tier))).toBe(true);
      }
    }
  });

  it('冰淇淋车传完一圈再传回来：两个人之间也能传八下，普通冰柜一人一下', () => {
    const hits = (sig: boolean) => {
      const b = open();
      put(b, 0, 'ice', 3);
      b.bays[0]!.sig = sig;
      b.guests.push(person({ want: 1e9, full: 1e9 }), person({ id: 2, x: 2.5, want: 1e9, full: 1e9 }));
      b.update(0.01);
      b.bays[0]!.cool = 99;
      b.events.length = 0;
      for (let i = 0; i < 60; i++) b.update(0.05);
      return b.events.filter((e) => e.kind === 'hit').length;
    };
    expect(hits(false)).toBe(2);
    expect(hits(true)).toBeGreaterThanOrEqual(8);
  });

  it('连输三次的帮法：开局一件黄金货架，点一下就变身', () => {
    const b = new Battle({ def: levelDef(3), seed: 1, deck, rescue: 'snack', boon: 'perk' });
    const at = b.bays.findIndex((s) => s?.tier === 4);
    expect(b.ripe(at)).toBe(true);
    expect(b.evolve(at)).toBe(true);
    expect(new Set(b.perks).size).toBe(2);
  });

  it('下一次有没有本事可挑：三样全要以后空一次，空的那一波可以提前叫，叫了也只空一次', () => {
    const b = make(9);
    put(b, 0, 'snack');
    b.wave = 4;
    b.phase = 'perk';
    b.choice = ['jump', 'set', 'word'];
    b.risk = 'dare';
    b.gamble();
    b.wave = 6;
    b.phase = 'wave';
    expect(b.perkNext).toBe(false);
    expect(b.canCall).toBe(true);
    b.call();
    expect([b.wave, b.perkNext]).toEqual([7, false]);
    b.wave = 8;
    expect(b.perkNext).toBe(true);
    expect(b.canCall).toBe(false);
  });
});

describe('第三轮的规矩', () => {
  /** 冷场到快递落地 */
  const quiet = (b: Battle, most = 30) => {
    const from = b.t;
    while (!b.parcel && b.t - from < most) b.update(0.05);
    return b.t - from;
  };

  it('冷场了厂家送一箱快递来，不白升级，要自己点开；手上有得合就晚点来；第一关没有', () => {
    const b = open();
    put(b, 0, 'snack', 1);
    put(b, 1, 'drink', 2);
    crowd(b);
    const t = quiet(b);
    expect(t).toBeGreaterThan(RULES.lull - 0.1);
    expect(t).toBeLessThan(RULES.lull + 0.2);
    expect(b.drain().some((e) => e.kind === 'merge')).toBe(false);
    expect(b.bays[0]!.tier).toBe(1);
    const { x, y } = b.parcel!;
    expect(b.unpack()).toBe(true);
    expect(b.bays.map((s) => s?.tier ?? 0).slice(0, 2)).toEqual([2, 2]);
    // 拆开只有这一条事件，不再跟一条 merge
    expect(b.drain().filter((e) => e.kind !== 'shot' && e.kind !== 'hit')).toEqual([{ kind: 'unpack', x, y, bay: 0, shelf: 'snack', tier: 2 }]);
    expect(b.unpack()).toBe(false);
    expect(b.parcels).toEqual({ sent: 1, opened: 1 });

    const c = open();
    put(c, 0, 'snack', 2);
    put(c, 1, 'snack', 2);
    crowd(c);
    expect(quiet(c)).toBeGreaterThan(RULES.lullBusy - 0.1);
    const one = make(1);
    one.wave = 1;
    one.phase = 'wave';
    crowd(one);
    expect(quiet(one)).toBeGreaterThanOrEqual(30);
  });

  it('快递最多把货架升到旗舰，黄金要自己合；都够大了就给钱；没拆的到点收走，给一半', () => {
    const b = open();
    put(b, 0, 'snack', 3);
    crowd(b);
    quiet(b);
    const coins = b.coins;
    b.unpack();
    expect(b.bays[0]!.tier).toBe(3);
    expect(b.coins - coins).toBe(b.parcelCoins);
    expect(b.drain().at(-1)).toMatchObject({ kind: 'unpack', coins: RULES.parcelPay + RULES.parcelGrow });
    quiet(b);
    const from = b.coins;
    for (let t = 0; t < RULES.parcelLife + 0.1; t += 0.05) b.update(0.05);
    expect(b.parcel).toBeNull();
    expect(b.coins - from).toBe(Math.round(b.parcelCoins / 2));
  });

  it('快递落在角落：不占货位，不挡通道，不贴着面板；存了再接还在', () => {
    for (const l of [...LEVELS, endlessDef(1, true), endlessDef(2, true)]) {
      const spots = nooks(l.map);
      expect(spots.length, l.name).toBeGreaterThan(0);
      for (const c of spots) {
        expect(l.map.bays.some((b) => c.x > b.x && c.x < b.x + 2 && c.y > b.y && c.y < b.y + 1)).toBe(false);
        expect(c.x > 0 && c.x < l.map.board.cols && c.y > 0).toBe(true);
        expect(c.y).toBeLessThan(l.map.board.rows - 2);
        for (let d = 0; d < pathLength(l.map.path); d += 0.2) {
          const p = along(l.map.path, d, { x: 0, y: 0, face: 0 });
          expect(Math.hypot(p.x - c.x, p.y - c.y)).toBeGreaterThan(0.9);
        }
      }
    }
    const b = open();
    crowd(b);
    quiet(b);
    const c = Battle.load(b.def, b.save())!;
    expect(c.parcel).toEqual(b.parcel);
    // 旧存档里没有这些新东西，也接得上
    const old = b.save();
    for (const k of ['parcel', 'parcels', 'loud', 'praised', 'orders']) delete old[k];
    expect(Battle.load(b.def, old)?.parcel).toBeNull();
  });

  it('第一关不出小单；没教过吆喝的新手也先不出', () => {
    for (const set of [{ def: levelDef(1) }, { def: levelDef(3), orders: false }]) {
      const b = new Battle({ seed: 1, deck, ...set });
      b.wave = 1;
      b.phase = 'wave';
      crowd(b);
      for (let t = 0; t < 40; t += 0.05) b.update(0.05);
      expect(b.order).toBeNull();
    }
  });

  it('小单少而实在：白升一级只给难做的；没有“马上能吆喝”', () => {
    const rng = createRng(5);
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const o = drawOrder(rng, i, { wave: 7, crowd: 16, last: 'shout', merge: true, gold: true, easy: false });
      seen.add(rewardText(o));
      if (o.reward === 'lift') expect(['gold', 'streak']).toContain(o.kind);
      if (o.kind === 'gold' || o.kind === 'streak') expect(['lift', 'card']).toContain(o.reward);
    }
    expect([...seen].sort()).toEqual([`¥${25 + 7 * 8}`, '一件货架升一级', '下次吆喝加倍', '大促攒一半', '白送旗舰卡'].sort());
  });

  it('小单奖的卡：不要钱、换一批也留着、不算进涨价；下次吆喝加倍只用一次', () => {
    const b = open(6);
    b.fever = 0;
    const done = (reward: Order['reward']) => {
      b.order = { id: 1, kind: 'shout', need: 1, have: 0, reward, t: 9, life: 14, coins: 50, tier: 3 };
      b.shoutT = 0;
      put(b, 0, 'snack', 1);
      b.shout(0);
    };
    done('card');
    const i = b.offers.findIndex((o) => o.free);
    expect(b.priceOf(b.offers[i])).toBe(0);
    b.coins = 500;
    b.reroll();
    expect(b.offers[i]).toMatchObject({ tier: 3, free: true });
    const { buys, coins } = b;
    expect(b.buy(i, 3)).not.toBe('no');
    expect([b.buys, b.coins]).toEqual([buys, coins]);
    done('fever');
    expect(b.fever).toBeCloseTo(b.feverNeed / 2);
    done('voice');
    expect(b.loud).toBe(true);
    const grab = () => {
      b.guests = [person({ want: 1e9, full: 1e9, ...near(b, 0) })];
      b.shoutT = 0;
      b.shout(0);
      return 1e9 - b.guests[0].want;
    };
    const big = grab();
    expect(b.loud).toBe(false);
    expect(big / grab()).toBeCloseTo(RULES.shoutLoud);
  });

  const near = (b: Battle, bay: number) => ({ x: b.def.map.bays[bay].x + 1, y: b.def.map.bays[bay].y + 1 });

  it('吆喝：够得着的当场都抢一份，够不着的没份；歇得久，所以要挑时候、挑货架', () => {
    const b = open();
    put(b, 0, 'snack', 2);
    b.guests.push(person({ ...near(b, 0) }), person({ id: 2, ...near(b, 0) }), person({ id: 3, x: 30 }));
    expect(b.earsOf(0)).toBe(2);
    expect(b.shout(0)).toBe(true);
    const each = (b.powerOf(0) / KINDS.snack.every) * RULES.shoutGrab;
    expect(b.guests.map((g) => Math.round(100 - g.want))).toEqual([Math.round(each), Math.round(each), 0]);
    expect(b.drain().find((e) => e.kind === 'shout')).toMatchObject({ bay: 0, n: 2, loud: false });
    expect(b.shoutT).toBe(RULES.shoutEvery);
    expect(RULES.shoutEvery).toBeGreaterThanOrEqual(5);
    expect(RULES.shoutEvery).toBeLessThanOrEqual(7);
    // 提前叫下一波，嗓子也早好
    b.call();
    expect(b.shoutT).toBeCloseTo(RULES.shoutEvery - RULES.rest);
  });

  it('中场大考：厂家来之前那一波要得特别多，正好过半；头两关没有', () => {
    for (const l of LEVELS) {
      const w = giftWave(l);
      expect(w / l.waves).toBeGreaterThanOrEqual(0.5);
      expect(w).toBeLessThan(l.waves);
      if (l.id < TEST_FROM) {
        expect([testWave(l), l.test]).toEqual([0, 1]);
        continue;
      }
      const calm = { ...l, test: 1 };
      expect(demandOf(l, w)).toBeCloseTo(demandOf(calm, w) * l.test);
      // 不是大考的那几关，中场来的是头一位老板
      if (!testWave(l)) expect(waveOf(l, l.id * 1000, w).some((g) => g.kind === 'boss')).toBe(true);
      else expect(l.test).toBeGreaterThan(1);
    }
    const b = make(6);
    b.wave = giftWave(b.def) - 1;
    expect(b.rushNext).toBe(true);
    b.call();
    expect(b.drain().find((e) => e.kind === 'wave')).toMatchObject({ rush: true });
  });

  it('老板最后一口买得再多，定金一笔不少；只有压轴那一波的头一位点名夸奖卖得最多的那件', () => {
    const go = (wave: number, steps: number[]) => {
      const b = open();
      b.wave = wave;
      put(b, 0, 'snack', 1);
      put(b, 1, 'drink', 2);
      b.bays[1]!.sold = 99;
      const g = person({ kind: 'boss', coins: 100 });
      b.guests.push(g, person({ id: 9, kind: 'boss', want: 1e9, full: 1e9, x: 20 }));
      const from = b.coins;
      for (const w of steps) {
        g.want = w;
        b.update(0.0001);
      }
      const e = b.drain();
      return { coins: b.coins - from, tiers: b.bays.slice(0, 2).map((s) => s!.tier), praise: e.filter((x) => x.kind === 'praise').length };
    };
    const last = levelDef(5).waves;
    const slow = go(last, [79, 59, 39, 19, 0]);
    expect(slow).toMatchObject({ tiers: [1, 3], praise: 1 });
    expect(go(last, [0])).toEqual(slow);
    expect(go(last - 1, [0])).toMatchObject({ coins: slow.coins, tiers: [1, 2], praise: 0 });
  });

  it('放出话去请来的老板撞上中场大考，不再往上加；前四关没有冒险牌，第五关不怂恿人请老板', () => {
    const want = (wave: number) => {
      const b = make(6);
      b.wave = wave;
      b.phase = 'ready';
      b.risk = 'boast';
      b.phase = 'perk';
      b.choice = ['jump', 'set', 'word'];
      b.gamble();
      b.call();
      const from = b.t;
      while (!b.guests.some((g) => g.extra) && b.t - from < 60) {
        b.guests = [];
        b.update(0.2);
      }
      return b.guests.find((g) => g.extra)!.want / demandOf({ ...b.def, test: 1 }, b.wave) / evenOf(b.def, b.preview(b.wave), b.wave);
    };
    expect(want(giftWave(levelDef(6)) - 1)).toBeCloseTo(want(1));
    for (let seed = 1; seed < 80; seed++) for (const level of [1, 3, 5]) {
      const b = make(level, seed);
      b.wave = 4;
      b.phase = 'wave';
      put(b, 0, 'snack');
      b.update(0.01);
      if (level < 5) expect(b.risk).toBeNull();
      expect(b.risk).not.toBe('boast');
    }
  });

  it('连轴转、眼疾手快、返场大促：照说明上写的来', () => {
    const b = open(6);
    put(b, 0, 'snack');
    put(b, 1, 'drink');
    b.wave = 1;
    b.perks = ['rush'];
    const slow = [b.paceOf(0), b.paceOf(1)];
    b.call();
    expect([b.paceOf(0), b.paceOf(1)]).toEqual(slow.map((x) => x / 2));
    b.guests = [person({ want: 1e9, full: 1e9, x: 20 })];
    for (let t = 0; t < PERK.rush + 0.1; t += 0.05) b.update(0.05);
    expect(b.paceOf(0)).toBeCloseTo(slow[0]);
    b.perks = ['sweep'];
    b.tips = [{ id: 1, x: 2, y: 2, coins: 3, t: 0 }];
    b.sweep(2, 2);
    expect(b.paceOf(1)).toBeCloseTo(slow[1] / PERK.sweepRate);
    b.perks = ['echo'];
    b.fever = b.feverNeed;
    b.sale();
    expect(b.fever).toBeCloseTo(b.feverNeed * PERK.echo);
  });

  it('说明里写的数，和规则对得上', () => {
    const says = (p: keyof typeof PERKS, ...words: string[]) => words.forEach((w) => expect(PERKS[p].desc, p).toContain(w));
    const cn = '零一二三四五六七八九十';
    says('heart', `加 ${PERK.heart}`);
    says('fever', `多 ${PERK.fever} 秒`, '延 2 秒', '照样攒');
    says('rush', `${PERK.rush} 秒`, '快一倍');
    says('small', `${PERK.small} 倍`);
    says('single', `${cn[PERK.single]}倍`);
    says('charge', `${cn[PERK.charge * 10]}成`, `只剩${cn[PERK.chargePart * 10]}成`);
    says('crit', '除了冷柜');
    says('ice', `多传${'零一两三'[PERK.ice]}位`);
    says('chill', '一成半');
    expect(PERK.chill).toBe(0.15);
    says('bulk', '三成半');
    expect(PERK.bulk).toBe(0.35);
    says('last', '快一倍');
    expect(PERK.last).toBe(2);
    says('bigfish', '两倍半');
    expect(1 + PERK.bigfish).toBe(2.5);
    says('echo', `攒回${cn[PERK.echo * 10]}成`);
    // 钱生钱：清一波多 50，手上每 40 再多 20，最多 150
    const b = open(6);
    b.phase = 'wave';
    b.coins = 0;
    const plain = b.callBonus;
    b.perks = ['interest'];
    expect(b.callBonus - plain).toBe(50);
    b.coins = 80;
    expect(b.callBonus - plain).toBe(90);
    b.coins = 9999;
    expect(b.callBonus - plain).toBe(150);
    says('interest', '¥50', '¥40', '¥20', '¥150');
    // 冰棍：一支招呼三位，旗舰以上多传两位
    expect(KINDS.ice.role).toContain('三位');
    expect(KINDS.ice.star).toContain('两位');
  });

  it('开门前的提示不骗人：主播不能挑着招呼，冰棍不说“传三人”', () => {
    for (const l of LEVELS) {
      expect(l.hint).not.toContain('先招呼');
      expect(l.hint).not.toContain('传三人');
    }
  });
});

describe('关卡', () => {
  it('二十关的店面都走得通，每个货位都够得着通道', () => {
    expect(LEVELS).toHaveLength(20);
    for (const l of LEVELS) {
      expect(pathLength(l.map.path)).toBeGreaterThan(10);
      l.map.bays.forEach((_, i) => expect(coverage(l.map, i, 2.2)).toBeGreaterThan(3));
      const end = along(l.map.path, 999, { x: 0, y: 0, face: 0 });
      expect(end.y).toBeGreaterThan(l.map.board.rows);
      for (let w = 1; w <= l.waves; w++) expect(waveOf(l, l.id * 1000, w).length).toBeGreaterThan(0);
    }
  });

  it('主播不会一个人来，最后一波人最多', () => {
    for (const l of LEVELS) {
      const size = Array.from({ length: l.waves }, (_, i) => waveOf(l, l.id * 1000, i + 1));
      for (const w of size) expect(w.every((g) => g.kind === 'star')).toBe(false);
      expect(demandOf(l, l.waves)).toBeGreaterThan(demandOf(l, l.waves - 1));
      const heads = size.map((w) => w.reduce((n, g) => n + g.n, 0));
      const need = size.map((w, i) => demandOf(l, i + 1) * evenOf(l, w, i + 1) * w.reduce((n, g) => n + g.n * GUESTS[g.kind].hp * (g.kind === 'boss' ? l.boss : 1), 0));
      for (const list of [heads, need]) expect(list.at(-1)).toBeGreaterThan(Math.max(...list.slice(0, -1)));
    }
  });

  it('第 6 关起每局至少挑四次本事；第 10 关前每两关至少有一种新货架', () => {
    for (const l of LEVELS.slice(5)) expect(Array.from({ length: l.waves - 1 }, (_, i) => i + 1).filter((w) => w % RULES.perkEvery === 0).length).toBeGreaterThanOrEqual(4);
    const from = KIND_IDS.map((k) => KINDS[k].from);
    for (let l = 1; l <= 9; l++) expect(from.some((x) => x === l || x === l + 1), `${l}`).toBe(true);
  });

  it('新面孔一定单独露过脸，老板压轴', () => {
    const l = levelDef(5);
    expect(waveOf(l, 5000, 1).every((g) => g.kind === 'normal')).toBe(true);
    expect(waveOf(l, 5000, l.waves).some((g) => g.kind === 'boss')).toBe(true);
  });

  it('每项本事都能拿，专属的本事只给带了那种货架的人', () => {
    for (const p of PERK_IDS) expect(PERKS[p].desc.length).toBeGreaterThan(4);
    const b = make(6);
    for (let i = 0; i < 60; i++) {
      b.wave = 2;
      b.phase = 'wave';
      b.update(0.01);
      expect(b.choice).toHaveLength(3);
      for (const p of b.choice) if (PERKS[p].kind) expect(deck).toContain(PERKS[p].kind);
      b.perks = [];
      b.choice = [];
    }
  });
});

/** 难度底线：改数值以后先看这里。局数不多，线画得比目标松，专抓“整个歪了” */
describe('难度', () => {
  interface Tally { win: number; idle: number; gap: number; gold: number; late: number; time: number; hurt: number }
  /** 熟练度按普通玩家打到这一关实际攒到的算 */
  const tally = (level: number, skill: Skill | 'human', n: number, how: Policy = {}): Tally => {
    const own = KIND_IDS.filter((k) => KINDS[k].from <= level);
    const out: Tally = { win: 0, idle: 0, gap: 0, gold: 0, late: 0, time: 0, hurt: 0 };
    const def = levelDef(level);
    let lost = 0;
    for (let s = 1; s <= n; s++) {
      const four = [...new Set([0, 3, 6, 1, 4, 7, 2, 5].map((i) => own[(i + s) % own.length]))].slice(0, 4);
      const ranks = Object.fromEntries(four.map((k) => [k, level === 1 ? 0 : skill === 'human' ? 0.35 + 0.2 * level : 0.6 + 0.25 * level]));
      let idle = 0;
      let all = 0;
      let gap = 0;
      let last = 0;
      let hurt = false;
      const watch = (b: Battle, dt: number) => {
        // 标准原来的五种：合成、清波、大促、推车和老板买单；加上变身、拆快递。都是玩家自己做的
        if (b.events.some((e) => e.kind === 'leak') && b.wave <= (def.waves * 2) / 3) hurt = true;
        if (b.events.some((e) => ['merge', 'clear', 'fever', 'evolve', 'unpack'].includes(e.kind) || (e.kind === 'paid' && (e.guest === 'cart' || e.guest === 'boss')))) {
          gap = Math.max(gap, b.t - last);
          last = b.t;
        }
        if (b.wave === 0) return;
        all += dt;
        // 没事可做（小费不算事）：大促没满、吆喝没好、买不起或没处放、没得合、没得变身、租不起
        const busy = b.fever >= b.feverNeed || !!b.parcel || (b.shoutT <= 0 && b.guests.length > 0) || b.bays.some((_, i) => b.twins(i).length > 0 || b.ripe(i) || (!b.rented[i] && b.coins >= b.def.map.bays[i].rent))
          || b.offers.some((o) => b.priceOf(o) <= b.coins && (b.free().length > 0 || b.bays.some((x) => x?.kind === o.kind && x.tier === o.tier)));
        if (!busy) idle += dt;
      };
      const set = { def, seed: level * 1000, deck: four, ranks };
      const b = skill === 'human' ? playHuman(set, s, 1500, true, { ...how, watch }) : playBot(set, skill, s, 1500, true, { ...how, watch });
      if (b.phase === 'won') out.win += 1 / n;
      else {
        lost++;
        if (b.wave > (def.waves * 2) / 3) out.late++;
      }
      out.idle += idle / all / n;
      out.gap += gap / n;
      out.gold += b.bestTier >= 4 ? 1 / n : 0;
      out.time += b.t / n;
      out.hurt += hurt ? 1 / n : 0;
    }
    out.late = lost ? out.late / lost : 1;
    return out;
  };

  it('第 1 关乱点也多半能过', () => {
    expect(tally(1, 'random', 30).win).toBeGreaterThan(0.45);
  }, 60_000);

  it.each([3, 5, 9, 15, 20])('第 %i 关：乱点过不了，普通的有输有赢，熟练的过得去', (level) => {
    expect(tally(level, 'random', 40).win).toBeLessThan(0.2);
    const c = tally(level, 'casual', 30);
    expect(c.win).toBeGreaterThan(0.4);
    expect(c.win).toBeLessThan(0.97);
    expect(c.idle).toBeLessThan(0.33);
    // 第 5 关老板关中段最闲，26 是现在的底线，别再往上
    expect(c.gap).toBeLessThan(26);
    expect(c.gold).toBeGreaterThan(0.8);
    expect(c.late).toBeGreaterThan(0.45);
    expect(c.time).toBeLessThan(360);
    expect(tally(level, 'skilled', 20).win).toBeGreaterThan(0.65);
  }, 60_000);

  // 第三轮的真人线比第二轮低：第 2 到 4 关收紧，让普通玩家也尝得到输；连着打两三次能过，见 数值.md
  it.each([[1, 0.9], [2, 0.12], [3, 0.15], [5, 0.12], [10, 0.08], [15, 0.05]] as const)('走神的真人：第 %i 关也过得去', (level, low) => {
    expect(tally(level, 'human', 30).win).toBeGreaterThan(low);
  }, 60_000);

  let base: number | undefined;
  const mean = (how: Policy) => [12, 17, 20].reduce((n, l) => n + tally(l, 'casual', 30, how).win, 0) / 3;
  it.each([['shout', 0.08], ['sale', 0.08], ['perk', 0.08], ['rent', 0.08], ['tips', 0.03]] as const)('不用 %s，后面几关明显更难', (x, low) => {
    base ??= mean({});
    expect(base - mean({ ban: [x] })).toBeGreaterThan(low);
  }, 60_000);

  it('吆喝挑对货架有好处，但不至于定输赢：别的都不变，只多几个点', () => {
    base ??= mean({});
    const more = mean({ shout: 'aim' }) - base;
    expect(more).toBeGreaterThan(-0.1);
    expect(more).toBeLessThan(0.2);
  }, 60_000);

  it('中段真有考验：不少人前三分之二就掉过口碑，但输还是多半输在后三分之一', () => {
    const all = [4, 7, 9, 14, 17].map((l) => tally(l, 'casual', 24));
    const avg = (f: (t: Tally) => number) => all.reduce((n, t) => n + f(t), 0) / all.length;
    expect(avg((t) => t.hurt)).toBeGreaterThan(0.1);
    expect(avg((t) => t.hurt)).toBeLessThan(0.65);
    expect(avg((t) => t.late)).toBeGreaterThan(0.8);
  }, 60_000);

  it('无尽模式总有撑不住的一天', () => {
    const b = playBot({ def: endlessDef(7, false), seed: 7, deck: ['snack', 'bulk', 'chill', 'ice'] }, 'skilled', 2, 4000);
    expect(b.phase).toBe('lost');
    expect(b.wave).toBeGreaterThan(8);
  }, 60_000);
});
