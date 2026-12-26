import { describe, expect, it } from 'vitest';
import { Battle, RULES, type Guest } from './battle';
import { MAX_TIER, type KindId, type Tier } from './kinds';
import { newcomerOf } from './coach';
import { levelDef, LEVELS, TWISTS, waveOf } from './levels';

const deck: KindId[] = ['snack', 'drink', 'promo'];
const put = (b: Battle, bay: number, kind: KindId, tier: Tier = 1) => {
  b.bays[bay] = { id: 1000 + bay, kind, tier, paid: 40, cool: 0, stun: 0, hot: 0, sold: 0, hits: 0, sig: false };
};
/** 开着门、没有别人的一局 */
const open = (level: number, hard = false, more: object = {}) => {
  const b = new Battle({ def: levelDef(level, hard), seed: 1, deck, ...more });
  b.wave = 3;
  b.phase = 'wave';
  return b;
};
const person = (o: Partial<Guest> = {}): Guest => ({ id: 1, kind: 'normal', want: 100, full: 100, dist: 2, x: 2, y: 1, face: 0, armor: 0, speed: 0, slow: 0, slowT: 0, taste: 0, coins: 10, trick: 9, bump: 0, stop: 0, extra: false, ...o });
const run = (b: Battle, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.05) b.update(0.05);
};

/** 一间摆满到顶货架的店 */
const full = (level = 3, tier?: Tier) => {
  const b = open(level);
  b.rented.fill(true);
  b.bays.forEach((_, i) => put(b, i, deck[i % 3], tier ?? b.maxTier));
  b.coins = 500;
  b.offers = [{ kind: 'snack', tier: 1 }, { kind: 'drink', tier: 2 }, { kind: 'promo', tier: 1 }];
  // 店里得有人，补货才收钱
  b.guests = [person({ x: -50, want: 1e6 })];
  return b;
};

describe('给到顶的货架补货', () => {
  it('拖到同类的顶级货架上：扣钱、猛卖几秒，等级不变，进货不涨价', () => {
    const b = full();
    const next = b.priceOf({ kind: 'drink', tier: 1 });
    const price = b.priceOf(b.offers[0]);
    const pace = b.paceOf(0);
    expect(b.buy(0, 0)).toBe('ok');
    expect(b.coins).toBe(500 - price);
    expect(b.bays[0]!.tier).toBe(b.maxTier);
    expect(b.bays[0]!.stock).toBe(RULES.stock[0]);
    expect(b.paceOf(0)).toBeCloseTo(pace / RULES.stockRate);
    expect(b.priceOf({ kind: 'drink', tier: 1 })).toBe(next);
    run(b, RULES.stock[0] + 0.2);
    expect(b.bays[0]!.stock).toBe(0);
    expect(b.paceOf(0)).toBeCloseTo(pace);
  });

  it('猛卖着的不能再补；不是同类、还没到顶的也不行', () => {
    const b = full();
    b.buy(0, 0);
    b.offers[0] = { kind: 'snack', tier: 1 };
    const coins = b.coins;
    expect(b.canStock(0, 'snack')).toBe(false);
    expect(b.buy(0, 0)).toBe('no');
    expect(b.buy(0, 1)).toBe('no');
    put(b, 0, 'snack', 3);
    expect(b.buy(0, 0)).toBe('no');
    expect(b.coins).toBe(coins);
  });

  it('店里没有客人的时候不收：钱不会白花在空店里', () => {
    const b = full();
    b.guests = [];
    expect(b.canStock(0, 'snack')).toBe(false);
    expect(b.buy(0, 0)).toBe('no');
    expect(b.buy(0)).toBe('full');
    expect(b.coins).toBe(500);
  });

  it('点一下卡片：先铺空位，再合成，都不行才补货，补给身边人最多的那件', () => {
    const b = full();
    b.bays[1] = null;
    const at = () => b.bays[1];
    expect(b.buy(0)).toBe('ok');
    expect(at()?.tier).toBe(1);
    b.offers[0] = { kind: 'snack', tier: 1 };
    expect(b.buy(0)).toBe('ok');
    expect(at()?.tier).toBe(2);
    expect(b.bays.some((s) => (s?.stock ?? 0) > 0)).toBe(false);
    put(b, 1, 'drink', b.maxTier);
    b.offers[0] = { kind: 'snack', tier: 1 };
    // 站到只有第 3 格够得着的地方
    const { x, y } = b.def.map.bays[3];
    for (let d = 0; d < 6 && !(b.earsOf(3) === 1 && b.earsOf(0) === 0); d += 0.2) b.guests = [person({ x: x + 1 + Math.sign(x + 1 - b.def.map.bays[0].x - 1) * d, y: y + 0.5 + Math.sign(y - b.def.map.bays[0].y) * d, want: 1e6 })];
    expect([b.earsOf(0), b.earsOf(3)]).toEqual([0, 1]);
    expect(b.stockSpot('snack')).toBe(3);
    expect(b.buy(0)).toBe('ok');
    expect(b.bays[3]!.stock).toBeGreaterThan(0);
  });

  it('全店到顶以后，总有一张卡能补货；存了再接，猛卖的秒数还在', () => {
    const b = full(8, MAX_TIER);
    b.buy(0, 0);
    expect(b.offers.some((o) => b.bays.some((s) => s?.kind === o.kind))).toBe(true);
    const back = Battle.load(b.def, JSON.parse(JSON.stringify(b.save())))!;
    expect(back.bays[0]!.stock).toBe(b.bays[0]!.stock);
    const old = b.save() as { bays: { stock?: number }[] };
    old.bays.forEach((s) => delete s.stock);
    expect(Battle.load(b.def, JSON.parse(JSON.stringify(old)))).not.toBeNull();
  });
});

describe('压轴那一波', () => {
  it('不会清一色全是挑剔客；第 8 关照旧有推车客压轴', () => {
    for (const l of LEVELS) for (const seed of [l.id * 1000, 7, 99]) expect(waveOf(l, seed, l.waves).filter((g) => g.kind === 'picky').length).toBeLessThanOrEqual(2);
    expect(waveOf(levelDef(8), 8000, 9).some((g) => g.kind === 'cart')).toBe(true);
  });
});

describe('说的和做的一样', () => {
  it('放出话去请来的老板，进场时照样有介绍', () => {
    const b = open(13);
    b.phase = 'ready';
    (b as unknown as { boast: boolean }).boast = true;
    b.call();
    expect(b.bossComing).toBe(true);
    expect(newcomerOf(b, 13, 'level')).toBe('boss');
  });

  it('上一波的老板还在店里就叫了下一波：不再说一遍老板要来', () => {
    const b = open(13);
    b.phase = 'ready';
    b.guests = [person({ kind: 'boss', want: 1e6 })];
    b.call();
    expect(b.bossComing).toBe(false);
    expect(newcomerOf(b, 13, 'level')).not.toBe('boss');
  });

  it('放出话去以后，下一波的预告里有那位老板，来的也只多一位', () => {
    const b = open(13);
    b.phase = 'perk';
    b.risk = 'boast';
    b.choice = ['crit'];
    const before = b.preview().filter((g) => g.kind === 'boss').length;
    expect(b.gamble()).toBe(true);
    expect(b.preview().filter((g) => g.kind === 'boss')).toHaveLength(before + 1);
    b.call();
    expect((b as unknown as { queue: { kind: string }[] }).queue.filter((q) => q.kind === 'boss')).toHaveLength(before + 1);
  });

  it('清波没赏钱的那一关，不发“钱生钱”', () => {
    const def = levelDef(11, true);
    expect(TWISTS.broke.id).toBe(def.twist);
    for (let seed = 1; seed <= 60; seed++) {
      const b = new Battle({ def, seed, luck: seed, deck, reach: 20 });
      b.wave = 4;
      (b as unknown as { deal(): void }).deal();
      expect(b.choice).not.toContain('interest');
    }
  });

  it('大股东翻倍还，但最多多还一笔封顶的', () => {
    const pay = (held: number) => {
      const b = open(20);
      b.guests = [person({ kind: 'boss', want: 0, coins: 0, held })];
      const { coins } = b;
      b.update(0.05);
      return b.coins - coins;
    };
    expect(pay(60) - pay(0)).toBe(120);
    expect(pay(700) - pay(0)).toBe(700 + RULES.skimMost);
  });
});
