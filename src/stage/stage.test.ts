import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WebGLRenderer } from 'three';
import type { Battle } from '../game/battle';
import type { KindId, Tier } from '../game/kinds';

/**
 * 不开浏览器，把整个画面层跑起来：假的画布、假的页面元素，真的规则、镜头和手势。
 * 专治“点一下变成换位”“扫不到小费”这类只在手指上出的毛病。
 */
vi.mock('react', async (get) => ({
  ...(await get<typeof import('react')>()),
  useRef: () => ({ current: null }),
  useState: (v: unknown) => [v, () => undefined],
  useEffect: (f: () => void) => effects.push(f),
}));
const effects: (() => void)[] = [];

type Fn = (e: unknown) => void;
const onWindow: Record<string, Fn[]> = {};
const onCanvas: Record<string, Fn[]> = {};
const onDocument: Record<string, Fn[]> = {};
let frame: ((t: number) => void) | null = null;
let now = 1000;

const pen = () =>
  new Proxy({} as Record<string, unknown>, {
    get: (o, k: string) =>
      k in o ? o[k] : k === 'createImageData' ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k.startsWith('create') ? () => ({ addColorStop: () => undefined }) : () => undefined,
    set: (o, k: string, v) => ((o[k] = v), true),
  });
const box = (x: number, y: number, w: number, h: number) => ({ left: x, top: y, right: x + w, bottom: y + h, width: w, height: h });
function element(rect = box(0, 0, 390, 844), on: Record<string, Fn[]> = {}) {
  const ctx = pen();
  const el: Record<string, unknown> = {
    style: {}, dataset: {}, className: '', offsetWidth: 80, width: 0, height: 0,
    classList: { toggle: () => undefined, add: () => undefined, remove: () => undefined },
    append: () => undefined, remove: () => undefined, getContext: () => ctx, toDataURL: () => '', getBoundingClientRect: () => rect,
    addEventListener: (k: string, f: Fn) => (on[k] ??= []).push(f), removeEventListener: () => undefined,
  };
  return el;
}
const listen = (on: Record<string, Fn[]>) => (k: string, f: Fn) => (on[k] ??= []).push(f);

let b: Battle;
let bridge: typeof import('./bridge');
let store: typeof import('../game/store');

const run = (frames: number, ms = 1000 / 60) => {
  for (let i = 0; i < frames; i++) {
    now += ms;
    frame!(now);
  }
};
const ev = (x: number, y: number, type = '') => ({ pointerId: 1, clientX: x, clientY: y, type });
const press = (x: number, y: number) => onCanvas.pointerdown.forEach((f) => f(ev(x, y)));
const slide = (x: number, y: number) => onWindow.pointermove.forEach((f) => f(ev(x, y)));
const lift = (x: number, y: number) => onWindow.pointerup.forEach((f) => f(ev(x, y, 'pointerup')));
const put = (bay: number, kind: KindId, tier: Tier) => {
  b.bays[bay] = { id: 900 + bay, kind, tier, paid: 20, cool: 1, stun: 0, hot: 0, sold: 0, hits: 0, sig: false };
};
const spot = (bay: number, h = 0.5) => bridge.getView()!.project(bridge.getView()!.bayWorld(bay, h));
const lane = (x: number, y: number) => bridge.getView()!.project(bridge.getView()!.cellWorld(x, y, 0));

beforeAll(async () => {
  const canvas = element(undefined, onCanvas);
  canvas.parentElement = element();
  const g = globalThis as Record<string, unknown>;
  const panel = element(box(8, 640, 374, 196));
  const card = element(box(16, 650, 80, 100));
  const doc = {
    hidden: false, createElement: () => element(), getElementById: () => null, addEventListener: listen(onDocument), removeEventListener: () => undefined,
    querySelector: (q: string) => (q.includes('bottom') ? panel : q.includes('data-card') ? card : null),
  };
  g.document = doc;
  g.window = { devicePixelRatio: 2, addEventListener: listen(onWindow), removeEventListener: () => undefined };
  g.requestAnimationFrame = (f: (t: number) => void) => ((frame = f), 1);
  g.cancelAnimationFrame = () => undefined;
  g.ResizeObserver = class { observe() {} disconnect() {} };
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const { FlatRenderer } = await import('../three/flat');
  const stage = await import('./Stage');
  bridge = await import('./bridge');
  store = await import('../game/store');
  stage.setFlatRenderer((c) => new FlatRenderer(c) as unknown as WebGLRenderer);
  const jsx = stage.Stage() as unknown as { props: { children: { props: { ref: { current: unknown } } }[] } };
  jsx.props.children[0].props.ref.current = canvas;
  jsx.props.children[1].props.ref.current = element();
  effects.forEach((f) => f());
});

beforeEach(() => {
  store.useStore.getState().start('level', 5);
  b = store.useStore.getState().battle!;
  b.bays.fill(null);
  b.rented.fill(true);
  b.coins = 500;
  run(30);
});

describe('手指按在店里', () => {
  it('点货架手抖 11 像素，还是吆喝，不会换位', () => {
    for (let i = 0; i < b.bays.length; i++) put(i, i % 2 ? 'snack' : 'drink', 1);
    run(2);
    const before = b.bays.map((s) => s!.id);
    for (let i = 0; i < b.bays.length; i++) for (let a = 0; a < 8; a++) {
      b.shoutT = 0;
      const p = spot(i);
      press(p.x, p.y);
      run(3);
      slide(p.x + Math.cos((a * Math.PI) / 4) * 11, p.y + Math.sin((a * Math.PI) / 4) * 11);
      run(24);
      lift(p.x + Math.cos((a * Math.PI) / 4) * 11, p.y + Math.sin((a * Math.PI) / 4) * 11);
      expect(b.shoutT).toBeGreaterThan(0);
    }
    expect(b.bays.map((s) => s!.id)).toEqual(before);
  });

  it('拖到一样的货架上就合成', () => {
    put(0, 'snack', 1);
    put(1, 'snack', 1);
    run(2);
    const [p, q] = [spot(0), spot(1, 0)];
    press(p.x, p.y);
    for (let i = 1; i <= 10; i++) {
      slide(p.x + ((q.x - p.x) * i) / 10, p.y + ((q.y + 46 - p.y) * i) / 10);
      run(2);
    }
    lift(q.x, q.y + 46);
    expect(b.bays[0]).toBeNull();
    expect(b.bays[1]!.tier).toBe(2);
  });

  it('营业时在通道上快快一划，一路的小费全到手，货架纹丝不动', () => {
    put(0, 'snack', 1);
    b.call();
    run(5);
    const y = 2.5;
    const cols = b.def.map.board.cols;
    for (let x = 1; x < cols - 0.5; x++) b.tips.push({ id: x, x, y, coins: 2, t: 0 });
    b.order = null;
    const n = b.tips.length;
    const coins = b.coins;
    const [p, q] = [lane(1, y), lane(cols - 1, y)];
    press(p.x, p.y);
    // 只来一次移动事件，也不能漏
    slide(q.x, q.y);
    lift(q.x, q.y);
    expect(b.tips.length).toBe(0);
    expect(b.sweeps).toBe(n);
    expect(b.coins).toBe(coins + n * 2);
    expect(b.bays[0]!.kind).toBe('snack');
    expect(b.shoutT).toBe(0);
    run(60);
  });

  it('能变身的点一下就变身，不是吆喝', () => {
    put(2, 'promo', 3);
    b.perks.push('promo');
    run(2);
    const p = spot(2);
    press(p.x, p.y);
    run(4);
    lift(p.x, p.y);
    expect(b.bays[2]!.sig).toBe(true);
    expect(b.shoutT).toBe(0);
    run(120);
  });

  it('按着的时候厂家来了，松手不会白白升掉手底下那件', () => {
    put(0, 'snack', 1);
    run(2);
    const p = spot(0);
    press(p.x, p.y);
    b.phase = 'gift';
    run(2);
    lift(p.x, p.y);
    expect(b.bays[0]!.tier).toBe(1);
    // 刚来的 0.4 秒也不收
    press(p.x, p.y);
    lift(p.x, p.y);
    expect(b.bays[0]!.tier).toBe(1);
    run(30);
    press(p.x, p.y);
    lift(p.x, p.y);
    expect(b.bays[0]!.tier).toBe(2);
  });

  it('厂家来送货的时候，买卡片会说先点一件货架，钱和卡都不动', () => {
    put(0, 'snack', 1);
    b.phase = 'gift';
    run(40);
    const { coins } = b;
    bridge.pressCard({ offer: 0, kind: b.offers[0].kind, tier: b.offers[0].tier }, ev(50, 700));
    lift(50, 700);
    expect(store.useStore.getState().toast).toContain('先点一件货架');
    expect(b.coins).toBe(coins);
  });

  it('变身那一下生意先停，过了 0.6 秒接着做', () => {
    put(2, 'promo', 3);
    b.perks.push('promo');
    b.call();
    run(4);
    const p = spot(2);
    press(p.x, p.y);
    lift(p.x, p.y);
    run(2);
    const t = b.t;
    run(28);
    expect(b.t).toBe(t);
    run(30);
    expect(b.t).toBeGreaterThan(t);
  });

  it('切到后台，拖着的东西先放下，回来还能接着点', () => {
    put(0, 'snack', 1);
    run(2);
    const p = spot(0);
    press(p.x, p.y);
    slide(p.x + 60, p.y);
    onWindow.blur.forEach((f) => f({}));
    b.shoutT = 0;
    press(p.x, p.y);
    lift(p.x, p.y);
    expect(b.shoutT).toBeGreaterThan(0);
  });
});

describe('厂家快递', () => {
  /** 规则那边还没合过来，先照约定搭一个：点了就给 1 号货架升一级 */
  const drop = (x: number, y: number) => {
    const box = b as unknown as { parcel: { x: number; y: number; t: number } | null; unpack: (bay?: number) => boolean };
    box.parcel = { x, y, t: 8 };
    b.events.push({ kind: 'parcel', x, y } as never);
    box.unpack = () => {
      if (!box.parcel) return false;
      box.parcel = null;
      const s = b.bays[1]!;
      s.tier = (s.tier + 1) as Tier;
      s.id += 100;
      b.events.push({ kind: 'merge', bay: 1, tier: s.tier, jump: false }, { kind: 'unpack', x, y, bay: 1, shelf: s.kind } as never);
      return true;
    };
    return box;
  };

  it('点一下就拆，点偏一点也中；升级等光飞到了才显出来', () => {
    put(1, 'snack', 2);
    const box = drop(3, 2.5);
    run(60);
    const p = lane(3, 2.5);
    press(p.x + 20, p.y + 4);
    lift(p.x + 20, p.y + 4);
    expect(box.parcel).toBeNull();
    expect(b.bays[1]!.tier).toBe(3);
    const nodes = (bridge.getView() as unknown as { nodes: Map<number, { tier: number }> }).nodes;
    run(10);
    expect(nodes.get(1)!.tier).toBe(2);
    run(40);
    expect(nodes.get(1)!.tier).toBe(3);
    run(60);
    expect(bridge.getView()!.parcel.group.visible).toBe(false);
  });

  it('箱子再近，真点在货架身上还是货架', () => {
    for (let i = 0; i < b.bays.length; i++) put(i, 'snack', 3);
    const c = b.def.map.bays[1];
    const box = drop(c.x + 1, c.y - 0.5);
    run(60);
    b.shoutT = 0;
    const p = spot(1, 0.6);
    press(p.x, p.y);
    lift(p.x, p.y);
    expect(box.parcel).not.toBeNull();
    expect(b.shoutT).toBeGreaterThan(0);
  });

  it('拎到哪件货架上就升哪件；升不了的、空地上，放手就回原处', () => {
    put(0, 'snack', 2);
    put(1, 'snack', 1);
    put(2, 'drink', 5);
    const box = drop(3, 2.5);
    const got: (number | undefined)[] = [];
    const open = box.unpack;
    box.unpack = (bay?: number) => (got.push(bay), open());
    run(60);
    const p = lane(3, 2.5);
    const v = bridge.getView()!;
    const go = (to: { x: number; y: number }) => {
      press(p.x, p.y);
      for (let i = 1; i <= 6; i++) {
        slide(p.x + ((to.x - p.x) * i) / 6, p.y + ((to.y + 46 - p.y) * i) / 6);
        run(2);
      }
    };
    // 到顶的那件：不亮，不收
    go(spot(2, 0));
    expect(v.gift).toEqual({ over: null });
    lift(spot(2, 0).x, spot(2, 0).y + 46);
    expect(v.gift).toBeNull();
    expect(got).toEqual([]);
    run(60);
    const home = v.cellWorld(3, 2.5);
    expect(Math.hypot(v.parcel.group.position.x - home.x, v.parcel.group.position.z - home.z)).toBeLessThan(0.05);
    // 拖到最小那件以外的一件：听玩家的
    go(spot(0, 0));
    expect(v.gift).toEqual({ over: 0 });
    lift(spot(0, 0).x, spot(0, 0).y + 46);
    expect(got).toEqual([0]);
    expect(box.parcel).toBeNull();
    run(120);
    expect(v.parcel.group.visible).toBe(false);
  });

  it('拎在手里的时候到点收走了，不会卡在手上', () => {
    put(0, 'snack', 1);
    const box = drop(3, 2.5);
    run(60);
    const p = lane(3, 2.5);
    press(p.x, p.y);
    slide(p.x + 90, p.y);
    run(2);
    expect(bridge.getView()!.gift).not.toBeNull();
    box.parcel = null;
    run(30);
    expect(bridge.getView()!.gift).toBeNull();
    lift(p.x + 90, p.y);
    expect(bridge.getView()!.parcel.group.visible).toBe(false);
  });
});

describe('整局跑一遍', () => {
  it('八件招牌货架、老板、连招、小单、冒险牌，什么场面都不出错', async () => {
    const { act } = await import('../game/bots');
    const { KIND_IDS } = await import('../game/kinds');
    const { RISK_IDS } = await import('../game/perks');
    store.useStore.getState().start('level', 20);
    b = store.useStore.getState().battle!;
    b.hearts = 9999;
    b.rented.fill(true);
    KIND_IDS.forEach((k, i) => {
      put(i, k, 3);
      b.perks.push(k);
    });
    const seen = new Set<string>();
    const drain = b.drain.bind(b);
    b.drain = () => {
      const e = drain();
      e.forEach((x) => seen.add(x.kind));
      return e;
    };
    KIND_IDS.forEach((_, i) => {
      const p = spot(i);
      press(p.x, p.y);
      lift(p.x, p.y);
      run(20);
    });
    expect(b.bays.filter((s) => s?.sig).length).toBe(8);
    for (let i = 0; i < 9000 && !b.over; i++) {
      run(1, 1000 / 30);
      if (i % 20 === 0) act(b, 'skilled', (i * 0.37) % 1);
      if (i % 9 === 0) for (const t of b.tips.slice(0, 2)) b.sweep(t.x, t.y);
      if (b.phase === 'perk') b.pick(0);
      if (b.phase === 'gift') b.gift(b.bays.findIndex((x) => x && x.tier < 5));
    }
    for (const r of RISK_IDS) b.events.push({ kind: 'risk', risk: r });
    // 有的开局一整局都碰不上抢购圈，手动塞一个，画法照样走一遍
    b.events.push({ kind: 'zone', x: 3, y: 2.5, r: 1.3 });
    b.zones.push({ id: 1, x: 3, y: 2.5, r: 1.3, t: 2, power: 0, shelf: 0 });
    b.events.push({ kind: 'freeze', bay: 3, range: 2.4 });
    b.events.push({ kind: 'drop', x: 2, y: 2.5, coins: 1 } as never);
    run(3);
    for (const k of ['evolve', 'boss', 'streak', 'sweep', 'order', 'zone', 'pop', 'freeze', 'risk', 'merge', 'paid', 'clear']) expect([...seen]).toContain(k);
    expect(Number.isFinite(bridge.getView()!.zoom)).toBe(true);
  });
});

describe('手指按在卡片上', () => {
  const o = () => b.offers[0];
  const hold = () => bridge.pressCard({ offer: 0, kind: o().kind, tier: o().tier }, ev(50, 700));

  it('手抖着点也买得到', () => {
    hold();
    slide(70, 712);
    lift(70, 712);
    expect(b.bays.filter(Boolean).length).toBe(1);
  });

  it('按着的时候换了一批，松手不会买错', () => {
    hold();
    b.offers[0] = { kind: o().kind, tier: 2 };
    lift(50, 700);
    expect(b.bays.filter(Boolean).length).toBe(0);
  });
});

describe('快慢机一个样', () => {
  it('两倍速正好走两倍，30 帧和 60 帧走得一样多', () => {
    const go = (frames: number, fps: number) => {
      const t = b.t;
      run(frames, 1000 / fps);
      return b.t - t;
    };
    expect(go(60, 30)).toBeCloseTo(2, 1);
    expect(go(120, 60)).toBeCloseTo(2, 1);
    store.useStore.getState().toggleSpeed();
    expect(go(60, 60)).toBeCloseTo(2, 1);
    store.useStore.getState().toggleSpeed();
  });
});
