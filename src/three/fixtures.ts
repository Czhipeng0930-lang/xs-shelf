import * as THREE from 'three';
import { createRng, hashString, type Rng } from '../game/rng';
import type { FixtureTypeId, Level } from '../game/types';
import type { Atlas, HeadId } from './atlas';
import { Geo } from './geo';
import { GOODS, SETS, type GoodId } from './goods';

/**
 * 每件货架 = 架体 + 金属件 + 发光件 + 商品，四块几何体。
 * 等级越高，材质、轮廓、灯光都换：
 *  1 普通：灰白钢架，矮，没有招牌，货也少
 *  2 精品：木纹层板 + 黑立柱 + 奶油色灯箱
 *  3 旗舰：墨绿配金边 + 层板灯带 + 顶檐
 *  4 黄金：象牙白配整身金框 + 拱顶皇冠 + 发金光（光晕、光柱、星星在 fx 里）
 */
export interface FixtureModel {
  body: THREE.BufferGeometry;
  metal: THREE.BufferGeometry | null;
  glow: THREE.BufferGeometry | null;
  goods: THREE.BufferGeometry | null;
  /** 货从满到空要画的三角形数，按“层”切好 */
  goodsCount: number;
  height: number;
  /** 商品掏空时露出来的位置，用于飞箱子落点 */
  top: THREE.Vector3;
}

interface Parts {
  b: Geo;
  m: Geo;
  g: Geo;
  goods: { order: number; fn: (g: Geo) => void }[];
  a: Atlas;
  rng: Rng;
}

const GOLD = '#ffba1c';
const GOLD_DEEP = '#c9760a';
/** 黄金级的底色：深酒红衬着才显得出金 */
const VELVET = '#7d1a2c';
const GOLD_SOFT = '#dfa94a';
const LAMP = '#ffe9b0';

interface Style {
  frame: string;
  shelf: string;
  base: string;
  back: string;
}
const STYLE: Record<Level, Style> = {
  1: { frame: '#d9ddd6', shelf: '#eef1ec', base: '#5d6b66', back: '#e6eae5' },
  2: { frame: '#2f3332', shelf: '#d29a5b', base: '#2b2f2e', back: '#e6c79c' },
  3: { frame: '#17554a', shelf: '#1d5f52', base: '#0c332b', back: '#f3e2bd' },
  4: { frame: '#ffb51f', shelf: '#a12a3c', base: '#5c1120', back: '#8d2133' },
};

const BIG = 1.3;

/** 在一层板上从左到右排货，后排先放（先保留），前排最后放（先卖掉） */
function stock(p: Parts, x0: number, x1: number, y: number, zFront: number, depth: number, hmax: number, names: GoodId[], fill: number, flip: number) {
  const { rng, a } = p;
  let ni = rng.int(names.length);
  let x = x0;
  let guard = 0;
  while (x < x1 - 0.1 && guard++ < 60) {
    const raw = GOODS[names[ni++ % names.length]];
    // 手机上要一眼认得出是什么，商品按格子高度尽量放大
    const sc = Math.min(BIG, hmax / raw.h);
    if (sc < 0.9) continue;
    const good = { w: raw.w * sc, h: raw.h * sc, d: raw.d * sc, stack: raw.stack };
    const run = 2 + rng.int(2);
    for (let k = 0; k < run; k++) {
      if (x + good.w > x1) {
        x = x1;
        break;
      }
      const rows = Math.min(2, Math.max(1, Math.floor(depth / (good.d + 0.015))));
      const layers = good.stack > 1 && good.h * 2 < hmax ? 2 : 1;
      const cx = x + good.w / 2;
      for (let r = 0; r < rows; r++) {
        if (rng.next() > fill) continue;
        for (let s = 0; s < layers; s++) {
          const z = zFront - good.d / 2 - 0.012 - r * (good.d + 0.015);
          const yy = y + s * good.h;
          const order = (rows - 1 - r) * 10 + (1 - s) * 3 + rng.next() * 9;
          const one = (g: Geo) => g.at(cx, yy, z, 0, () => raw.draw(g, a, 0, 0, 0), sc);
          const draw = (g: Geo) => (flip ? g.at(0, 0, 0, Math.PI, () => one(g)) : one(g));
          p.goods.push({ order: s === 0 ? order : order + 4, fn: draw });
        }
      }
      x += good.w + 0.014;
    }
    x += 0.012;
  }
}

/** 一面层板：板 + 价签条 + 灯带 + 货 */
function shelfSide(p: Parts, W: number, H: number, zBack: number, dBase: number, dUp: number, L: Level, names: GoodId[], tiers: number, flip = 0) {
  const s = STYLE[L];
  const { a } = p;
  const go = (g: Geo, fn: () => void) => (flip ? g.at(0, 0, 0, Math.PI, fn) : fn());
  const y0 = 0.14;
  const gap = (H - y0 - 0.02) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y = y0 + gap * i;
    const d = i === 0 ? dBase : dUp;
    const zf = zBack + d;
    go(p.b, () => {
      if (L === 2) {
        p.b.quad([-W / 2 + 0.03, y, zf], [W / 2 - 0.03, y, zf], [W / 2 - 0.03, y, zBack], [-W / 2 + 0.03, y, zBack], '#ffffff', a.wood);
      } else p.b.quad([-W / 2 + 0.03, y, zf], [W / 2 - 0.03, y, zf], [W / 2 - 0.03, y, zBack], [-W / 2 + 0.03, y, zBack], s.shelf);
      // 价签条：正面贴图，上沿一条亮边
      const h = L === 1 ? 0.075 : 0.085;
      p.b.box(W - 0.05, h, 0.03, 0, y - h + 0.012, zf + 0.006, L === 1 ? '#2fa876' : L === 2 ? '#2b2f2e' : L === 3 ? '#e2b661' : '#ffb51f', 0, a.strip[L - 1], 'k');
      if (i > 0) for (const sx of [-1, 1]) p.b.box(0.02, 0.07, d * 0.9, sx * (W / 2 - 0.04), y - 0.08, zBack + d * 0.45, s.frame);
    });
    if (L >= 2 && i > 0) {
      go(p.g, () => p.g.box(W - 0.12, 0.018, 0.022, 0, y - 0.045, zf - 0.03, L === 4 ? '#ffd75e' : LAMP));
    }
    if (L === 4) go(p.m, () => p.m.box(W - 0.02, 0.022, 0.05, 0, y - 0.002, zf + 0.004, GOLD, 0.006));
    stock(p, -W / 2 + 0.05, W / 2 - 0.05, y + 0.002, zf - 0.005, d - 0.04, gap - 0.05, names, L === 1 ? 0.94 : 1, flip);
  }
}

function crown(m: Geo, g: Geo, y: number, s: number, z = 0) {
  m.at(0, y, z, 0, () => {
    m.lathe([[0.2, 0, GOLD], [0.21, 0.07, GOLD], [0.18, 0.075, GOLD_DEEP]], 0, 0, 0, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const x = Math.sin(a) * 0.195;
      const zz = Math.cos(a) * 0.195;
      m.at(x, 0.05, zz, a, () => m.lathe([[0.062, 0, GOLD], [0.012, 0.17, GOLD]], 0, 0, 0, 5));
    }
  }, s);
  g.at(0, y, z, 0, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.ball(0.034, 0.034, 0.034, Math.sin(a) * 0.195, 0.235, Math.cos(a) * 0.195, '#fff3b8', 7, 5);
    }
    g.ball(0.1, 0.08, 0.1, 0, 0.08, 0, '#ff5a4a', 8, 5, 0, 0.5);
  }, s);
}

/** 灯箱招牌，前后两面都有字 */
function sign(p: Parts, L: Level, head: HeadId, W: number, y: number, z: number, h = 0.25) {
  const uv = p.a.head(head, L);
  if (L === 2) {
    for (const x of [-W * 0.32, W * 0.32]) p.b.box(0.035, 0.1, 0.035, x, y - 0.07, z, '#2f3332');
    p.b.box(W * 0.84, h + 0.05, 0.08, 0, y, z, '#2f3332', 0.02);
    p.b.box(W * 0.8, h, 0.1, 0, y + 0.025, z, '#fff0cf', 0, uv, 'b', uv);
  } else if (L === 3) {
    for (const x of [-W * 0.32, W * 0.32]) p.m.box(0.035, 0.1, 0.035, x, y - 0.07, z, GOLD_SOFT);
    p.m.box(W * 0.88, h + 0.07, 0.085, 0, y, z, GOLD_SOFT, 0.025);
    p.b.box(W * 0.82, h, 0.105, 0, y + 0.035, z, '#17554a', 0, uv, 'b', uv);
  } else if (L === 4) {
    // 拱形金招牌
    p.m.box(W * 0.94, h + 0.1, 0.1, 0, y - 0.02, z, GOLD, 0.035);
    p.m.at(0, y + h + 0.06, z, 0, () => {
      const R = Math.max(0.25, W * 0.2);
      p.m.lathe([[0, -0.045, GOLD_DEEP], [R, -0.045, GOLD], [R, 0.045, GOLD], [0, 0.045, GOLD]], 0, 0, 0, 22);
    }, 1, Math.PI / 2);
    p.b.box(W * 0.86, h, 0.125, 0, y + 0.03, z, VELVET, 0, uv, 'b', uv);
    p.g.box(W * 0.9, 0.022, 0.12, 0, y + h + 0.045, z, '#ffe27a');
    for (const s of [1, -1]) p.m.at(0, y + h + 0.17, z + s * 0.055, s < 0 ? Math.PI : 0, () => p.m.star(0.13, 0.058, 0.045, '#ffd34d'));
  }
}

function goldPosts(p: Parts, xs: number[], zs: number[], H: number) {
  for (const x of xs) for (const z of zs) {
    p.m.lathe([[0.052, 0, GOLD], [0.052, 0.05, GOLD], [0.034, 0.08, GOLD], [0.034, H - 0.04, GOLD], [0.056, H, GOLD], [0.056, H + 0.04, GOLD], [0, H + 0.04, GOLD]], x, 0, z, 8);
    p.g.ball(0.055, 0.055, 0.055, x, H + 0.095, z, '#fff0a8', 8, 6);
  }
}

function gondola(p: Parts, L: Level, variant: number, double: boolean): number {
  const W = 1.92;
  const s = STYLE[L];
  const H = [1.24, 1.58, 1.64, 1.7][L - 1] + (double ? 0 : [0, 0.3, 0.3, 0.3][L - 1]);
  const tiers = (L === 1 ? 3 : 4) + (double || L === 1 ? 0 : 1);
  const names = SETS[variant % 3];
  const head: HeadId = (['休闲零食', '清凉饮料', '日用百货'] as const)[variant % 3];
  const db = double ? 0.41 : 0.62;
  const du = double ? 0.35 : 0.42;
  const zc = double ? 0 : -0.36;
  const depth = double ? db * 2 : db;
  const mid = double ? 0 : zc + db / 2;
  p.b.box(W - 0.03, 0.12, depth - 0.02, 0, 0, mid, s.base, L >= 3 ? 0.03 : 0.012);
  const peg = p.a.peg;
  if (L === 1) p.b.box(W - 0.08, H - 0.12, 0.03, 0, 0.12, zc, s.back, 0, peg, 'b', peg);
  else if (L === 2) p.b.box(W - 0.08, H - 0.12, 0.03, 0, 0.12, zc, s.back, 0, p.a.wood, 'b', p.a.wood);
  else p.b.box(W - 0.08, H - 0.12, 0.03, 0, 0.12, zc, s.back);
  if (L < 4) {
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) {
      p.b.box(0.055, H + 0.02, 0.075, x, 0, zc, s.frame, 0.012);
      if (L === 3) p.m.box(0.062, H, 0.022, x, 0.02, zc + 0.034, GOLD_SOFT);
      if (L === 3 && double) p.m.box(0.062, H, 0.022, x, 0.02, zc - 0.034, GOLD_SOFT);
    }
  }
  if (L === 1) p.b.box(W - 0.02, 0.03, 0.09, 0, H, zc, s.frame);
  shelfSide(p, W, H, zc + 0.02, db - 0.03, du, L, names, tiers);
  if (double) shelfSide(p, W, H, 0.02, db - 0.03, du, L, names, tiers, 1);

  let top = H;
  if (L === 2) {
    p.b.box(W + 0.02, 0.05, double ? 0.5 : 0.4, 0, H, double ? 0 : zc + 0.16, '#d29a5b', 0.015);
    sign(p, 2, head, W, H + 0.12, double ? 0 : zc + 0.06);
    top = H + 0.42;
  } else if (L === 3) {
    const cd = double ? 0.6 : 0.46;
    const cz = double ? 0 : zc + 0.2;
    p.b.box(W + 0.06, 0.06, cd, 0, H, cz, '#0f4238', 0.02);
    p.m.box(W + 0.09, 0.028, cd + 0.03, 0, H + 0.016, cz, GOLD_SOFT);
    p.g.box(W + 0.02, 0.016, cd - 0.02, 0, H - 0.014, cz, '#ffdc8c', 0, undefined, '');
    sign(p, 3, head, W, H + 0.14, double ? 0 : zc + 0.08);
    top = H + 0.46;
  } else if (L === 4) {
    const cd = double ? 0.66 : 0.5;
    const cz = double ? 0 : zc + 0.22;
    p.b.box(W + 0.04, 0.05, depth + 0.02, 0, 0, mid, '#5c1120', 0.02);
    p.m.box(W + 0.07, 0.035, depth + 0.05, 0, 0.05, mid, GOLD, 0.012);
    p.b.box(W + 0.04, 0.06, cd, 0, H, cz, VELVET, 0.02);
    p.m.box(W + 0.09, 0.04, cd + 0.05, 0, H + 0.012, cz, GOLD, 0.014);
    p.g.box(W, 0.018, cd - 0.03, 0, H - 0.016, cz, '#ffd75e', 0, undefined, '');
    const zs = double ? [db - 0.06, -db + 0.06] : [zc + db - 0.05];
    goldPosts(p, [-W / 2 + 0.03, W / 2 - 0.03], zs, H + 0.06);
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) p.m.box(0.05, H, 0.07, x, 0.05, zc, GOLD, 0.012);
    sign(p, 4, head, W, H + 0.12, double ? 0 : zc + 0.1, 0.27);
    crown(p.m, p.g, H + 0.12 + 0.27 + 0.4, 0.95, double ? 0 : zc + 0.1);
    top = H + 1.05;
  }
  return top;
}

function endcap(p: Parts, L: Level, variant: number): number {
  const W = 0.86;
  const H = [1.16, 1.42, 1.5, 1.56][L - 1];
  const s = STYLE[L];
  const side = L === 1 ? '#d7dcd9' : L === 2 ? '#d29a5b' : L === 3 ? '#17554a' : VELVET;
  p.b.box(W, 0.12, 0.72, 0, 0, 0, s.base, 0.015);
  p.b.box(W - 0.04, H, 0.05, 0, 0.1, -0.31, side, 0, undefined, 'b');
  for (const x of [-W / 2 + 0.025, W / 2 - 0.025]) {
    p.b.box(0.05, H, 0.62, x, 0.1, -0.03, side, 0.02);
    if (L === 3) p.m.box(0.058, H, 0.03, x, 0.1, 0.28, GOLD_SOFT, 0.008);
  }
  const names = SETS[(variant + 1) % 3];
  shelfSide(p, W - 0.05, H, -0.28, 0.58, 0.5, L, names, L === 1 ? 3 : 4);
  const head: HeadId = (['清凉饮料', '日用百货', '休闲零食'] as const)[variant % 3];
  if (L === 1) return H + 0.1;
  if (L === 2) {
    p.b.box(W + 0.02, 0.05, 0.66, 0, H + 0.1, -0.03, '#d29a5b', 0.015);
    sign(p, 2, head, W * 1.1, H + 0.2, 0.05, 0.19);
    return H + 0.5;
  }
  if (L === 3) {
    p.b.box(W + 0.04, 0.06, 0.7, 0, H + 0.1, -0.03, '#0f4238', 0.02);
    p.m.box(W + 0.07, 0.028, 0.73, 0, H + 0.116, -0.03, GOLD_SOFT);
    p.g.box(W - 0.02, 0.016, 0.62, 0, H + 0.086, -0.03, '#ffdc8c', 0, undefined, '');
    sign(p, 3, head, W * 1.08, H + 0.24, 0.05, 0.19);
    return H + 0.55;
  }
  p.m.box(W + 0.05, 0.035, 0.77, 0, 0.05, 0, GOLD, 0.012);
  p.b.box(W + 0.02, 0.06, 0.7, 0, H + 0.1, -0.03, VELVET, 0.02);
  p.m.box(W + 0.07, 0.04, 0.74, 0, H + 0.112, -0.03, GOLD, 0.014);
  goldPosts(p, [-W / 2 + 0.03, W / 2 - 0.03], [0.3], H + 0.14);
  sign(p, 4, head, W * 1.02, H + 0.22, 0.05, 0.19);
  crown(p.m, p.g, H + 0.68, 0.8, 0.05);
  return H + 0.95;
}

function promo(p: Parts, L: Level, variant: number): number {
  const id: GoodId = (['can1', 'can2', 'can3'] as const)[variant % 3];
  const good = GOODS[id];
  let y = 0.12;
  if (L === 1) {
    // 木托盘
    for (const z of [-0.3, 0, 0.3]) p.b.box(0.78, 0.05, 0.12, 0, 0.06, z, '#c9a678');
    for (const x of [-0.3, 0, 0.3]) p.b.box(0.1, 0.06, 0.74, x, 0, 0, '#b08d5e');
  } else if (L === 2) {
    p.b.box(0.84, 0.16, 0.84, 0, 0, 0, '#ef5a4c', 0.03);
    p.b.box(0.8, 0.03, 0.8, 0, 0.16, 0, '#fff0cf', 0.01);
    y = 0.19;
  } else {
    const c1 = L === 3 ? '#17554a' : VELVET;
    const lathe = (g: Geo, pr: [number, number, string][]) => g.lathe(pr, 0, 0, 0, 20);
    lathe(p.b, [[0.45, 0, c1], [0.45, 0.16, c1], [0, 0.16, c1]]);
    lathe(p.m, [[0.462, 0.1, L === 3 ? GOLD_SOFT : GOLD], [0.462, 0.17, L === 3 ? GOLD_SOFT : GOLD], [0.4, 0.172, L === 3 ? GOLD_SOFT : GOLD]]);
    lathe(p.g, [[0.468, 0.03, '#ffdc7a'], [0.468, 0.055, '#ffdc7a']]);
    y = 0.172;
  }
  const n0 = 5;
  const rows = L === 1 ? 3 : 5;
  const step = 0.16;
  for (let r = 0; r < rows; r++) {
    const n = n0 - r;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      // 塔心的罐子看不见，不画
      if (i > 0 && j > 0 && i < n - 1 && j < n - 1) continue;
      const x = (i - (n - 1) / 2) * step;
      const z = (j - (n - 1) / 2) * step;
      const yy = y + r * good.h * 1.18;
      p.goods.push({ order: r * 20 + p.rng.next() * 12, fn: (g) => g.at(x, yy, z, 0, () => good.draw(g, p.a, 0, 0, 0), 1.18) });
    }
  }
  const top = y + rows * good.h * 1.18;
  if (L === 1) return top;
  const poleY = top + 0.02;
  const pole = L === 2 ? p.b : p.m;
  pole.box(0.03, 0.34 + rows * 0.02, 0.03, 0, poleY - 0.05, 0, L === 2 ? '#e8e3d8' : L === 3 ? GOLD_SOFT : GOLD);
  const sy = poleY + 0.2;
  if (L >= 3) p.m.box(0.42, 0.52, 0.05, 0, sy - 0.03, 0, L === 3 ? GOLD_SOFT : GOLD, 0.02);
  p.b.box(0.345, 0.46, L >= 3 ? 0.066 : 0.03, 0, sy, 0, '#e4402f', 0, p.a.sale, 'b', p.a.sale);
  if (L === 4) {
    crown(p.m, p.g, sy + 0.5, 0.75);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      p.m.at(Math.sin(a) * 0.56, 0, Math.cos(a) * 0.56, 0, () => p.m.lathe([[0.06, 0, GOLD], [0.03, 0.05, GOLD], [0.025, 0.42, GOLD], [0.05, 0.45, GOLD]], 0, 0, 0, 8));
      p.g.ball(0.055, 0.055, 0.055, Math.sin(a) * 0.56, 0.5, Math.cos(a) * 0.56, '#fff0a8', 8, 6);
    }
  }
  return sy + (L === 4 ? 0.8 : 0.5);
}

function chiller(p: Parts, L: Level): number {
  const W = 1.92;
  const D = 0.84;
  const H = [1.62, 1.78, 1.84, 1.9][L - 1];
  const body = ['#eef2f2', '#2f3332', '#17554a', VELVET][L - 1];
  const trim = ['#d3dbdc', '#d29a5b', GOLD_SOFT, GOLD][L - 1];
  const tg = L >= 3 ? p.m : p.b;
  p.b.box(W, H, 0.06, 0, 0, -D / 2 + 0.03, body, 0, undefined, 'b');
  for (const x of [-W / 2 + 0.035, W / 2 - 0.035]) p.b.box(0.07, H, D - 0.02, x, 0, 0, body, 0.025);
  p.b.box(W, 0.2, D, 0, 0, 0, body, 0.025);
  p.b.box(W, 0.1, D, 0, H - 0.06, 0, body, 0.03);
  for (let i = 0; i < 4; i++) p.b.box(W - 0.34, 0.014, 0.01, 0, 0.05 + i * 0.032, D / 2, L === 1 ? '#aab5b8' : '#7e8a88');
  p.g.box(W - 0.13, H - 0.28, 0.02, 0, 0.2, -D / 2 + 0.07, L === 4 ? '#fff2c2' : '#d9f4fb');
  const names: GoodId[] = ['milk1', 'juice', 'can1', 'milk2', 'soda', 'tea', 'can3', 'grape'];
  const tiers = 4;
  const gap = (H - 0.3) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y = 0.22 + i * gap;
    p.b.box(W - 0.14, 0.02, 0.62, 0, y - 0.02, -0.02, '#d7eaf0', 0, undefined, 'k');
    p.b.box(W - 0.14, 0.05, 0.02, 0, y - 0.045, 0.295, L === 1 ? '#8fc6d2' : trim, 0, undefined, 'bk');
    stock(p, -W / 2 + 0.09, W / 2 - 0.09, y, 0.28, 0.5, gap - 0.04, names, L === 1 ? 0.94 : 1, 0);
  }
  // 门框：不画玻璃面，只留框和一条高光，手机上省一次透明绘制
  for (const sx of [-1, 1]) {
    const w = W / 2 - 0.05;
    const x = (sx * W) / 4;
    for (const y of [0.2, H - 0.13]) tg.box(w, 0.055, 0.045, x, y, D / 2 - 0.02, L === 1 ? '#ffffff' : trim, 0.01);
    for (const x2 of [x - w / 2 + 0.025, x + w / 2 - 0.025]) tg.box(0.05, H - 0.33, 0.045, x2, 0.2, D / 2 - 0.02, L === 1 ? '#ffffff' : trim, 0.01);
    p.b.box(0.035, 0.42, 0.05, sx * 0.09, 0.72, D / 2 + 0.03, L === 4 ? '#ffe08a' : '#8a9698', 0.012);
  }
  if (L === 1) {
    p.b.box(W - 0.2, 0.14, 0.05, 0, H - 0.1, D / 2 - 0.02, '#8fc6d2');
    return H;
  }
  sign(p, L, '冷藏鲜饮', W, H + 0.08, D / 2 - 0.12, 0.23);
  if (L === 3) {
    p.m.box(W + 0.04, 0.03, D + 0.03, 0, H + 0.02, 0, GOLD_SOFT);
    p.g.box(W, 0.016, D + 0.005, 0, H - 0.075, 0, '#ffdc8c');
  }
  if (L === 4) {
    p.m.box(W + 0.06, 0.04, D + 0.05, 0, H + 0.02, 0, GOLD, 0.014);
    p.m.box(W + 0.06, 0.04, D + 0.05, 0, 0.05, 0, GOLD, 0.014);
    goldPosts(p, [-W / 2 + 0.01, W / 2 - 0.01], [D / 2 - 0.02], H + 0.04);
    crown(p.m, p.g, H + 0.7, 0.95, D / 2 - 0.12);
    return H + 1;
  }
  return H + 0.42;
}

function checkout(p: Parts): number {
  const W = 1.92;
  p.b.box(W, 0.62, 0.74, 0, 0, -0.04, '#1f8f63', 0.03);
  p.b.box(W + 0.04, 0.07, 0.84, 0, 0.62, -0.02, '#fbf3df', 0.025);
  p.b.box(W - 0.02, 0.07, 0.76, 0, 0, -0.04, '#17554a', 0.01);
  p.b.box(W - 0.3, 0.05, 0.02, 0, 0.42, 0.335, '#ffe3a3');
  // 传送带
  p.b.box(0.95, 0.02, 0.42, -0.38, 0.69, 0.06, '#2f3a40');
  for (const [i, id] of (['milk1', 'chips1', 'can1'] as GoodId[]).entries()) GOODS[id].draw(p.b, p.a, -0.7 + i * 0.27, 0.71, 0.08);
  // 收银机
  p.b.box(0.26, 0.05, 0.26, 0.42, 0.69, -0.1, '#2f3332', 0.015);
  p.b.box(0.05, 0.2, 0.05, 0.42, 0.72, -0.14, '#2f3332');
  p.b.at(0.42, 0.92, -0.1, 0, () => p.b.box(0.42, 0.28, 0.05, 0, 0, 0, '#2f3332', 0.02), 1, -0.25);
  p.g.at(0.42, 0.92, -0.1, 0, () => p.g.quad([-0.17, 0.04, 0.032], [0.17, 0.04, 0.032], [0.17, 0.24, 0.032], [-0.17, 0.24, 0.032], '#8dffb5'), 1, -0.25);
  p.b.box(0.13, 0.09, 0.09, 0.72, 0.69, 0.12, '#3a4544', 0.02);
  // 号码灯
  p.b.box(0.03, 0.8, 0.03, 0.88, 0.65, -0.3, '#cfd6d2');
  p.g.ball(0.1, 0.1, 0.1, 0.88, 1.5, -0.3, '#7dffa6', 10, 7);
  return 1.6;
}

const models = new Map<string, FixtureModel>();

export function clearModels() {
  models.clear();
}

export function fixtureModel(a: Atlas, typeId: FixtureTypeId, level: Level, variant: number): FixtureModel {
  const key = `${typeId}/${level}/${variant}`;
  const hit = models.get(key);
  if (hit) return hit;
  const p: Parts = { b: new Geo(), m: new Geo(), g: new Geo(), goods: [], a, rng: createRng(hashString(key)) };
  let height = 1;
  if (typeId === 'double-gondola') height = gondola(p, level, variant, true);
  else if (typeId === 'single-wall') height = gondola(p, level, variant, false);
  else if (typeId === 'endcap') height = endcap(p, level, variant);
  else if (typeId === 'promo-display') height = promo(p, level, variant);
  else if (typeId === 'checkout') height = checkout(p);
  else height = chiller(p, level);
  const goods = new Geo();
  p.goods.sort((x, y) => x.order - y.order);
  for (const g of p.goods) g.fn(goods);
  const model: FixtureModel = {
    body: p.b.build(),
    metal: p.m.tris > 0 ? p.m.build() : null,
    glow: p.g.tris > 0 ? p.g.build() : null,
    goods: goods.tris > 0 ? goods.build() : null,
    goodsCount: goods.idx.length,
    height,
    top: new THREE.Vector3(0, height * 0.6, 0),
  };
  models.set(key, model);
  return model;
}
