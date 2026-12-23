import type { Atlas, LabelId } from './atlas';
import type { Geo } from './geo';

export interface Good {
  w: number;
  h: number;
  d: number;
  /** 能叠几层 */
  stack: number;
  draw: (g: Geo, a: Atlas, x: number, y: number, z: number) => void;
}

function bag(id: LabelId, edge: string): Good {
  const w = 0.21;
  const h = 0.27;
  const d = 0.11;
  return {
    w, h, d, stack: 1,
    draw(g, a, x, y, z) {
      const uv = a.goods[id];
      const N = 3;
      const base: number[] = [];
      // 正面鼓起来的一小片网格
      for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const u = i / N;
        const v = j / N;
        const puff = Math.sin(Math.PI * u) * Math.sin(Math.PI * v);
        const nx = -Math.cos(Math.PI * u) * 0.75;
        const ny = -Math.cos(Math.PI * v) * 0.6;
        base.push(g.vert([x + (u - 0.5) * w, y + 0.008 + v * (h - 0.022), z + puff * d * 0.5], [nx, ny, 1], uv.u0 + (uv.u1 - uv.u0) * u, uv.v0 + (uv.v1 - uv.v0) * v, [1, 1, 1]));
      }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const q = base[j * (N + 1) + i];
        const r = base[j * (N + 1) + i + 1];
        const s = base[(j + 1) * (N + 1) + i];
        const t = base[(j + 1) * (N + 1) + i + 1];
        g.idx.push(q, r, t, q, t, s);
      }
      g.box(w * 0.94, h - 0.02, d * 0.5, x, y, z - d * 0.26, edge, 0, undefined, 'bk');
      g.quad([x - w / 2, y + h - 0.02, z + 0.01], [x + w / 2, y + h - 0.02, z + 0.01], [x + w / 2, y + h, z], [x - w / 2, y + h, z], edge);
    },
  };
}

function box(id: LabelId, side: string, w = 0.17, h = 0.25, d = 0.08, stack = 1): Good {
  return {
    w, h, d, stack,
    draw(g, a, x, y, z) {
      g.box(w, h, d, x, y, z, side, 0, a.goods[id], 'bk');
    },
  };
}

function bottle(id: LabelId, body: string, cap: string): Good {
  const r = 0.066;
  const h = 0.28;
  return {
    w: r * 2, h, d: r * 2, stack: 1,
    draw(g, a, x, y, z) {
      g.lathe([[r, 0, body], [r, h * 0.62, body], [r * 0.44, h * 0.85, cap], [r * 0.5, h * 0.85, cap], [r * 0.5, h, cap], [0, h, cap]], x, y, z, 8, 0, a.goods[id]);
    },
  };
}

function can(id: LabelId): Good {
  const r = 0.062;
  const h = 0.165;
  return {
    w: r * 2, h, d: r * 2, stack: 2,
    draw(g, a, x, y, z) {
      g.lathe([[r, 0, '#d5dbe0'], [r, h - 0.015, '#d5dbe0'], [r * 0.84, h, '#a9b4bb'], [0, h - 0.004, '#a9b4bb']], x, y, z, 8, 0, a.goods[id]);
    },
  };
}

function cup(id: LabelId, lid: string): Good {
  return {
    w: 0.162, h: 0.152, d: 0.162, stack: 2,
    draw(g, a, x, y, z) {
      g.lathe([[0.056, 0, lid], [0.075, 0.135, lid], [0.081, 0.136, lid], [0.081, 0.152, lid], [0, 0.152, lid]], x, y, z, 8, 0, a.goods[id]);
    },
  };
}

function jar(id: LabelId, body: string, lid: string): Good {
  const r = 0.066;
  return {
    w: r * 2, h: 0.18, d: r * 2, stack: 1,
    draw(g, a, x, y, z) {
      g.lathe([[r, 0, body], [r, 0.125, body], [r * 0.9, 0.135, lid], [r * 0.9, 0.178, lid], [0, 0.18, lid]], x, y, z, 8, 0, a.goods[id]);
    },
  };
}

function carton(id: LabelId, edge: string): Good {
  const w = 0.12;
  const h = 0.235;
  return {
    w, h: 0.31, d: w, stack: 1,
    draw(g, a, x, y, z) {
      const q = w / 2;
      g.box(w, h, w, x, y, z, '#ffffff', 0, a.goods[id], 'bk');
      const t = y + h;
      g.quad([x - q, t, z + q], [x + q, t, z + q], [x + q, t + 0.055, z], [x - q, t + 0.055, z], edge);
      g.quad([x + q, t, z - q], [x - q, t, z - q], [x - q, t + 0.055, z], [x + q, t + 0.055, z], edge);
      g.quad([x + q, t, z + q], [x + q, t, z - q], [x + q, t + 0.055, z], [x + q, t + 0.055, z], '#ffffff');
      g.quad([x - q, t, z - q], [x - q, t, z + q], [x - q, t + 0.055, z], [x - q, t + 0.055, z], '#ffffff');
      g.box(w, 0.03, 0.012, x, t + 0.05, z, '#ffffff');
    },
  };
}

function detergent(id: LabelId, body: string): Good {
  return {
    w: 0.18, h: 0.28, d: 0.1, stack: 1,
    draw(g, a, x, y, z) {
      g.box(0.17, 0.225, 0.095, x, y, z, body, 0.03, a.goods[id], 'bk');
      g.box(0.06, 0.05, 0.05, x, y + 0.225, z, '#ffffff', 0.012);
    },
  };
}

export const GOODS = {
  chips1: bag('chips1', '#c98a0e'),
  chips2: bag('chips2', '#1c6a4a'),
  chips3: bag('chips3', '#a82323'),
  chips4: bag('chips4', '#4f2f8a'),
  box1: box('box1', '#f6c95c'),
  box2: box('box2', '#1d5596'),
  box3: box('box3', '#4a261a'),
  box4: box('box4', '#d85575'),
  juice: bottle('juice', '#ff8c1a', '#ffffff'),
  tea: bottle('tea', '#8fbf3c', '#ffffff'),
  grape: bottle('grape', '#6a2fa0', '#f4e6ff'),
  soda: bottle('soda', '#9fdcff', '#1273ad'),
  can1: can('can1'),
  can2: can('can2'),
  can3: can('can3'),
  milk1: carton('milk1', '#3b8ede'),
  milk2: carton('milk2', '#f28aa5'),
  cup1: cup('cup1', '#ffc861'),
  cup2: cup('cup2', '#8fd0f5'),
  jam: jar('jam', '#c21a27', '#e8584a'),
  nut: jar('nut', '#b0702f', '#8a4a22'),
  det1: detergent('det1', '#2b7fd8'),
  det2: detergent('det2', '#ff7fa8'),
  det3: detergent('det3', '#35b26a'),
  tis1: box('tis1', '#cfe8f6', 0.22, 0.12, 0.13, 2),
  tis2: box('tis2', '#fbd3de', 0.22, 0.12, 0.13, 2),
} satisfies Record<string, Good>;
export type GoodId = keyof typeof GOODS;

/** 三套陈列：零食 / 饮料 / 日化 */
export const SETS: GoodId[][] = [
  ['chips1', 'box2', 'chips3', 'cup1', 'box1', 'chips2', 'jam', 'box4', 'chips4', 'cup2', 'box3', 'nut'],
  ['juice', 'can1', 'tea', 'soda', 'milk1', 'grape', 'can3', 'milk2', 'can2'],
  ['det1', 'tis1', 'det2', 'det3', 'tis2'],
];
