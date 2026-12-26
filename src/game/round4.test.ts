import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Battle, RULES, type Guest } from './battle';
import { playBot } from './bots';
import { BOSSES, KIND_IDS, KINDS, type KindId, type Tier } from './kinds';
import { isTest, LEVELS, levelDef, shareOf, testWave, TWISTS, twistOf, waveOf } from './levels';
import { BOONS, PERK_IDS, PERKS, RISK_IDS, RISKS } from './perks';
import { canHard, getSave, helpFor, lendFor, patchSave, perkOpen, reached, reachOf, reloadSave, rescueFor, riskOpen, totalCrowns } from './save';
import { savedRun, useStore } from './store';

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
const boss = (o: Partial<Guest> = {}) => person({ kind: 'boss', want: 1e6, full: 1e6, trick: 0.01, coins: 100, ...o });
const run = (b: Battle, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.05) b.update(0.05);
};

describe('一关只添一样', () => {
  it('第 2 关没有小单、快递、大考、冒险牌；第 3 关起小单和大考；第 4 关起快递；第 5 关起冒险牌', () => {
    const seen = (level: number) => {
      const got = { order: false, parcel: false, rush: false, risk: false };
      for (let s = 1; s <= 6; s++) playBot({ def: levelDef(level), seed: level * 1000, deck }, 'casual', s, 1500, true, { watch: (b) => {
        got.order ||= !!b.order;
        got.parcel ||= !!b.parcel;
        got.risk ||= !!b.risk;
        got.rush ||= b.events.some((e) => e.kind === 'wave' && e.rush);
      } });
      return got;
    };
    expect(seen(2)).toEqual({ order: false, parcel: false, rush: false, risk: false });
    expect(seen(3)).toEqual({ order: true, parcel: false, rush: true, risk: false });
    expect(seen(4)).toEqual({ order: true, parcel: true, rush: true, risk: false });
    expect(RISK_IDS.some((r) => RISKS[r].from === 5)).toBe(true);
  }, 60_000);

  it('头五关最高合到黄金，第 6 关起能合璀璨', () => {
    for (const l of LEVELS) expect(l.maxTier).toBe(l.id <= 5 ? 4 : 5);
    const go = (level: number) => {
      const b = open(level);
      put(b, 0, 'snack', 4);
      put(b, 1, 'snack', 4);
      return { max: b.maxTier, twins: b.twins(0).length, got: b.drag(0, 1), tier: b.bays[1]!.tier };
    };
    expect(go(5)).toEqual({ max: 4, twins: 0, got: 'swap', tier: 4 });
    expect(go(6)).toEqual({ max: 5, twins: 1, got: 'merge', tier: 5 });
  });

  it('吆喝的小喇叭：第 2、3 关一直亮；往后平时不亮，二十秒没喊亮一次，喊了就灭，不再亮', () => {
    expect([1, 2, 3, 4, 9].map((l) => open(l).shoutTip)).toEqual([false, true, true, false, false]);
    const b = open(9);
    put(b, 0, 'snack');
    b.guests.push(person({ want: 1e9, full: 1e9, x: 30 }));
    run(b, RULES.tipAfter - 1);
    expect(b.shoutTip).toBe(false);
    run(b, 2);
    expect(b.shoutTip).toBe(true);
    b.shout(0);
    expect(b.shoutTip).toBe(false);
    run(b, RULES.shoutEvery + RULES.tipAfter + 5);
    expect(b.shoutTip).toBe(false);
  });
});

describe('快递', () => {
  const box = (tiers: Tier[]) => {
    const b = open(6);
    tiers.forEach((t, i) => put(b, i, deck[i], t));
    b.parcel = { x: 3, y: 3, t: 9 };
    return b;
  };
  it('点一下升最小的；拖给谁就升谁；升不了就不收，箱子还在', () => {
    const a = box([2, 1, 3]);
    expect(a.unpack()).toBe(true);
    expect(a.bays.slice(0, 3).map((s) => s!.tier)).toEqual([2, 2, 3]);
    const b = box([2, 1, 3]);
    expect([b.canUnpack(0), b.canUnpack(2), b.canUnpack(4)]).toEqual([true, false, false]);
    expect(b.unpack(2)).toBe(false);
    expect(b.unpack(4)).toBe(false);
    expect(b.unpack(99)).toBe(false);
    expect(b.parcel).not.toBeNull();
    expect(b.parcels.opened).toBe(0);
    expect(b.unpack(0)).toBe(true);
    expect(b.bays.slice(0, 3).map((s) => s!.tier)).toEqual([3, 1, 3]);
    expect(b.drain()).toContainEqual({ kind: 'unpack', x: 3, y: 3, bay: 0, shelf: 'snack', tier: 3 });
  });
  it('一局三箱上下，最多四箱', () => {
    const sent: number[] = [];
    for (const level of [5, 9, 13, 18]) for (let s = 1; s <= 8; s++) sent.push(playBot({ def: levelDef(level), seed: level * 1000, deck }, 'casual', s).parcels.sent);
    expect(Math.max(...sent)).toBeLessThanOrEqual(RULES.parcels + 1);
    const mean = sent.reduce((a, n) => a + n, 0) / sent.length;
    expect(mean).toBeGreaterThan(2);
    expect(mean).toBeLessThan(4);
  }, 60_000);
});

describe('四位老板', () => {
  it('名字、招数、应付的办法各不一样，都短', () => {
    const all = Object.values(BOSSES);
    for (const k of ['name', 'desc', 'trick'] as const) expect(new Set(all.map((x) => x[k])).size).toBe(4);
    for (const x of all) expect([x.desc.length <= 16, x.trick.length <= 16]).toEqual([true, true]);
    const b = open(10);
    b.wave = 8;
    b.phase = 'ready';
    b.call();
    run(b, 60);
    expect(b.drain().find((e) => e.kind === 'boss')).toEqual({ kind: 'boss', who: 'fresh' });
  });

  it('房东太太：给身边最能卖的那件贴封条，吆喝一声就撕掉', () => {
    const b = open(5);
    put(b, 0, 'snack', 1);
    put(b, 1, 'snack', 3);
    const [p, q] = [b.def.map.bays[0], b.def.map.bays[1]];
    b.guests.push(boss({ x: (p.x + q.x) / 2 + 1, y: p.y + 1.2, dist: 3 }));
    // 站着不动：坐标由走了多远算，这里直接找一处两件都够得着的
    for (let d = 0; d < b.length; d += 0.25) {
      const g = b.guests[0];
      Object.assign(g, { dist: d, trick: 0.01 });
      b.bays[0]!.stun = b.bays[1]!.stun = 0;
      b.events = [];
      b.update(0.05);
      const e = b.drain().find((x) => x.kind === 'trick');
      if (!e || Math.hypot(g.x - p.x - 1, g.y - p.y - 0.5) > 1.8 || Math.hypot(g.x - q.x - 1, g.y - q.y - 0.5) > 1.8) continue;
      expect(e).toMatchObject({ who: 'corner', bay: 1 });
      expect(b.bays[1]!.stun).toBeGreaterThan(RULES.seal - 0.2);
      expect(b.shout(1)).toBe(true);
      expect(b.bays[1]!.stun).toBe(0);
      return;
    }
    throw new Error('没找到两件都够得着的地方');
  });

  it('美食评委：吃得最多的那种会腻，只收一小份；换一种照常收', () => {
    const b = open(10);
    const at = b.def.map.bays[0];
    put(b, 0, 'snack', 2);
    put(b, 2, 'drink', 2);
    b.guests.push(boss({ x: at.x + 1, y: at.y + 1, ate: { snack: 50, drink: 3 } }));
    b.update(0.001);
    b.update(0.05);
    const g = b.guests[0];
    expect(g.bored).toBe('snack');
    expect(b.drain()).toContainEqual(expect.objectContaining({ kind: 'trick', who: 'fresh', shelf: 'snack' }));
    const eat = (bored: KindId | null) => {
      Object.assign(g, { bored, heard: 0, want: 1e6 });
      b.shoutT = 0;
      b.shout(0);
      return 1e6 - g.want;
    };
    expect(eat('snack') / eat('drink')).toBeCloseTo(RULES.bored);
  });

  it('包工头：每买满一截喊来两位工友，就在他身边；最后一口买够了不喊', () => {
    const b = open(15);
    const g = boss({ want: 100, full: 100, dist: 6, trick: 9 });
    b.guests.push(g);
    g.want = 75;
    b.update(0.001);
    expect(b.drain()).toContainEqual(expect.objectContaining({ kind: 'trick', who: 'bulk', n: RULES.mates }));
    expect(b.guests).toHaveLength(1 + RULES.mates);
    for (const m of b.guests.slice(1)) expect(Math.hypot(m.x - g.x, m.y - g.y)).toBeLessThan(RULES.lureReach);
    g.want = 0;
    b.update(0.001);
    expect(b.guests).toHaveLength(RULES.mates);
  });

  it('大股东：抽走三成现钱；招呼好了翻倍还，放走了就没了', () => {
    const b = open(20);
    const g = boss({ coins: 0 });
    b.guests.push(g, person({ id: 2, want: 1e9, full: 1e9 }));
    b.coins = 200;
    b.update(0.05);
    expect(b.coins).toBe(140);
    expect(g.held).toBe(60);
    expect(b.drain()).toContainEqual(expect.objectContaining({ kind: 'trick', who: 'flagship', coins: 60 }));
    g.want = 0;
    b.streak = 1;
    b.update(0.001);
    expect(b.coins).toBeGreaterThanOrEqual(140 + 60 * RULES.skimBack);
    expect(b.coins).toBeLessThan(140 + 60 * RULES.skimBack + 10);
  });

  it('半路存了再接：老板的招数、听过吆喝的人都还在', () => {
    for (const level of [5, 10, 15, 20]) {
      const b = open(level, true);
      put(b, 0, 'snack', 3);
      b.guests.push(boss({ dist: 3, bored: 'snack', held: 5, heard: 4 }));
      run(b, 3);
      const c = Battle.load(levelDef(level, true), b.save())!;
      expect(c).not.toBeNull();
      run(b, 5);
      run(c, 5);
      expect(JSON.stringify(c.save())).toBe(JSON.stringify(b.save()));
    }
  });
});

describe('吆喝', () => {
  it('同一批人短时间再喊只拿一小份，过一阵又新鲜', () => {
    const b = open(9);
    put(b, 0, 'snack', 1);
    const at = b.def.map.bays[0];
    const g = person({ want: 1e6, full: 1e6, x: at.x + 1, y: at.y + 1 });
    b.guests.push(g);
    const once = () => {
      const from = g.want;
      b.shoutT = 0;
      b.shout(0);
      return from - g.want;
    };
    const first = once();
    expect(once() / first).toBeCloseTo(RULES.shoutStale);
    expect(b.drain().filter((e) => e.kind === 'shout').map((e) => e.stale)).toEqual([0, 1]);
    g.heard = 0;
    expect(once()).toBeCloseTo(first);
  });
});

describe('难一档', () => {
  it('每关一条规矩，名字和说明都有，短；至少十种不同', () => {
    for (const l of LEVELS) {
      const t = twistOf(l.id);
      expect(t.desc.length, t.name).toBeLessThanOrEqual(16);
      expect(levelDef(l.id, true).twist).toBe(t.id);
      expect(levelDef(l.id).twist).toBeUndefined();
      expect(open(l.id, true).twist).toBe(t);
    }
    expect(open(3).twist).toBeNull();
    expect(new Set(LEVELS.map((l) => twistOf(l.id).id)).size).toBeGreaterThanOrEqual(10);
    // 租位、老板的规矩只放在真有租位、真有老板的关
    for (const l of LEVELS) {
      if (twistOf(l.id).id === 'norent') expect(l.map.bays.some((b) => b.rent > 0)).toBe(true);
      if (twistOf(l.id).id === 'twin') expect(l.cast).toContain('boss');
    }
  });

  const level = (id: string) => LEVELS.find((l) => twistOf(l.id).id === id)!.id;
  it('规矩真的管用', () => {
    const pair = (id: string) => [open(level(id)), open(level(id), true)] as const;
    const [a1, b1] = pair('slowsale');
    expect(b1.feverNeed).toBe(a1.feverNeed * 2);
    const [a2, b2] = pair('mute');
    expect(b2.shoutEvery).toBe(a2.shoutEvery * 2);
    const [, stay] = pair('stay');
    put(stay, 0, 'snack');
    put(stay, 1, 'drink');
    put(stay, 2, 'snack');
    expect([stay.drag(0, 1), stay.drag(0, 3), stay.drag(0, 2)]).toEqual(['no', 'no', 'merge']);
    const [, bare] = pair('norent');
    expect(bare.def.map.bays.every((x) => x.rent === 0)).toBe(true);
    expect(bare.bays.length).toBeLessThan(levelDef(level('norent')).map.bays.length);
    const [a3, b3] = pair('broke');
    expect(b3.callBonus).toBe(a3.callBonus * 2);
    const clear = (b: Battle) => {
      b.wave = 1;
      const from = b.coins;
      b.update(0.01);
      return b.coins - from;
    };
    expect([clear(a3) > 0, clear(b3)]).toEqual([true, 0]);
    const [, few] = pair('hearts');
    expect(few.heartsMax).toBe(2);
    const tests = levelDef(level('tests'), true);
    expect(Array.from({ length: tests.waves }, (_, i) => isTest(tests, i + 1)).filter(Boolean)).toHaveLength(2);
    expect(isTest(tests, testWave(tests))).toBe(true);
    const heads = (id: string, hard: boolean, w: number, kind?: string) => waveOf(levelDef(level(id), hard), 7, w).reduce((n, g) => n + (!kind || g.kind === kind ? g.n : 0), 0);
    expect(heads('crowd', true, 2)).toBeGreaterThan(heads('crowd', false, 2) * 1.2);
    expect(heads('whale', true, 2)).toBeLessThan(heads('whale', false, 2) * 0.7);
    expect(shareOf(levelDef(level('whale'), true), 'normal')).toBe(2);
    expect(heads('mess', true, 2, 'naughty')).toBeGreaterThanOrEqual(2);
    const twin = levelDef(level('twin'), true);
    expect(waveOf(twin, 7, twin.waves).filter((g) => g.kind === 'boss').length).toBeGreaterThan(waveOf(levelDef(level('twin')), 7, twin.waves).filter((g) => g.kind === 'boss').length);
    for (const t of Object.values(TWISTS)) expect(t.name.length).toBeLessThanOrEqual(6);
  });

  it('没有求情，口碑掉光就关门', () => {
    const b = open(5, true);
    b.hearts = 1;
    b.guests.push(person({ dist: 999 }));
    b.update(0.05);
    expect(b.phase).toBe('lost');
  });
});

const box = new Map<string, string>();
const S = () => useStore.getState();
describe('存档', () => {
  beforeEach(() => {
    box.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
    reloadSave();
    S().toMenu();
  });
  afterEach(() => vi.unstubAllGlobals());
  const stars = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 1]));
  const end = (phase: 'won' | 'lost') => {
    const b = S().battle!;
    Object.assign(b, { wave: phase === 'won' ? b.def.waves : 4, phase, served: 20 });
    S().finish();
    return S().result!;
  };

  it('过了普通的才能开难一档；头一回过得皇冠和券；重来还是难一档，下一关回普通', () => {
    expect(canHard(2)).toBe(false);
    S().start('level', 1, true);
    expect([S().hard, S().battle!.hard]).toEqual([false, false]);
    expect(end('won')).toMatchObject({ hard: false, crown: false });
    expect(canHard(1)).toBe(true);
    S().start('level', 1, true);
    expect([S().hard, S().battle!.twist?.id]).toEqual([true, twistOf(1).id]);
    const lost = end('lost');
    expect(lost).toMatchObject({ hard: true, crown: false, rescue: null, lend: null, help: 0 });
    expect(lost.boons).toHaveLength(3);
    expect(getSave().fails[1] ?? 0).toBe(0);
    S().retry('cash');
    expect([S().hard, S().battle!.boon]).toEqual([true, 'cash']);
    const from = getSave().tickets;
    expect(end('won')).toMatchObject({ hard: true, crown: true });
    expect(getSave().tickets).toBeGreaterThan(from + 30);
    expect([getSave().crowns, totalCrowns()]).toEqual([{ 1: true }, 1]);
    S().retry();
    expect(end('won').crown).toBe(false);
    S().start('level', 2);
    expect(S().hard).toBe(false);
    reloadSave();
    expect(totalCrowns()).toBe(1);
  });

  it('难一档打到一半也能接着打', () => {
    patchSave({ stars: stars(9) });
    S().start('level', 8, true);
    S().battle!.buy(0);
    S().battle!.call();
    expect(savedRun()).toMatchObject({ level: 8, hard: true });
    const twist = S().battle!.twist;
    useStore.setState({ screen: 'menu', battle: null, hard: false });
    expect(S().resume()).toBe(true);
    expect([S().hard, S().battle!.twist]).toEqual([true, twist]);
  });

  it('本事和冒险牌按关数开：开局至少 24 种；第 11 到 20 关每两关至少有一样新的', () => {
    const start = PERK_IDS.filter((p) => !PERKS[p].from);
    expect(start.length).toBeGreaterThanOrEqual(24);
    const news = [...PERK_IDS.map((p) => PERKS[p].from), ...RISK_IDS.map((r) => RISKS[r].from), ...KIND_IDS.map((k) => KINDS[k].from), 11, 16];
    for (let l = 11; l <= 19; l++) expect(news.some((n) => n === l || n === l + 1), `${l}`).toBe(true);
    const late = PERK_IDS.find((p) => PERKS[p].from === 12)!;
    patchSave({ stars: stars(10) });
    expect([reached(), perkOpen(late)]).toEqual([11, false]);
    S().start('level', 11);
    expect(S().battle!.reach).toBe(11);
    expect(end('won').unlockPerk).toBe(late);
    expect(perkOpen(late)).toBe(true);
    S().start('level', 12);
    expect(end('won')).toMatchObject({ unlockPerk: null, unlockRisk: 'boast' });
    expect(riskOpen('boast')).toBe(true);
    // 没开的不会发
    const b = new Battle({ def: levelDef(11), seed: 1, deck });
    for (let i = 0; i < 80; i++) {
      Object.assign(b, { wave: 2 + 2 * (i % 4), phase: 'wave', luck: i * 77 });
      b.update(0.01);
      for (const p of b.choice) expect(PERKS[p].from ?? 0).toBeLessThanOrEqual(11);
      if (b.risk) expect(RISKS[b.risk].from).toBeLessThanOrEqual(11);
      b.perks = [];
      b.choice = [];
    }
  });

  it('老存档：星星、券都在；打过第 10 关的，后来上锁的本事全开着，存过一次再读也还开着', () => {
    const old = (n: number) => {
      box.set('xs-shelf-merge-v1', JSON.stringify({ v: 1, stars: stars(n), tickets: 77, fails: {}, seen: [], ranks: { snack: 3 }, deck }));
      reloadSave();
    };
    old(10);
    expect(getSave()).toMatchObject({ tickets: 77, veteran: true, crowns: {} });
    expect([reachOf(), perkOpen('refund'), riskOpen('loan')]).toEqual([20, true, true]);
    patchSave({ tickets: 78 });
    reloadSave();
    expect(perkOpen('refund')).toBe(true);
    // 过关时不再拿“新解锁”去烦他
    S().start('level', 11);
    expect(end('won').unlockPerk).toBeNull();
    old(8);
    expect([getSave().veteran, perkOpen('refund'), reached()]).toEqual([false, false, 9]);
  });

  it('老的半局（没有新东西的）照样接得上', () => {
    S().start('level', 3);
    S().battle!.buy(0);
    S().battle!.call();
    const d = JSON.parse(box.get('xs-shelf-run-v1')!);
    delete d.hard;
    for (const k of ['reach', 'dashT', 'saleIdle', 'shoutIdle', 'tipped', 'tipOn', 'quietShout']) delete d.battle[k];
    box.set('xs-shelf-run-v1', JSON.stringify(d));
    expect(savedRun()).toMatchObject({ level: 3, hard: false });
    expect(S().resume()).toBe(true);
    S().battle!.update(0.05);
    expect(S().battle!.reach).toBe(3);
  });

  it('连输的帮忙一次比一次多：先给钱，再借旗舰，第三次送黄金', () => {
    const at = (n: number) => {
      patchSave({ fails: { 6: n } });
      return [helpFor(6), lendFor(6, deck), rescueFor(6, deck)];
    };
    expect([0, 1, 2, 3, 5].map(at)).toEqual([[0, null, null], [60, null, null], [90, 'snack', null], [120, null, 'snack'], [120, null, 'snack']]);
    patchSave({ stars: stars(5), fails: { 6: 2 } });
    S().start('level', 6);
    expect(S().battle!.bays.filter((s) => s?.tier === 3)).toHaveLength(1);
  });

  it('老师傅带路：先拿一项，头一回就不再挑', () => {
    const b = new Battle({ def: levelDef(6), seed: 1, deck, boon: 'perk' });
    expect(b.perks).toHaveLength(1);
    expect(b.coins).toBe(levelDef(6).coins);
    b.wave = 1;
    expect(b.perkNext).toBe(false);
    expect(BOONS.perk.desc).toContain('头一回不再挑');
  });
});
