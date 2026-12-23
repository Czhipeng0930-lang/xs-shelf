import { beforeEach, describe, expect, it, vi } from 'vitest';
import { canOpen, checkoutCount, newGame, openStore, pickPromo, place, replay, totalDays, upgradeFixture, MAX_EARN_RATE, SUBSIDY, type GameState } from './engine';
import { EVENTS, eventOf, eventRate } from './events';
import { Rush } from './rush';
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
    useStore.getState().startGame('chapter', 5);
    useStore.getState().pickCard(0);
    expect(useStore.getState().confirmDraft()).toBe(true);
    const n = useStore.getState().game!.actions.length;
    useStore.getState().toMenu();
    expect(useStore.getState().resume('chapter')).toBe(true);
    expect(useStore.getState().game!.actions).toHaveLength(n);
  });

  it('在菜单开关声音、看完玩法，都不会清掉进度', async () => {
    const { useStore } = await import('./store');
    const save = await import('./persistence');
    useStore.getState().startGame('chapter', 5);
    useStore.getState().pickCard(0);
    useStore.getState().confirmDraft();
    useStore.getState().toMenu();
    useStore.getState().toggleMusic();
    useStore.getState().setHelp(false);
    save.reloadSave();
    expect(save.getSave().runs.chapter?.actions).toHaveLength(1);
  });

  it('不同玩法各存各的', async () => {
    const { useStore } = await import('./store');
    const { getSave } = await import('./persistence');
    useStore.getState().startGame('chapter', 5);
    useStore.getState().startGame('daily', 20261223);
    expect(getSave().runs.chapter?.seed).toBe(5);
    expect(getSave().runs.daily?.seed).toBe(20261223);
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
