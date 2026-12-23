import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canAfford, canOpen, checkoutCount, placeContext, removeFixture, newGame, openStore, pickPromo, place, replay, totalDays, upgradeFixture, MAX_EARN_RATE, SUBSIDY, type GameState } from './engine';
import { EVENTS, eventOf, eventRate } from './events';
import { anyLegalSpot, createBoard, inBounds, isBuffer } from './grid';
import { STORE_TIERS } from './progress';
import { createRng } from './rng';
import { goalsFor, Rush, RUSH } from './rush';
import { ALBUM_SIZE, albumSet, collect, decorOf } from './album';
import { getSave, reloadSave } from './persistence';
import { dailyStage, stageOpen, STAGES } from './stages';
import type { FixtureTypeId, Level, Rot } from './types';

/** 直接摆出一间店，不管钱和手牌 */
function shop(items: [FixtureTypeId, number, number, Rot, Level?][], day = 1): GameState {
  let s = { ...newGame('chapter', 42), day };
  for (const [typeId, x, y, rot, level = 1] of items) {
    const uid = s.nextUid;
    const next = place({ ...s, coins: 1e7, placedToday: 0, nextUid: uid + 1, hand: [{ uid, typeId, level: 1, variant: 0 }] }, typeId, 1, x, y, rot);
    if (!next) throw new Error(`放不下 ${typeId} ${x},${y}`);
    s = next;
    const id = s.placements[s.placements.length - 1].id;
    for (let l = 1; l < level; l++) s = upgradeFixture({ ...s, coins: 1e7 }, id)!;
  }
  return s;
}
const SMALL: [FixtureTypeId, number, number, Rot][] = [
  ['checkout', 5, 8, 2],
  ['double-gondola', 1, 2, 0],
  ['double-gondola', 3, 2, 0],
  ['single-wall', 2, 0, 0],
];

function play(s: GameState, act: (r: Rush) => void) {
  const r = new Rush(s);
  for (let i = 0; i < 4000 && r.phase !== 'done'; i++) {
    r.update(1 / 30);
    act(r);
  }
  return r;
}
const restockAll = (r: Rush) => {
  for (const s of r.shelves) if (r.needs(s) !== 'ok') r.restock(s.id);
};

describe('营业时段', () => {
  it('一定会收工，不会卡住', () => {
    expect(play(shop(SMALL), () => undefined).phase).toBe('done');
    expect(play(shop([['checkout', 5, 8, 2]]), () => undefined).phase).toBe('done');
  });

  it('勤补货能赚到预估以上，完全不管只赚一小部分', () => {
    const s = shop(SMALL);
    const idle = play(s, () => undefined);
    const busy = play(s, restockAll);
    expect(busy.lost).toBe(0);
    expect(busy.earned).toBeGreaterThanOrEqual(s.preview.total * 0.98);
    expect(idle.earned).toBeLessThan(s.preview.total * 0.6);
    expect(idle.lost).toBeGreaterThan(0);
  });

  it('货卖空才会流失顾客，流失会清掉连击', () => {
    let seen = 0;
    const r = play(shop(SMALL), (q) => {
      if (q.t < 14) restockAll(q);
      if (q.combo > 0 && q.lost === 0) seen = q.combo;
      if (q.lost > 0 && q.t > 14) expect(q.combo).toBe(0);
    });
    expect(seen).toBeGreaterThan(0);
    expect(r.lost).toBeGreaterThan(0);
  });

  it('货还多的时候补货不算连击，箱子用完就补不了', () => {
    const r = new Rush(shop(SMALL));
    const a = r.shelves[0];
    expect(r.restock(a.id)).toBe('full');
    a.stock = a.cap - 1;
    expect(r.restock(a.id)).toBe('ok');
    expect(r.combo).toBe(0);
    r.boxes = 0;
    a.stock = 0;
    expect(r.restock(a.id)).toBe('nobox');
  });

  it('只有黄金货架能攒出金光大促，放完收入翻倍', () => {
    const plain = play(shop(SMALL), (q) => {
      restockAll(q);
      expect(q.shelves.some((s) => s.charged)).toBe(false);
    });
    expect(plain.phase).toBe('done');
    let fired = 0;
    play(shop([['checkout', 5, 8, 2], ['double-gondola', 1, 2, 0, 4], ['double-gondola', 3, 2, 0, 4]]), (q) => {
      for (const s of q.shelves) if (s.charged && q.goldRush(s.id)) {
        fired++;
        expect(q.rate).toBeGreaterThanOrEqual(2);
      }
      restockAll(q);
    });
    expect(fired).toBeGreaterThan(0);
  });

  it('同样的店、同样的操作，结果完全一样', () => {
    const s = shop(SMALL);
    expect(play(s, restockAll).result).toBe(play(s, restockAll).result);
  });
});

describe('七天一关', () => {
  it('第七天打烊后结束，不能再开门', () => {
    let s = shop(SMALL);
    for (let i = 0; i < 20 && !s.finished; i++) {
      if (s.promoOffer) s = pickPromo(s, s.promoOffer[0])!;
      s = openStore(s)!;
    }
    expect(s.finished).toBe(true);
    expect(s.day).toBe(totalDays(s));
    expect(canOpen(s).ok).toBe(false);
  });

  it('亲手赚的钱记进存档，回放分文不差；改大也有上限', () => {
    let s = newGame('chapter', 9);
    s = place(s, 'checkout', 1, 5, 8, 2)!;
    expect(checkoutCount(s)).toBe(1);
    const c = s.hand[0];
    s = place(s, c.typeId, 1, 1, 3, 0)!;
    const expected = s.preview.total;
    s = openStore(s, expected + 37)!;
    expect(s.lastReport!.revenue).toBe(Math.max(SUBSIDY, expected + 37));
    const again = replay(s.mode, s.seed, s.actions, s.stage);
    expect(again.coins).toBe(s.coins);
    expect(again.totalRevenue).toBe(s.totalRevenue);
    s = pickPromo(s, s.promoOffer![0])!;
    const cheat = openStore(s, 1e9)!;
    expect(cheat.lastReport!.revenue).toBeLessThanOrEqual(Math.max(SUBSIDY, s.preview.total * MAX_EARN_RATE));
  });

  it('收银台正面被堵住就不能开业', () => {
    const s = shop([['checkout', 5, 8, 0], ['double-gondola', 1, 2, 0]]);
    // 正面朝墙
    expect(canOpen({ ...s, placements: s.placements.map((p) => (p.typeId === 'checkout' ? { ...p, rot: 0 as Rot } : p)) }).ok).toBe(false);
  });
});

describe('存档', () => {
  const mem = new Map<string, string>();
  beforeEach(() => {
    mem.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v) });
    vi.resetModules();
  });

  it('回菜单再继续，回到最新进度，不会倒退', async () => {
    const { useStore } = await import('./store');
    useStore.getState().startGame('chapter', 1, 5);
    useStore.getState().pickCard(0);
    expect(useStore.getState().confirmDraft()).toBe(true);
    const n = useStore.getState().game!.actions.length;
    useStore.getState().toMenu();
    expect(useStore.getState().resume('chapter-1')).toBe(true);
    expect(useStore.getState().game!.actions).toHaveLength(n);
  });

  it('在菜单开关声音、看完玩法，都不会清掉进度', async () => {
    const { useStore } = await import('./store');
    const save = await import('./persistence');
    useStore.getState().startGame('chapter', 1, 5);
    useStore.getState().pickCard(0);
    useStore.getState().confirmDraft();
    useStore.getState().toMenu();
    useStore.getState().toggleMusic();
    useStore.getState().setHelp(false);
    save.reloadSave();
    expect(save.getSave().runs['chapter-1']?.actions).toHaveLength(1);
  });

  it('不同玩法各存各的', async () => {
    const { useStore } = await import('./store');
    const { getSave } = await import('./persistence');
    useStore.getState().startGame('chapter', 1, 5);
    useStore.getState().startGame('daily', undefined, 20261223);
    expect(getSave().runs['chapter-1']?.seed).toBe(5);
    expect(getSave().runs.daily?.seed).toBe(20261223);
    useStore.getState().startGame('chapter', 2, 6);
    expect(getSave().runs['chapter-1']?.seed).toBe(5);
    expect(getSave().runs['chapter-2']?.stage).toBe(2);
  });

  it('从成绩页去下一关，会接着那关没做完的，不会盖掉', async () => {
    const { useStore } = await import('./store');
    useStore.getState().startGame('chapter', 2, 6);
    useStore.getState().pickCard(0);
    useStore.getState().confirmDraft();
    useStore.getState().startGame('chapter', 1, 5);
    useStore.getState().goStage(2);
    expect(useStore.getState().game!.seed).toBe(6);
    expect(useStore.getState().game!.actions).toHaveLength(1);
  });

  it('前两版的存档接得上', async () => {
    mem.set('xs-shelf-3d-v1', JSON.stringify({ v: 1, helpSeen: true, runs: { chapter: { mode: 'chapter', stage: 1, seed: 9, actions: [] } }, best: { 'chapter-1': { revenue: 9500, stars: 1 } } }));
    const { getSave } = await import('./persistence');
    const { useStore } = await import('./store');
    expect(getSave().runs['chapter-1']?.seed).toBe(9);
    expect(useStore.getState().menuStage).toBe(2);
  });

  it('逛朋友的店不碰自己的进度', async () => {
    const { useStore } = await import('./store');
    const { getSave } = await import('./persistence');
    useStore.getState().startGame('chapter', 1, 5);
    const before = JSON.stringify(getSave());
    useStore.getState().visit({ mode: 'chapter', stage: 3, seed: 77, actions: [] });
    expect(useStore.getState().game!.stage).toBe(3);
    useStore.getState().toMenu();
    expect(JSON.stringify(getSave())).toBe(before);
  });
});

describe('关卡', () => {
  it('店面变大时，原来放得下的格子都还放得下，门口不会压到旧货架', () => {
    const steps: [number, number, number, number][] = [];
    for (const s of STAGES) s.phases.slice(1).forEach((p, i) => steps.push([s.phases[i].cols, s.phases[i].rows, p.cols, p.rows]));
    STORE_TIERS.slice(1).forEach((t, i) => steps.push([STORE_TIERS[i].cols, STORE_TIERS[i].rows, t.cols, t.rows]));
    for (const [c0, r0, c1, r1] of steps) {
      const a = createBoard(createRng(1), c0, r0, 1);
      const b = createBoard(createRng(1), c1, r1, 1);
      for (let y = 0; y < r0; y++) for (let x = 0; x < c0; x++) if (!isBuffer(a, x, y)) expect(inBounds(b, x, y) && !isBuffer(b, x, y), `${c0}x${r0}→${c1}x${r1} ${x},${y}`).toBe(true);
    }
  });

  it('每一关开局都走得通：能放收银台，四种卡都有地方放', () => {
    for (const s of STAGES) for (let seed = 1; seed < 12; seed++) {
      const g = newGame('chapter', seed, s.id);
      expect(g.board.cols).toBe(s.phases[0].cols);
      expect(anyLegalSpot(placeContext(g), 'checkout')).toBe(true);
      for (const t of s.phases[0].types) expect(anyLegalSpot(placeContext(g), t), `${s.name} ${t}`).toBe(true);
      expect(g.hand.some((c) => canAfford(g, c.typeId, 1).ok)).toBe(true);
    }
  });

  it('旗舰店送的黄金货架拆了不退钱，也不多给配额', () => {
    const g = newGame('chapter', 3, 4);
    expect(g.placements).toHaveLength(1);
    expect(g.placements[0].level).toBe(4);
    const after = removeFixture(g, g.placements[0].id)!;
    expect(after.coins).toBe(g.coins);
    expect(after.placedToday).toBe(0);
  });

  it('上一关拿到星才开下一关', () => {
    expect(stageOpen(1, () => 0)).toBe(true);
    expect(stageOpen(2, () => 0)).toBe(false);
    expect(stageOpen(3, (id) => (id === 2 ? 1 : 0))).toBe(true);
  });

  it('每日挑战四天轮一遍四家店，同一天人人一样', () => {
    const days = [20261223, 20261224, 20261225, 20261226];
    expect(new Set(days.map(dailyStage)).size).toBe(4);
    expect(newGame('daily', 20261223).stage).toBe(dailyStage(20261223));
  });
});

describe('行情和救场', () => {
  it('第一天没有行情，之后六天不重样，同一局每次都一样', () => {
    expect(eventOf(9, 1)).toBeNull();
    const ids = [2, 3, 4, 5, 6, 7].map((d) => eventOf(9, d)!.id);
    expect(new Set(ids).size).toBe(6);
    expect([2, 3, 4, 5, 6, 7].map((d) => eventOf(9, d)!.id)).toEqual(ids);
  });

  it('大热天只抬高饮料和冷柜，零食不变', () => {
    const heat = EVENTS.find((e) => e.id === 'heat')!;
    expect(eventRate(heat, 'double-gondola', 1)).toBe(1.5);
    expect(eventRate(heat, 'upright-chiller', 0)).toBe(1.5);
    expect(eventRate(heat, 'double-gondola', 0)).toBe(1);
    expect(eventRate(null, 'upright-chiller', 0)).toBe(1);
  });

  /** 一直不补货，等到有人在空货架前等着 */
  function untilWaiting() {
    const r = new Rush(shop(SMALL));
    while (r.phase !== 'done') {
      r.update(1 / 30);
      const p = r.people.find((q) => q.mood === 'wait' && q.at);
      if (p) return { r, p, shelf: r.shelves[p.at!.shelf] };
    }
    throw new Error('没有人等货');
  }

  it('顾客正等着时补上货算救场，这一单多赚；没人等就不算', () => {
    const { r, p, shelf } = untilWaiting();
    r.drain();
    const before = p.basket;
    expect(r.restock(shelf.id)).toBe('ok');
    expect(p.basket).toBeGreaterThan(before);
    expect(r.saves).toBeGreaterThan(0);
    expect(r.drain().some((e) => e.kind === 'save')).toBe(true);
    const fresh = new Rush(shop(SMALL));
    fresh.shelves[0].stock = 0;
    fresh.restock(fresh.shelves[0].id);
    expect(fresh.saves).toBe(0);
  });

  it('每连补五次送一箱货，不会超过上限', () => {
    const r = new Rush(shop(SMALL));
    const s = r.shelves[0];
    for (let i = 1; i <= 5; i++) {
      s.stock = 0;
      r.boxes = 3;
      r.restock(s.id);
      expect(r.boxes).toBe(i === 5 ? 3 : 2);
    }
    expect(r.boxes).toBeLessThanOrEqual(r.boxMax);
  });

  it('理货员会跑到补货的货架旁边', () => {
    const r = new Rush(shop(SMALL));
    const s = r.shelves[0];
    s.stock = 0;
    r.restock(s.id);
    for (let i = 0; i < 120; i++) r.update(1 / 30);
    expect(r.clerk.path).toHaveLength(0);
    const p = shop(SMALL).placements.find((q) => q.id === s.id)!;
    expect(Math.abs(r.clerk.x - p.x) + Math.abs(r.clerk.y - p.y)).toBeLessThanOrEqual(3);
  });
});

describe('订单、推车大客户和图鉴', () => {
  const MIX: [FixtureTypeId, number, number, Rot][] = [...SMALL, ['endcap', 5, 2, 0], ['promo-display', 0, 6, 0]];

  it('第 3 天才来大客户；配齐有整单加成，断货就没有', () => {
    expect(play(shop(MIX, 2), restockAll).orders).toHaveLength(0);
    const good = play(shop(MIX, 3), restockAll);
    expect(good.orders).toHaveLength(1);
    expect(good.orders[0].lines).toHaveLength(3);
    expect(good.orders[0].result).toMatchObject({ ok: true });
    expect(good.orders[0].result!.bonus).toBeGreaterThan(0);
    const bad = play(shop(MIX, 3), () => undefined);
    for (const o of bad.orders) {
      expect(o.result).not.toBeNull();
      if (o.lines.some((l) => l.got < l.need)) expect(o.result).toMatchObject({ ok: false, bonus: 0 });
    }
    expect(play(shop(MIX, 6), restockAll).orders).toHaveLength(2);
  });

  it('大客户每样最多拿够单子上的数', () => {
    for (let day = 3; day < 12; day++) for (const o of play(shop(MIX, day), restockAll).orders) for (const l of o.lines) expect(l.got + l.miss).toBe(RUSH.cartEach);
  });

  it('第二天起第一个目标是卖某一类货，店里得有，勤补货就能完成', () => {
    expect(goalsFor(shop(MIX, 1)).some((g) => g.kind === 'sell')).toBe(false);
    for (let day = 2; day < 10; day++) {
      const s = shop(MIX, day);
      const [g] = goalsFor(s);
      expect(g.kind).toBe('sell');
      const r = play(s, restockAll);
      expect(r.shelves.some((q) => q.goods === g.goods)).toBe(true);
      expect(r.goals[0].done).toBe(true);
    }
  });

  it('图鉴：升到黄金连前几级一起记，旧存档没有这一格也能读', () => {
    const box = new Map([['xs-shelf-3d-v1', JSON.stringify({ v: 1, runs: {}, best: {} })]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) });
    reloadSave();
    expect(getSave().album).toEqual([]);
    const s = shop([['checkout', 5, 8, 2], ['double-gondola', 1, 2, 0, 4], ['endcap', 3, 2, 0, 2]]);
    expect(collect(s.placements)).toBe('店里挂彩旗');
    expect(albumSet().size).toBe(6);
    expect(collect(s.placements)).toBeNull();
    reloadSave();
    expect(albumSet().size).toBe(6);
    expect(decorOf(ALBUM_SIZE)).toBe(4);
  });
});
