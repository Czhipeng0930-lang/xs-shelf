import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Battle, type Setup } from './battle';
import { playBot } from './bots';
import { KIND_IDS, type GuestKind, type KindId, type Tier } from './kinds';
import { endlessDef, levelDef, LEVELS } from './levels';
import { BOON_IDS, PERK_IDS } from './perks';
import { claimQuest, questsNow, questsReady } from './quests';
import { createRng, dailySeed } from './rng';

/**
 * 乱点一万下：合法的、不合法的，什么阶段都来，看规则会不会坏。
 * 最后一组是第 7 版找出来、已经修好的毛病，别再回来。
 */

const box = new Map<string, string>();
vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
/** 假的页面：只收着“切走”“关掉”“别的标签页改了存档”这几种动静 */
const docs: Record<string, ((e?: unknown) => void)[]> = {};
const listen = { addEventListener: (k: string, f: () => void) => void (docs[k] ??= []).push(f) };
vi.stubGlobal('document', { visibilityState: 'visible', ...listen });
vi.stubGlobal('window', listen);
const KEY = 'xs-shelf-merge-v1';
const { useStore, nextStreak, deckNow, savedRun } = await import('./store');
const { getSave, patchSave, reloadSave, reached, totalStars, decorNow } = await import('./save');

const S = () => useStore.getState();
const wipe = (raw?: string) => {
  box.clear();
  if (raw !== undefined) box.set(KEY, raw);
  reloadSave();
  useStore.setState({ screen: 'menu', battle: null, result: null, mode: 'level', level: 1, paused: false });
};
beforeEach(() => wipe());
afterEach(() => vi.useRealTimers());

const whole = (n: number) => Number.isInteger(n) && n >= 0;
const put = (b: Battle, bay: number, kind: KindId, tier: Tier, sig = false) => {
  b.bays[bay] = { id: 9000 + bay, kind, tier, paid: 20, cool: 0, stun: 0, hot: 0, sold: 0, hits: 0, sig };
};
const guest = (kind: GuestKind, want = 1e9, id = 1) => ({ id, kind, want, full: want, dist: 4, x: 2, y: 2, face: 0, armor: 0, speed: 0, slow: 0, slowT: 0, taste: 0, coins: 10, trick: 99, bump: 0, stop: 0, extra: false });

/** 随时都该成立的事；说不通就返回一句话 */
function sick(b: Battle): string | null {
  if (!whole(b.coins)) return `钱 ${b.coins}`;
  if (!whole(b.hearts) || b.hearts > b.heartsMax) return `口碑 ${b.hearts}/${b.heartsMax}`;
  if (b.offers.length !== 3 || b.offers.some((o) => !b.deck.includes(o.kind) || !(o.tier >= 1 && o.tier <= 4) || !whole(b.priceOf(o)) || (o.free ? b.priceOf(o) !== 0 : b.priceOf(o) < 1))) return '卡片';
  const ids = new Set<number>();
  const sigs = new Set<string>();
  for (let i = 0; i < b.bays.length; i++) {
    const s = b.bays[i];
    if (s === undefined) return `货位 ${i} 没了`;
    if (!s) continue;
    if (!b.rented[i]) return `没租的货位 ${i} 有货架`;
    if (!whole(s.tier) || s.tier < 1 || s.tier > 5) return `等级 ${s.tier}`;
    if (!whole(s.paid) || ![s.cool, s.stun, s.hot, s.sold].every(Number.isFinite) || s.stun < 0 || s.hot < 0 || s.sold < 0) return `货架的数 ${JSON.stringify(s)}`;
    if (ids.has(s.id)) return '编号重了';
    ids.add(s.id);
    if (s.sig && (s.tier < 3 || sigs.has(s.kind))) return `招牌 ${s.kind}`;
    if (s.sig) sigs.add(s.kind);
    if (!(b.dps(i) > 0) || !Number.isFinite(b.dps(i))) return `每秒 ${b.dps(i)}`;
  }
  if (b.bays.length !== b.def.map.bays.length) return '货位数变了';
  if (!Number.isFinite(b.fever) || b.fever < 0 || !Number.isFinite(b.feverT) || !(b.shoutT >= 0) || !whole(b.callBonus)) return '大促、嗓子';
  for (const g of b.guests) if (![g.want, g.x, g.y, g.dist, g.slow, g.stop].every(Number.isFinite) || g.want > g.full) return '顾客的数';
  if (b.parcel && !(b.parcel.t > 0 && b.parcel.x > 0 && b.parcel.y > 0)) return '快递';
  if (b.parcels.opened > b.parcels.sent) return '快递拆多了';
  for (const p of b.tips) if (!whole(p.coins) || p.coins < 1) return '小费';
  if (b.phase === 'perk' && (!b.choice.length || new Set(b.choice).size !== b.choice.length)) return '没得挑，卡死';
  if (b.phase === 'gift' && !b.bays.some((s) => s && s.tier < b.maxTier)) return '没得送，卡死';
  if (b.phase === 'down' && b.pleaded) return '求了两次';
  if (b.guests.length > 400 || b.shots.length > 4000 || b.tips.length > 400) return '东西越堆越多';
  return null;
}

/** 随手来一下，三分之一是瞎填的参数 */
function poke(b: Battle, r: ReturnType<typeof createRng>, drag = true) {
  const wild = () => (r.next() < 0.3 ? r.pick([-1, 99, 1.5, NaN, Infinity]) : r.int(b.bays.length));
  if (r.next() < 0.05) b.unpack();
  const n = r.int(drag ? 15 : 13);
  if (n < 3) b.buy(r.next() < 0.1 ? r.pick([-1, 7, NaN]) : r.int(3), r.next() < 0.5 ? undefined : wild());
  else if (n === 3) b.sell(wild());
  else if (n === 4) b.rent(r.int(b.bays.length)); // 不存在的货位见十号
  else if (n === 5) b.shout(wild());
  else if (n === 6) b.evolve(wild());
  else if (n === 7) b.gift(wild());
  else if (n === 8) b.sweep(r.next() * 8, r.next() * 8, r.next() * 3);
  else if (n === 9) b.reroll();
  else if (n === 10) b.sale();
  else if (n === 11) b.call();
  else if (n === 12) {
    if (r.next() < 0.4) b.gamble();
    else b.pick(r.next() < 0.2 ? 9 : r.int(3));
    if (r.next() < 0.1) b.plead();
  } else b.drag(wild(), wild());
}
const shot = (b: Battle) => JSON.stringify([b.t, b.phase, b.wave, b.coins, b.hearts, b.bays, b.rented, b.guests, b.offers, b.perks, b.choice, b.risk, b.tips, b.order, b.parcel, b.parcels, b.loud, b.stats, b.fever, b.served]);
const setupOf = (seed: number): Setup => {
  const r = createRng(seed ^ 0xabc);
  const long = seed % 4 === 0;
  return { def: long ? endlessDef(seed, seed % 8 === 0) : levelDef(1 + (seed % LEVELS.length)), seed, luck: seed * 31, deck: r.shuffle([...KIND_IDS]).slice(0, 3 + (seed % 2)), boon: seed % 3 === 0 ? r.pick(BOON_IDS) : undefined, extra: (seed % 4) * 20, ranks: { snack: seed % 11 } };
};
/** 乱玩一局；rich 是隔一阵塞点钱、塞点本事，让后半程的东西也碰得到 */
function chaos(seed: number, rich: boolean, seconds = 90) {
  const b = new Battle(setupOf(seed));
  const r = createRng(seed * 977);
  let last = { ...b.stats, served: 0, merges: 0, bestTier: 1, bestStreak: 0, wave: 0 };
  const bad: string[] = [];
  if (rich) {
    b.heartsMax = 60;
    b.hearts = 60;
    b.perks.push(...b.deck);
  }
  for (let i = 0; i < seconds * 20 && !b.over && !bad.length; i++) {
    if (rich && i % 200 === 0) b.coins += 200;
    poke(b, r);
    if (r.next() < 0.7) b.update(1 / 20);
    const why = sick(b);
    if (why) bad.push(`${seed}@${i} ${b.phase}: ${why}`);
    const now = { ...b.stats, served: b.served, merges: b.merges, bestTier: b.bestTier, bestStreak: b.bestStreak, wave: b.wave };
    for (const k of Object.keys(now) as (keyof typeof now)[]) if (now[k] < last[k]) bad.push(`${seed}: ${k} 变少`);
    last = now;
    b.events.length = 0;
  }
  return { b, bad };
}
/** 不动手了，只把挡路的点掉，看这一局会不会自己走到头 */
function letGo(b: Battle, limit = 900) {
  const from = b.t;
  let guard = 0;
  while (!b.over && b.t - from < limit && guard++ < 1e5) {
    if (b.phase === 'perk') b.pick(0);
    else if (b.phase === 'gift') b.gift(b.bays.findIndex((s) => s && s.tier < b.maxTier));
    else if (b.phase === 'down') b.giveUp();
    else {
      if (b.wave === 0) b.call();
      b.update(1 / 20);
    }
    b.events.length = 0;
  }
  return b.over;
}

describe('乱点一局', () => {
  it('钱、口碑、货架、等级、招牌、统计，怎么乱点都不坏', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 60; seed++) bad.push(...chaos(seed, seed % 2 === 0).bad);
    expect(bad).toEqual([]);
  });

  it('乱点完撒手不管，每一局都会结束', () => {
    const stuck: number[] = [];
    for (let seed = 1; seed <= 24; seed++) {
      const { b } = chaos(seed, false, 30);
      if (!letGo(b)) stuck.push(seed);
    }
    expect(stuck).toEqual([]);
  });

  it('同样的种子、同样的时刻点同样的地方，结果一字不差', () => {
    for (const seed of [3, 4, 8, 15, 22]) expect(shot(chaos(seed, true, 60).b)).toBe(shot(chaos(seed, true, 60).b));
  });

  it('停下来等玩家的时候、关门以后，别的操作都不算数', () => {
    for (const phase of ['perk', 'gift', 'down', 'won', 'lost'] as const) {
      const b = new Battle({ def: levelDef(6), seed: 5, deck: ['snack', 'drink', 'promo'] });
      put(b, 0, 'snack', 3);
      put(b, 1, 'snack', 3);
      b.perks.push('snack');
      b.coins = 999;
      b.fever = 99;
      b.wave = 2;
      b.tips.push({ id: 1, x: 2, y: 2, coins: 3, t: 0 });
      b.parcel = { x: 0.5, y: 1.5, t: 5 };
      b.phase = phase;
      b.choice = ['jump', 'set', 'word'];
      const before = shot(b);
      for (let i = 0; i < 3; i++) b.buy(i);
      for (let i = 0; i < b.bays.length; i++) {
        b.sell(i);
        b.rent(i);
        b.shout(i);
        b.evolve(i);
      }
      b.reroll();
      b.sale();
      b.call();
      b.sweep(2, 2, 9);
      b.unpack();
      b.update(1);
      if (phase !== 'perk') { b.pick(0); b.gamble(); }
      if (phase !== 'gift') b.gift(0);
      if (phase !== 'down') { b.plead(); b.giveUp(); }
      expect(shot(b), phase).toBe(before);
    }
  });

  it('买了再拆、租了、搬来搬去，都赚不到钱', () => {
    for (const boon of [undefined, 'price', 'shelf'] as const) for (const perks of [[], ['thrift'], ['refund', 'thrift', 'lucky']] as const) {
      const b = new Battle({ def: levelDef(8), seed: 9, deck: ['snack', 'drink', 'promo', 'bulk'], boon });
      b.perks.push(...perks);
      b.coins = 5000;
      const r = createRng(4);
      let worth = b.coins + b.bays.reduce((n, _, i) => n + b.refundOf(i), 0);
      for (let i = 0; i < 1500; i++) {
        const n = r.int(5);
        if (n < 2) b.buy(r.int(3), r.next() < 0.5 ? undefined : r.int(b.bays.length));
        else if (n === 2) b.sell(r.int(b.bays.length));
        else if (n === 3) b.drag(r.int(b.bays.length), r.int(b.bays.length));
        else if (r.next() < 0.2) b.rent(r.int(b.bays.length));
        else b.reroll();
        const now = b.coins + b.bays.reduce((m, _, j) => m + b.refundOf(j), 0);
        // 四舍五入最多差一块
        expect(now).toBeLessThanOrEqual(worth + 1);
        worth = now;
      }
    }
  });

  it('无尽打到六十波、一百五十波，数都还是数，拖不垮也卡不住', () => {
    for (const from of [58, 150]) {
      const b = new Battle({ def: endlessDef(7, false), seed: 7, deck: ['snack', 'chill', 'ice', 'promo'] });
      b.rented.fill(true);
      b.hearts = b.heartsMax = 1e6;
      b.bays.forEach((_, i) => put(b, i, b.deck[i % 4], 5));
      b.wave = from;
      b.perks = PERK_IDS.slice(0, 12);
      b.call();
      for (let i = 0; i < 20 * 120; i++) {
        b.update(1 / 20);
        if (b.phase === 'perk') b.pick(0);
        if (b.phase === 'gift') b.gift(0);
        if (i % 40 === 0) expect(sick(b)).toBeNull();
        b.events.length = 0;
      }
      expect(b.wave).toBeGreaterThan(from);
      b.hearts = 1;
      expect(letGo(b, 400)).toBe(true);
    }
  });

  it('机器人打完整局也处处说得通', () => {
    const bad: string[] = [];
    for (const [lv, skill] of [[5, 'casual'], [12, 'skilled'], [20, 'skilled']] as const) {
      const b = playBot({ def: levelDef(lv), seed: lv * 1000, deck: ['snack', 'chill', 'bulk', 'promo'] }, skill, 3, 900, true, { risk: 'always', watch: (x) => { const w = sick(x); if (w) bad.push(w); } });
      expect(b.over).toBe(true);
    }
    expect(bad).toEqual([]);
  });
});

describe('乱改存档', () => {
  const V6 = { v: 1, music: false, seen: ['shout', 'sale'], stars: { 1: 3, 2: 2, 3: 1 }, tickets: 77, ranks: { snack: 2 }, deck: ['snack', 'drink', 'promo', 'chill'], endless: 12, daily: { seed: 20261224, wave: 9 }, runs: 14, fails: { 4: 2 } };

  it('第 6 版的存档原样接得上，新东西从零开始', () => {
    wipe(JSON.stringify(V6));
    const s = getSave();
    expect(s).toMatchObject({ music: false, tickets: 77, endless: 12, runs: 14, stars: V6.stars, ranks: V6.ranks, deck: V6.deck, fails: V6.fails, counts: {}, quests: [], dex: {} });
    expect(s.daily).toEqual({ seed: 20261224, wave: 9, streak: 0 });
    expect(reached()).toBe(4);
    expect(questsNow()).toHaveLength(3);
    S().start('daily');
    Object.assign(S().battle!, { served: 9, wave: 4, phase: 'lost' });
    S().finish();
    expect(S().result!.streak).toEqual({ days: 1, tickets: 15 });
  });

  it('什么乱七八糟的值都不影响开局', () => {
    const r = createRng(11);
    const junk = () => r.pick<unknown>([null, undefined, NaN, -5, 0, 1.7, 1e300, '9', 'snack', '', true, [], {}, [null], ['snack', 'snack', 'x', 3], { seed: -1, wave: 'a', streak: 1e99 }, { 1: 99, 2: -3, 999: 3 }, { snack: 1e9, drink: -1, zzz: 4 }, { snack: null, drink: 5, ice: { tier: 99, sig: 1 } }, [{ stat: 'served', need: 1e300 }, { stat: 'x', need: 1 }, { need: 2 }, null, 4], [{ stat: 'tips', need: 3 }, { stat: 'tips', need: 3 }, { stat: 'tips', need: 3 }]]);
    const keys = Object.keys(getSave()).filter((k) => k !== 'v');
    for (let i = 0; i < 400; i++) {
      const d: Record<string, unknown> = { ...V6 };
      for (const k of keys) if (r.next() < 0.5) d[k] = junk();
      wipe(JSON.stringify(d));
      const s = getSave();
      expect([s.tickets, s.endless, s.runs, s.daily.seed, s.daily.wave, s.daily.streak, ...Object.values(s.counts), ...Object.values(s.fails), ...Object.values(s.stars), ...Object.values(s.ranks)].every(whole)).toBe(true);
      expect(totalStars()).toBeLessThanOrEqual(60);
      expect(decorNow()).toBeLessThanOrEqual(4);
      expect(new Set(deckNow(20)).size).toBeGreaterThanOrEqual(3);
      expect(questsNow()).toHaveLength(3);
      expect(questsReady()).toBeLessThanOrEqual(3);
      for (let k = 0; k < 3; k++) claimQuest(k);
      S().start(r.pick(['level', 'daily', 'endless'] as const), 1 + r.int(20));
      expect(sick(S().battle!)).toBeNull();
      S().battle!.served = 1;
      S().toMenu();
      expect(whole(getSave().tickets)).toBe(true);
    }
    for (const raw of ['', '{', 'null', '[]', '5', '"x"', '{"v":2}', '{"v":1}']) {
      wipe(raw);
      S().start('level', 1);
      expect(sick(S().battle!)).toBeNull();
    }
  });
});

describe('乱按按钮', () => {
  it('首页、开局、重来、回首页怎么按，存档都不坏，券不会变少，不会没有局面还在营业', () => {
    const r = createRng(21);
    let tickets = 0;
    for (let i = 0; i < 1500; i++) {
      const n = r.int(9);
      if (n === 0) S().start('level', 1 + r.int(20), false, r.next() < 0.3 ? r.pick(BOON_IDS) : undefined);
      else if (n === 1) S().start(r.pick(['daily', 'endless'] as const));
      else if (n === 2) S().retry(r.next() < 0.5 ? r.pick(BOON_IDS) : undefined);
      else if (n === 3) S().toMenu();
      else if (n === 4 && S().screen === 'battle') S().finish();
      else if (n === 5) S().claim(r.int(4));
      else if (n === 6) S().setPaused(r.next() < 0.5);
      else if (n === 7 && S().battle && S().screen === 'battle') {
        const b = S().battle!;
        b.wave = 1 + r.int(Math.min(20, b.def.waves));
        b.phase = r.pick(['wave', 'ready', 'won', 'lost', 'down', 'perk'] as const);
        b.served = r.int(30);
      } else S().setLevel(1 + r.int(20));
      const s = getSave();
      expect(s.tickets).toBeGreaterThanOrEqual(tickets);
      tickets = s.tickets;
      expect(whole(tickets)).toBe(true);
      expect(S().screen === 'menu' || !!S().battle).toBe(true);
      expect(S().screen !== 'result' || !!S().result).toBe(true);
      expect(Object.values(s.stars).every((x) => x >= 0 && x <= 3)).toBe(true);
    }
  });

  it('首页没有局面时结算不出事；赢了以后带着帮手重来也不出事', () => {
    S().finish();
    expect(S().screen).toBe('menu');
    S().start('level', 1);
    S().battle!.wave = 5;
    S().battle!.phase = 'won';
    S().finish();
    S().retry('shelf');
    expect(S().battle!.bays.filter(Boolean)).toHaveLength(1);
    expect(getSave().stars[1]).toBe(3);
  });

  it('跨零点打完的每日算在开局那一天，第二天接着加，同一天只送一次', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 23, 58));
    S().start('daily');
    Object.assign(S().battle!, { served: 9, wave: 4, phase: 'lost' });
    vi.setSystemTime(new Date(2027, 0, 1, 0, 3));
    S().finish();
    expect(getSave().daily).toMatchObject({ seed: 20261231, streak: 1 });
    S().retry();
    expect(S().battle!.seed).toBe(20270101);
    Object.assign(S().battle!, { served: 9, wave: 4, phase: 'lost' });
    S().finish();
    expect(S().result!.streak).toEqual({ days: 2, tickets: 20 });
    S().retry();
    Object.assign(S().battle!, { served: 9, wave: 4, phase: 'lost' });
    S().finish();
    expect(S().result!.streak).toBeNull();
  });

  it('连着几天：每种间隔都不超过昨天加一，也不小于一', () => {
    const r = createRng(3);
    const day = (n: number) => dailySeed(new Date(2026, 0, 1 + n));
    for (let i = 0; i < 2000; i++) {
      const [a, gap, n] = [r.int(3000), r.int(40), r.int(60)];
      const x = nextStreak(day(a), day(a + gap), n);
      expect(x).toBeGreaterThanOrEqual(1);
      expect(x).toBeLessThanOrEqual(n + 1);
      if (gap > 1 && n > 2) expect(x).toBeLessThan(n);
    }
  });

  it('目标领了就换，不会原地连着领', () => {
    const r = createRng(8);
    for (let i = 0; i < 300; i++) {
      patchSave({ counts: Object.fromEntries((['served', 'merges', 'tips', 'golds', 'sigs', 'bosses', 'orders', 'waves'] as const).map((k) => [k, r.int(5000)])) });
      const slot = r.int(3);
      claimQuest(slot);
      expect(claimQuest(slot)).toBe(0);
      expect(new Set(questsNow().map((q) => q.stat)).size).toBe(3);
    }
  });
});

describe('打到一半存下来', () => {
  /** 一步一个动作，凭 r 决定；存之前和存之后走一样的路 */
  const step = (b: Battle, r: ReturnType<typeof createRng>) => {
    poke(b, r);
    if (b.phase === 'down' && r.next() < 0.5) b.plead();
    b.update(1 / 20);
    b.events.length = 0;
  };

  it('什么时候存、什么时候接，后面照样打，结果一字不差', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const set = setupOf(seed);
      const a = new Battle(set);
      const r = createRng(seed * 313);
      a.perks.push(...a.deck.slice(0, 2));
      const cut = 200 + r.int(1200);
      for (let i = 0; i < cut && !a.over; i++) {
        if (i % 300 === 0) a.coins += 150;
        step(a, r);
      }
      if (a.over) continue;
      const b = Battle.load(set.def, JSON.parse(JSON.stringify(a.save())))!;
      expect(b, `${seed}`).toBeTruthy();
      const q = createRng(0);
      q.state = r.state;
      for (let i = 0; i < 700; i++) {
        step(a, r);
        step(b, q);
      }
      expect(JSON.stringify(b.save()), `${seed}`).toBe(JSON.stringify(a.save()));
    }
  });

  it('开门就存；页面没了再打开，从那一波接着打，是暂停的；打完就删', () => {
    S().start('level', 3);
    expect(savedRun()).toBeNull();
    S().battle!.buy(0);
    S().battle!.call();
    expect(savedRun()).toEqual({ mode: 'level', level: 3, wave: 1, name: levelDef(3).name, day: null, old: false, hard: false });
    const coins = S().battle!.coins;
    useStore.setState({ screen: 'menu', battle: null });
    expect(S().resume()).toBe(true);
    expect(S()).toMatchObject({ screen: 'battle', paused: true, level: 3, mode: 'level' });
    expect(S().battle!.coins).toBe(coins);
    Object.assign(S().battle!, { wave: 7, phase: 'won', served: 9 });
    S().finish();
    expect(savedRun()).toBeNull();
    expect(S().resume()).toBe(false);
  });

  it('不接着打：按中途退出结账，只结一次；直接开新的一局也一样', () => {
    for (const drop of [() => S().dropRun(), () => S().start('level', 1)]) {
      wipe();
      S().start('endless');
      Object.assign(S().battle!, { wave: 9, served: 40, phase: 'ready' });
      S().battle!.call();
      useStore.setState({ screen: 'menu', battle: null });
      drop();
      expect(savedRun()).toBeNull();
      expect(getSave()).toMatchObject({ endless: 9, tickets: 18 });
      S().dropRun();
      expect(getSave().tickets).toBe(18);
    }
  });

  it('存坏了的半局：不崩，当没有', () => {
    S().start('level', 6);
    S().battle!.call();
    const good = box.get('xs-shelf-run-v1')!;
    const r = createRng(5);
    const keys = Object.keys(JSON.parse(good).battle);
    for (let i = 0; i < 300; i++) {
      const d = JSON.parse(good);
      for (let k = 0; k < 2; k++) d.battle[r.pick(keys)] = r.pick<unknown>([null, 'x', -1, [], {}, [{ kind: 'zzz' }], 1e9]);
      box.set('xs-shelf-run-v1', r.next() < 0.1 ? good.slice(0, r.int(good.length)) : JSON.stringify(d));
      useStore.setState({ screen: 'menu', battle: null });
      savedRun();
      expect(typeof S().resume()).toBe('boolean');
      if (S().battle) expect(() => { for (let j = 0; j < 5; j++) S().battle!.update(0.05); }).not.toThrow();
      useStore.setState({ screen: 'menu', battle: null });
      S().dropRun();
      expect(savedRun()).toBeNull();
    }
  });
});

describe('修过的毛病，别再回来', () => {
  it('一号：点卡片直接合成，刚好做成“来张精品卡”的小单，奖的精品卡要留得住', () => {
    const b = new Battle({ def: levelDef(3), seed: 1, deck: ['snack', 'drink', 'promo'] });
    b.offers = [{ kind: 'snack', tier: 1 }, { kind: 'drink', tier: 1 }, { kind: 'promo', tier: 1 }];
    put(b, 0, 'snack', 1);
    b.wave = 1;
    b.phase = 'wave';
    b.order = { id: 1, kind: 'merge', need: 1, have: 0, reward: 'card', t: 9, life: 14, coins: 11 };
    expect(b.buy(0, 0)).toBe('ok');
    expect(b.stats.orders).toBe(1);
    expect(b.offers.some((o) => o.tier === 2 && o.free)).toBe(true);
  });

  it('二号：冰雪屋旁边摆会员柜台，不能把一圈人永远定在原地', () => {
    const b = new Battle({ def: endlessDef(7, false), seed: 7, deck: ['chill', 'daily', 'snack', 'promo'] });
    b.rented.fill(true);
    const mid = b.def.map.bays.findIndex((_, i) => b.near(i).length === 4);
    put(b, mid, 'chill', 5, true);
    b.near(mid).forEach((i, k) => put(b, i, 'daily', 5, k === 0));
    b.wave = 41;
    b.phase = 'wave';
    b.guests.push({ ...guest('normal', 1e12), speed: 1.35, dist: 0 });
    for (let i = 0; i < 20 * 300; i++) {
      b.update(1 / 20);
      b.events.length = 0;
    }
    // 减速减到底，五分钟也够走两个来回
    expect(b.guests.some((g) => g.id === 1)).toBe(false);
  });

  it('三号：输在最后一波，不该比打赢拿的券还多', () => {
    for (const l of LEVELS) {
      patchSave({ stars: { ...getSave().stars, [l.id]: 3 } });
      const go = (won: boolean) => {
        S().start('level', l.id);
        const b = S().battle!;
        b.wave = b.def.waves;
        b.served = 9;
        b.phase = won ? 'won' : 'lost';
        S().finish();
        return S().result!.tickets;
      };
      expect(go(true)).toBeGreaterThanOrEqual(go(false));
    }
  });

  it('四号：第一波都没撑过就退，不该拿券', () => {
    S().start('level', 1);
    S().battle!.wave = 1;
    S().battle!.phase = 'wave';
    S().battle!.served = 1;
    S().toMenu();
    expect(getSave().tickets).toBe(0);
  });

  it('五号：同一局结算两次，券只给一次', () => {
    S().start('level', 1);
    S().battle!.wave = 5;
    S().battle!.phase = 'won';
    S().finish();
    const { tickets } = getSave();
    S().finish();
    expect(getSave().tickets).toBe(tickets);
  });

  it('六号：大老板一下买满两截，两笔定金都要付', () => {
    const pay = (step: number) => {
      const b = new Battle({ def: levelDef(5), seed: 1, deck: ['snack', 'drink', 'promo'] });
      b.wave = 5;
      b.phase = 'wave';
      const g = { ...guest('boss', 100), coins: 100 };
      b.guests.push(g);
      const from = b.coins;
      for (let left = 100 - step; left > 0; left -= step) {
        g.want = left;
        b.update(0.001);
      }
      return b.coins - from;
    };
    expect(pay(45)).toBe(pay(9));
  });

  it('七号：本事都挑完了，欠着的次数要清掉，不然再也不能提前叫', () => {
    const b = new Battle({ def: endlessDef(7, false), seed: 7, deck: ['snack', 'drink', 'promo'] });
    b.perks = PERK_IDS.flatMap((p) => [p, p]);
    b.wave = 71;
    b.phase = 'wave';
    b.guests.push({ ...guest('boss', 1), want: 0, extra: true });
    b.update(0.01);
    expect(b.phase).toBe('ready');
    expect(b.owed).toBe(false);
  });

  it('八号：变过身再拆掉，图鉴也要记得', () => {
    S().start('level', 6);
    const b = S().battle!;
    put(b, 0, 'snack', 3);
    b.perks.push('snack');
    expect(b.evolve(0)).toBe(true);
    b.sell(0);
    b.wave = 3;
    b.served = 5;
    S().toMenu();
    expect(getSave().dex.snack?.sig).toBe(true);
  });

  it('九号：挑本事、口碑掉光时，规则层也不该让人搬货架', () => {
    for (const phase of ['perk', 'down'] as const) {
      const b = new Battle({ def: levelDef(6), seed: 5, deck: ['snack', 'drink', 'promo'] });
      put(b, 0, 'snack', 1);
      put(b, 1, 'snack', 1);
      b.phase = phase;
      expect(b.drag(0, 1)).toBe('no');
    }
  });

  it('十一号：小店精神、财大气粗现在值多少，由规则直接给，界面不用自己算', () => {
    const b = new Battle({ def: levelDef(6), seed: 5, deck: ['snack', 'drink', 'promo'] });
    put(b, 0, 'snack', 3);
    put(b, 1, 'drink', 4);
    b.coins = 200;
    expect(b.smallCount).toBe(1);
    expect(b.cashBonus).toBeCloseTo(0.35);
    b.coins = 9999;
    expect(b.cashBonus).toBeCloseTo(0.35);
    const before = b.powerOf(0);
    b.perks.push('cash');
    expect(b.powerOf(0)).toBeCloseTo(before * 1.35);
  });

  it('十号：不存在的货位不能白租（rent 传错编号会多出一个幽灵货位，再摆货架就崩）', () => {
    const b = new Battle({ def: levelDef(6), seed: 5, deck: ['snack', 'drink', 'promo'] });
    expect(b.rent(99)).toBe(false);
  });

  it('十二号：分出胜负就切走，当场结账：赢的不白打，输的赖不掉', () => {
    for (const phase of ['won', 'lost'] as const) {
      wipe();
      S().start('level', 1);
      const b = S().battle!;
      Object.assign(b, { wave: 4, served: 9, phase: 'ready' });
      b.call();
      expect(savedRun()).not.toBeNull();
      b.phase = phase;
      for (const f of docs.pagehide) f();
      expect(savedRun()).toBeNull();
      expect(getSave().tickets).toBeGreaterThan(0);
      expect(!!getSave().stars[1]).toBe(phase === 'won');
      expect(S().screen).toBe('result');
      // 切走好几次也只结一次
      const { tickets } = getSave();
      for (const f of docs.pagehide) f();
      expect(getSave().tickets).toBe(tickets);
    }
  });

  it('十三号：昨天的每日没打完，今天点每日：昨天的结账，开今天的；今天的打到一半再点，是接着打', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 20, 12));
    S().start('daily');
    Object.assign(S().battle!, { wave: 5, served: 9, phase: 'ready' });
    S().battle!.call();
    const home = () => useStore.setState({ screen: 'menu', battle: null });
    home();
    expect(savedRun()).toMatchObject({ mode: 'daily', wave: 6, day: 20261220, old: false });
    S().start('daily');
    expect(S().battle!).toMatchObject({ wave: 6, seed: 20261220 });
    expect(S().paused).toBe(true);
    home();
    vi.setSystemTime(new Date(2026, 11, 21, 9));
    expect(savedRun()).toMatchObject({ day: 20261220, old: true });
    S().start('daily');
    expect(S().battle!).toMatchObject({ wave: 0, seed: 20261221 });
    // 昨天的照样记：五波、连着第一天、券也给了，还说了一声
    expect(getSave().daily).toEqual({ seed: 20261220, wave: 5, streak: 1 });
    expect(getSave().tickets).toBeGreaterThan(0);
    expect(S().toast).toContain('昨天的每日');
    Object.assign(S().battle!, { wave: 4, served: 9, phase: 'lost' });
    S().finish();
    expect(S().result!.streak).toMatchObject({ days: 2 });
  });

  it('十四号：来回改手机日期，连打奖只给一次', () => {
    vi.useFakeTimers();
    let paid = 0;
    for (let i = 0; i < 12; i++) {
      vi.setSystemTime(new Date(2026, 11, i % 2 ? 24 : 25, 12));
      S().start('daily');
      Object.assign(S().battle!, { wave: 2, served: 9, phase: 'lost' });
      S().finish();
      if (S().result!.streak) paid++;
    }
    expect(paid).toBe(1);
    expect(getSave().daily).toMatchObject({ seed: 20261225, streak: 1 });
  });

  it('十五号：另一个标签页打完了一局，这一页再动存档不能把它盖掉', async () => {
    patchSave({ tickets: 10, runs: 5 });
    vi.resetModules();
    const other = await import('./store');
    const { getSave: theirs } = await import('./save');
    theirs();
    S().start('level', 1);
    Object.assign(S().battle!, { wave: 5, served: 30, phase: 'won' });
    S().finish();
    const { tickets } = getSave();
    other.useStore.getState().toggleMusic();
    expect(theirs()).toMatchObject({ tickets, stars: { 1: 3 } });
    expect(getSave()).toMatchObject({ tickets, stars: { 1: 3 }, music: theirs().music });
  });

  it('十六号：过一波就故意输，每分钟的券不能比好好打的多', () => {
    patchSave({ stars: Object.fromEntries(LEVELS.map((l) => [l.id, 3])) });
    for (const level of [1, 6, 12, 20]) {
      const ranks = level === 1 ? {} : { snack: 4, promo: 4, bulk: 4, chill: 4 };
      const rate = (lose: boolean) => {
        let time = 0;
        const from = getSave().tickets;
        for (let k = 1; k <= 3; k++) {
          S().start('level', level);
          const b = new Battle({ def: levelDef(level), seed: level * 1000, luck: k * 91, deck: ['snack', 'promo', 'bulk', 'chill'], ranks });
          useStore.setState({ battle: b });
          playBot({} as Setup, 'skilled', k, 900, !lose, { battle: b, watch: (x) => {
            if (lose && x.wave > 1) x.bays.forEach((_, i) => x.sell(i));
            if (lose && x.wave > 1) x.coins = 0;
          } });
          time += b.t;
          S().finish();
          patchSave({ fails: {} });
        }
        return (getSave().tickets - from) / time;
      };
      expect(rate(true), `${level}`).toBeLessThan(rate(false));
    }
  });

  it('十七号：到点自己开门的那一波，存的也是还没走时间的开头', () => {
    S().start('level', 3);
    const b = S().battle!;
    Object.assign(b, { wave: 1, phase: 'ready', rest: 0.01, served: 1 });
    b.coins = 0;
    b.update(1 / 60);
    expect(b.wave).toBe(2);
    useStore.setState({ screen: 'menu', battle: null });
    S().resume();
    expect(S().battle!).toMatchObject({ wave: 2, waveT: 0 });
  });

  it('十八号：新货架一解锁就有带着的那几种的平均等级，不用从零练', () => {
    patchSave({ stars: { 1: 3, 2: 3 }, ranks: { snack: 3, drink: 2, promo: 3, chill: 2 }, deck: ['snack', 'drink', 'promo', 'chill'] });
    S().start('level', 3);
    Object.assign(S().battle!, { wave: 7, served: 30, phase: 'won' });
    S().finish();
    expect(S().result!.unlock).toBe('bulk');
    expect(getSave().ranks.bulk).toBe(2);
  });
});
