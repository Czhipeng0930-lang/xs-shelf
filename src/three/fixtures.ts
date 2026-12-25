import * as THREE from 'three';
import { createRng, hashString, type Rng } from '../game/rng';
import type { FixtureTypeId } from '../game/types';
import type { Atlas, HeadId } from './atlas';
import { Geo } from './geo';
import { BULK, FRESH, FROZEN, GOODS, PRODUCE, SETS, type GoodId, type ProduceId } from './goods';

/**
 * 每件货架 = 架体 + 金属件 + 发光件 + 商品，四块几何体。
 * 等级越高，材质、轮廓、灯光都换：
 *  1 普通：灰白钢架，矮，没有招牌，货也少
 *  2 精品：木纹层板 + 黑立柱 + 奶油色灯箱
 *  3 旗舰：墨绿配金边 + 层板灯带 + 顶檐
 *  4 黄金：象牙白配整身金框 + 拱顶皇冠 + 发金光（光晕、光柱、星星在 fx 里）
 *  5 璀璨：靛紫底配会变色的白金框 + 头顶一颗转着的大钻石
 */
export type Look = 1 | 2 | 3 | 4 | 5;
export interface FixtureModel {
  body: THREE.BufferGeometry;
  metal: THREE.BufferGeometry | null;
  glow: THREE.BufferGeometry | null;
  goods: THREE.BufferGeometry | null;
  /** 货从满到空要画的三角形数，按“层”切好 */
  goodsCount: number;
  height: number;
  /** 顶上那颗钻石放哪儿、多大；只有第五级有，画面里单独转 */
  gem: { x: number; y: number; z: number; s: number } | null;
  /** 金属件用白金材质 */
  pearl: boolean;
  /** 商品掏空时露出来的位置，用于飞箱子落点 */
  top: THREE.Vector3;
}

export interface Parts {
  b: Geo;
  m: Geo;
  g: Geo;
  goods: { order: number; fn: (g: Geo) => void }[];
  a: Atlas;
  rng: Rng;
  gem: FixtureModel['gem'];
}

const GOLD = '#ffba1c';
const GOLD_DEEP = '#c9760a';
/** 黄金级的底色：深酒红衬着才显得出金 */
const VELVET = '#7d1a2c';
const GOLD_SOFT = '#dfa94a';
/** 三档贵气的配色：旗舰墨绿、黄金酒红、璀璨靛紫 */
export interface Pal {
  /** 金属边 */
  gold: string;
  deep: string;
  /** 大面底色 / 更深的一档 */
  cloth: string;
  dark: string;
  /** 灯珠、灯带 */
  bulb: string;
  bar: string;
}
const PAL4: Pal = { gold: GOLD, deep: GOLD_DEEP, cloth: VELVET, dark: '#5c1120', bulb: '#fff0a8', bar: '#ffd75e' };
export const PAL: Record<Look, Pal> = {
  1: PAL4,
  2: PAL4,
  3: { gold: GOLD_SOFT, deep: '#a9742a', cloth: '#17554a', dark: '#0c332b', bulb: '#ffe9b0', bar: '#ffdc8c' },
  4: PAL4,
  5: { gold: '#ffeec8', deep: '#c9b4ee', cloth: '#4a35b4', dark: '#2c1d78', bulb: '#e4fbff', bar: '#bff1ff' },
};
const LAMP = '#ffe9b0';

interface Style {
  frame: string;
  shelf: string;
  base: string;
  back: string;
}
const STYLE: Record<Look, Style> = {
  1: { frame: '#d9ddd6', shelf: '#eef1ec', base: '#5d6b66', back: '#e6eae5' },
  2: { frame: '#2f3332', shelf: '#d29a5b', base: '#2b2f2e', back: '#e6c79c' },
  3: { frame: '#17554a', shelf: '#1d5f52', base: '#0c332b', back: '#f3e2bd' },
  4: { frame: '#ffb51f', shelf: '#ffe7b4', base: '#5c1120', back: '#ffc95e' },
  5: { frame: '#ffeec8', shelf: '#f3ecff', base: '#2c1d78', back: '#d9ccff' },
};
/** 层板靠里的一侧、背板靠上的一截压暗一点，格子才有深度 */
const DIM: Record<Look, { shelf: string; hi: string; lo: string }> = {
  1: { shelf: '#b9c4bd', hi: '#c3ccc5', lo: '#f3f6f2' },
  2: { shelf: '#a8763f', hi: '#b58a58', lo: '#f2d6ad' },
  3: { shelf: '#124338', hi: '#c9b48a', lo: '#fff0cf' },
  4: { shelf: '#f0c06a', hi: '#ff9f1c', lo: '#ffe79a' },
  5: { shelf: '#b9a5ee', hi: '#8f78ec', lo: '#e2f6ff' },
};

const BIG = 1.3;

/** 在一层板上从左到右排货，后排先放（先保留），前排最后放（先卖掉） */
function stock(p: Parts, x0: number, x1: number, y: number, zFront: number, depth: number, hmax: number, names: GoodId[], fill: number, flip: number, big = BIG) {
  const { rng, a } = p;
  let ni = rng.int(names.length);
  let x = x0;
  let guard = 0;
  while (x < x1 - 0.1 && guard++ < 60) {
    const raw = GOODS[names[ni++ % names.length]];
    // 手机上要一眼认得出是什么，商品按格子高度尽量放大
    const sc = Math.min(big, hmax / raw.h);
    if (sc < 0.9) continue;
    const good = { w: raw.w * sc, h: raw.h * sc, d: raw.d * sc, stack: raw.stack };
    // 同一种货一排摆三到五个，远看才整齐
    const run = 3 + rng.int(3);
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
          // 前排先卖光，后排还在：货卖掉一半，架子看着也不空
          const order = (rows - 1 - r) * 34 + (1 - s) * 5 + rng.next() * 24;
          const one = (g: Geo) => g.at(cx, yy, z, 0, () => raw.draw(g, a, 0, 0, 0), sc);
          const draw = (g: Geo) => (flip ? g.at(0, 0, 0, Math.PI, () => one(g)) : one(g));
          p.goods.push({ order: s === 0 ? order : order + 8, fn: draw });
        }
      }
      x += good.w + 0.008;
    }
    x += 0.01;
  }
}

/** 一面层板：板 + 价签条 + 灯带 + 货 */
function shelfSide(p: Parts, W: number, H: number, zBack: number, dBase: number, dUp: number, L: Look, names: GoodId[], tiers: number, flip = 0) {
  const C = PAL[L];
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
      const X = W / 2 - 0.03;
      const front = L === 2 ? '#ffffff' : s.shelf;
      const deep = L === 2 ? '#b98f66' : DIM[L].shelf;
      p.b.shade([-X, y, zf], [X, y, zf], [X, y, zBack], [-X, y, zBack], front, front, deep, deep, L === 2 ? a.wood : undefined);
      // 每一格的背板：上暗下亮；旗舰、黄金的背板自己发光
      const top = y + gap - 0.03;
      const g = L >= 4 ? p.g : p.b;
      g.shade([-X, y, zBack + 0.004], [X, y, zBack + 0.004], [X, top, zBack + 0.004], [-X, top, zBack + 0.004], DIM[L].lo, DIM[L].lo, DIM[L].hi, DIM[L].hi);
      // 价签条：正面贴图，上沿一条亮边
      const h = L === 1 ? 0.075 : 0.085;
      p.b.box(W - 0.05, h, 0.03, 0, y - h + 0.012, zf + 0.006, L === 1 ? '#2fa876' : L === 2 ? '#2b2f2e' : L === 3 ? '#e2b661' : C.gold, 0, a.strip[L - 1], 'k');
      if (i > 0) for (const sx of [-1, 1]) p.b.box(0.02, 0.07, d * 0.9, sx * (W / 2 - 0.04), y - 0.08, zBack + d * 0.45, s.frame);
    });
    if (L >= 2 && i > 0) {
      go(p.g, () => p.g.box(W - 0.12, 0.018, 0.022, 0, y - 0.045, zf - 0.03, L >= 4 ? C.bar : LAMP));
    }
    if (L >= 4) go(p.m, () => p.m.box(W - 0.02, 0.022, 0.05, 0, y - 0.002, zf + 0.004, C.gold, 0.006));
    stock(p, -W / 2 + 0.05, W / 2 - 0.05, y + 0.002, zf - 0.005, d - 0.04, gap - 0.05, names, L === 1 ? 0.94 : 1, flip);
  }
}

/** 头顶的标志：黄金是皇冠，璀璨是白金底托加一颗大钻石 */
export function crown(p: Parts, L: Look, y: number, s: number, z = 0, x = 0) {
  const { m, g } = p;
  if (L === 5) {
    m.at(x, y, z, 0, () => {
      m.lathe([[0.17, 0, '#ffeec8'], [0.22, 0.05, '#ffeec8'], [0.15, 0.06, '#c9b4ee']], 0, 0, 0, 12);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        m.at(Math.sin(a) * 0.2, 0.04, Math.cos(a) * 0.2, a, () => m.lathe([[0.045, 0, '#ffeec8'], [0.008, 0.15, '#ffeec8']], 0, 0, 0, 4), 1, 0.3);
      }
    }, s);
    p.gem = { x, y: y + 0.34 * s, z, s: s * 1.12 };
    return;
  }
  m.at(x, y, z, 0, () => {
    m.lathe([[0.2, 0, GOLD], [0.21, 0.07, GOLD], [0.18, 0.075, GOLD_DEEP]], 0, 0, 0, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cx = Math.sin(a) * 0.195;
      const cz = Math.cos(a) * 0.195;
      m.at(cx, 0.05, cz, a, () => m.lathe([[0.062, 0, GOLD], [0.012, 0.17, GOLD]], 0, 0, 0, 5));
    }
  }, s);
  g.at(x, y, z, 0, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.ball(0.034, 0.034, 0.034, Math.sin(a) * 0.195, 0.235, Math.cos(a) * 0.195, '#fff3b8', 7, 5);
    }
    g.ball(0.1, 0.08, 0.1, 0, 0.08, 0, '#ff5a4a', 8, 5, 0, 0.5);
  }, s);
}

/** 灯箱招牌，前后两面都有字 */
function sign(p: Parts, L: Look, head: HeadId, W: number, y: number, z: number, h = 0.25) {
  const C = PAL[L];
  const uv = p.a.head(head, L);
  if (L === 2) {
    for (const x of [-W * 0.32, W * 0.32]) p.b.box(0.035, 0.1, 0.035, x, y - 0.07, z, '#2f3332');
    p.b.box(W * 0.84, h + 0.05, 0.08, 0, y, z, '#2f3332', 0.02);
    p.b.box(W * 0.8, h, 0.1, 0, y + 0.025, z, '#fff0cf', 0, uv, 'b', uv);
  } else if (L === 3) {
    for (const x of [-W * 0.32, W * 0.32]) p.m.box(0.035, 0.1, 0.035, x, y - 0.07, z, GOLD_SOFT);
    p.m.box(W * 0.88, h + 0.07, 0.085, 0, y, z, GOLD_SOFT, 0.025);
    p.b.box(W * 0.82, h, 0.105, 0, y + 0.035, z, '#17554a', 0, uv, 'b', uv);
  } else if (L >= 4) {
    // 拱形金招牌
    p.m.box(W * 0.94, h + 0.1, 0.1, 0, y - 0.02, z, C.gold, 0.035);
    p.m.at(0, y + h + 0.06, z, 0, () => {
      const R = Math.max(0.25, W * 0.2);
      p.m.lathe([[0, -0.045, C.deep], [R, -0.045, C.gold], [R, 0.045, C.gold], [0, 0.045, C.gold]], 0, 0, 0, 22);
    }, 1, Math.PI / 2);
    p.b.box(W * 0.86, h, 0.125, 0, y + 0.03, z, C.cloth, 0, uv, 'b', uv);
    p.g.box(W * 0.9, 0.022, 0.12, 0, y + h + 0.045, z, C.bar);
    for (const s of [1, -1]) p.m.at(0, y + h + 0.17, z + s * 0.055, s < 0 ? Math.PI : 0, () => p.m.star(0.13, 0.058, 0.045, L === 5 ? '#ffeec8' : '#ffd34d'));
  }
}

function goldPosts(p: Parts, L: Look, xs: number[], zs: number[], H: number) {
  const C = PAL[L];
  for (const x of xs) for (const z of zs) {
    p.m.lathe([[0.052, 0, C.gold], [0.052, 0.05, C.gold], [0.034, 0.08, C.gold], [0.034, H - 0.04, C.gold], [0.056, H, C.gold], [0.056, H + 0.04, C.gold], [0, H + 0.04, C.gold]], x, 0, z, 8);
    p.g.ball(0.055, 0.055, 0.055, x, H + 0.095, z, C.bulb, 8, 6);
  }
}

function gondola(p: Parts, L: Look, variant: number, double: boolean): number {
  const C = PAL[L];
  const W = 1.92;
  const s = STYLE[L];
  const H = [1.24, 1.58, 1.64, 1.7][Math.min(3, L - 1)] + (double ? 0 : [0, 0.3, 0.3, 0.3][Math.min(3, L - 1)]);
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
  } else if (L >= 4) {
    const cd = double ? 0.66 : 0.5;
    const cz = double ? 0 : zc + 0.22;
    p.b.box(W + 0.04, 0.05, depth + 0.02, 0, 0, mid, C.dark, 0.02);
    p.m.box(W + 0.07, 0.035, depth + 0.05, 0, 0.05, mid, C.gold, 0.012);
    p.b.box(W + 0.04, 0.06, cd, 0, H, cz, C.cloth, 0.02);
    p.m.box(W + 0.09, 0.04, cd + 0.05, 0, H + 0.012, cz, C.gold, 0.014);
    p.g.box(W, 0.018, cd - 0.03, 0, H - 0.016, cz, C.bar, 0, undefined, '');
    const zs = double ? [db - 0.06, -db + 0.06] : [zc + db - 0.05];
    goldPosts(p, L, [-W / 2 + 0.03, W / 2 - 0.03], zs, H + 0.06);
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) p.m.box(0.05, H, 0.07, x, 0.05, zc, C.gold, 0.012);
    sign(p, L, head, W, H + 0.12, double ? 0 : zc + 0.1, 0.27);
    crown(p, L, H + 0.12 + 0.27 + 0.4, 0.95, double ? 0 : zc + 0.1);
    top = H + 1.05;
  }
  return top;
}

function endcap(p: Parts, L: Look, variant: number): number {
  const C = PAL[L];
  const W = 0.86;
  const H = [1.16, 1.42, 1.5, 1.56][Math.min(3, L - 1)];
  const s = STYLE[L];
  const side = L === 1 ? '#d7dcd9' : L === 2 ? '#d29a5b' : L === 3 ? '#17554a' : C.cloth;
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
  p.m.box(W + 0.05, 0.035, 0.77, 0, 0.05, 0, C.gold, 0.012);
  p.b.box(W + 0.02, 0.06, 0.7, 0, H + 0.1, -0.03, C.cloth, 0.02);
  p.m.box(W + 0.07, 0.04, 0.74, 0, H + 0.112, -0.03, C.gold, 0.014);
  goldPosts(p, L, [-W / 2 + 0.03, W / 2 - 0.03], [0.3], H + 0.14);
  sign(p, L, head, W * 1.02, H + 0.22, 0.05, 0.19);
  crown(p, L, H + 0.68, 0.8, 0.05);
  return H + 0.95;
}

function promo(p: Parts, L: Look, variant: number): number {
  const C = PAL[L];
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
    const c1 = L === 3 ? '#17554a' : C.cloth;
    const lathe = (g: Geo, pr: [number, number, string][]) => g.lathe(pr, 0, 0, 0, 20);
    lathe(p.b, [[0.45, 0, c1], [0.45, 0.16, c1], [0, 0.16, c1]]);
    lathe(p.m, [[0.462, 0.1, C.gold], [0.462, 0.17, C.gold], [0.4, 0.172, C.gold]]);
    lathe(p.g, [[0.468, 0.03, C.bar], [0.468, 0.055, C.bar]]);
    y = 0.172;
  }
  const n0 = 5;
  const rows = L === 1 ? 3 : 5;
  const step = 0.16;
  for (let r = 0; r < rows; r++) {
    const n = n0 - r;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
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
  pole.box(0.03, 0.34 + rows * 0.02, 0.03, 0, poleY - 0.05, 0, L === 2 ? '#e8e3d8' : C.gold);
  const sy = poleY + 0.2;
  if (L >= 3) p.m.box(0.42, 0.52, 0.05, 0, sy - 0.03, 0, C.gold, 0.02);
  p.b.box(0.345, 0.46, L >= 3 ? 0.066 : 0.03, 0, sy, 0, '#e4402f', 0, p.a.sale, 'b', p.a.sale);
  if (L >= 4) {
    crown(p, L, sy + 0.5, 0.75);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      p.m.at(Math.sin(a) * 0.56, 0, Math.cos(a) * 0.56, 0, () => p.m.lathe([[0.06, 0, C.gold], [0.03, 0.05, C.gold], [0.025, 0.42, C.gold], [0.05, 0.45, C.gold]], 0, 0, 0, 8));
      p.g.ball(0.055, 0.055, 0.055, Math.sin(a) * 0.56, 0.5, Math.cos(a) * 0.56, C.bulb, 8, 6);
    }
  }
  return sy + (L >= 4 ? 0.8 : 0.5);
}

function chiller(p: Parts, L: Look): number {
  const C = PAL[L];
  const W = 1.92;
  const D = 0.84;
  const H = [1.62, 1.78, 1.84, 1.9][Math.min(3, L - 1)];
  const body = ['#eef2f2', '#2f3332', '#17554a', C.cloth][Math.min(3, L - 1)];
  const trim = ['#d3dbdc', '#d29a5b', GOLD_SOFT, C.gold][Math.min(3, L - 1)];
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
    p.b.box(0.035, 0.42, 0.05, sx * 0.09, 0.72, D / 2 + 0.03, L >= 4 ? C.gold : '#8a9698', 0.012);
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
  if (L >= 4) {
    p.m.box(W + 0.06, 0.04, D + 0.05, 0, H + 0.02, 0, C.gold, 0.014);
    p.m.box(W + 0.06, 0.04, D + 0.05, 0, 0.05, 0, C.gold, 0.014);
    goldPosts(p, L, [-W / 2 + 0.01, W / 2 - 0.01], [D / 2 - 0.02], H + 0.04);
    crown(p, L, H + 0.7, 0.95, D / 2 - 0.12);
    return H + 1;
  }
  return H + 0.42;
}

/** 仓储架：三格长，粗横梁、整箱整袋的大货 */
function warehouse(p: Parts, L: Look, variant: number): number {
  const C = PAL[L];
  const W = 2.92;
  const D = 0.82;
  const H = [1.5, 1.72, 1.8, 1.86][Math.min(3, L - 1)];
  const post = ['#2f68b8', '#2f3332', '#17554a', C.gold][Math.min(3, L - 1)];
  const beam = ['#f08326', '#2b2f2e', GOLD_SOFT, C.gold][Math.min(3, L - 1)];
  const deck = ['#d8c3a0', '#d29a5b', '#1d5f52', L === 5 ? '#f3ecff' : '#ffe7b4'][Math.min(3, L - 1)];
  const pg = L >= 4 ? p.m : p.b;
  const bg = L >= 3 ? p.m : p.b;
  for (const x of [-W / 2 + 0.05, 0, W / 2 - 0.05]) {
    for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) {
      pg.box(0.085, H + 0.06, 0.085, x, 0, z, post, 0.015);
      p.b.box(0.15, 0.03, 0.15, x, 0, z, L >= 4 ? C.dark : '#39424a');
    }
    // 侧面斜撑：一眼看得出是重型架
    if (x !== 0) for (let i = 0; i < 3; i++) {
      const y = 0.2 + i * ((H - 0.3) / 3);
      p.b.at(x, y + 0.2, 0, 0, () => p.b.box(0.03, 0.82, 0.035, 0, -0.41, 0, L >= 4 ? C.deep : post), 1, i % 2 ? 0.95 : -0.95);
    }
  }
  if (L >= 4) {
    const z = -D / 2 + 0.045;
    const x = W / 2 - 0.06;
    for (let i = 0; i < 3; i++) {
      const y = 0.14 + (i * (H - 0.16)) / 3;
      const t = y + (H - 0.16) / 3;
      p.g.shade([-x, y, z], [x, y, z], [x, t, z], [-x, t, z], DIM[4].lo, DIM[4].lo, DIM[4].hi, DIM[4].hi);
    }
  }
  if (L >= 2) p.b.box(W - 0.1, H - 0.15, 0.025, 0, 0.12, -D / 2 + 0.03, L === 2 ? '#e6c79c' : L === 3 ? '#f3e2bd' : L === 4 ? '#8d2133' : '#5b46c8', 0, L === 2 ? p.a.wood : undefined);
  const tiers = 3;
  const gap = (H - 0.16) / tiers;
  for (let i = 0; i < tiers; i++) {
    const y = 0.16 + i * gap;
    if (L === 2) p.b.quad([-W / 2 + 0.06, y, D / 2 - 0.04], [W / 2 - 0.06, y, D / 2 - 0.04], [W / 2 - 0.06, y, -D / 2 + 0.05], [-W / 2 + 0.06, y, -D / 2 + 0.05], '#ffffff', p.a.wood);
    else p.b.box(W - 0.12, 0.025, D - 0.1, 0, y - 0.025, 0, deck);
    bg.box(W - 0.08, 0.1, 0.05, 0, y - 0.1, D / 2 - 0.03, beam, 0.012);
    for (const s of [-1, 1]) p.b.box(1.1, 0.075, 0.03, s * 0.72, y - 0.088, D / 2 - 0.01, '#ffffff', 0, p.a.strip[L - 1], 'bk');
    if (L >= 2 && i > 0) p.g.box(W - 0.2, 0.018, 0.022, 0, y - 0.125, D / 2 - 0.08, L >= 4 ? C.bar : LAMP);
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -W / 2 + 0.11 : 0.06;
      stock(p, x0, x0 + W / 2 - 0.17, y + 0.002, D / 2 - 0.07, D - 0.16, gap - 0.12, BULK[variant % 2], L === 1 ? 0.95 : 1, 0, 1.35);
    }
  }
  if (L === 1) {
    for (const z of [-D / 2 + 0.05, D / 2 - 0.05]) p.b.box(W - 0.08, 0.06, 0.05, 0, H - 0.02, z, beam, 0.01);
    return H + 0.1;
  }
  if (L === 2) {
    p.b.box(W + 0.02, 0.06, D * 0.7, 0, H + 0.04, -0.08, '#d29a5b', 0.015);
    sign(p, 2, '量贩仓储', 2, H + 0.18, 0.1, 0.27);
    return H + 0.5;
  }
  if (L === 3) {
    p.b.box(W + 0.06, 0.07, D * 0.8, 0, H + 0.04, -0.05, '#0f4238', 0.02);
    p.m.box(W + 0.09, 0.03, D * 0.8 + 0.03, 0, H + 0.06, -0.05, GOLD_SOFT);
    p.g.box(W, 0.016, D * 0.78, 0, H + 0.025, -0.05, '#ffdc8c', 0, undefined, '');
    sign(p, 3, '量贩仓储', 2, H + 0.2, 0.1, 0.27);
    return H + 0.58;
  }
  p.b.box(W + 0.04, 0.07, D * 0.86, 0, H + 0.04, -0.03, C.cloth, 0.02);
  p.m.box(W + 0.09, 0.045, D * 0.86 + 0.05, 0, H + 0.055, -0.03, C.gold, 0.014);
  p.g.box(W, 0.018, D * 0.84, 0, H + 0.022, -0.03, C.bar, 0, undefined, '');
  for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) p.g.ball(0.07, 0.07, 0.07, x, H + 0.2, D / 2 - 0.08, C.bulb, 8, 6);
  sign(p, L, '量贩仓储', 2, H + 0.18, 0.1, 0.29);
  crown(p, L, H + 0.87, 1.05, 0.1);
  return H + 1.12;
}

/** 卧式冰柜：矮柜敞口，冻品标签朝上，从高处看一目了然 */
function freezer(p: Parts, L: Look, variant: number): number {
  const C = PAL[L];
  const W = 1.92;
  const D = 0.9;
  const H = 0.62;
  const body = ['#f4f7f7', '#2f3332', '#17554a', C.cloth][Math.min(3, L - 1)];
  const band = ['#3f9fd8', '#d29a5b', GOLD_SOFT, C.gold][Math.min(3, L - 1)];
  const mg = L >= 3 ? p.m : p.b;
  p.b.box(W - 0.1, 0.1, D - 0.1, 0, 0, 0, '#39424a');
  // 四面柜壁，中间是空的
  for (const s of [-1, 1]) {
    p.b.box(W, H - 0.08, 0.09, 0, 0.08, s * (D / 2 - 0.045), body, 0.03, undefined, 'b');
    p.b.box(0.09, H - 0.08, D - 0.1, s * (W / 2 - 0.045), 0.08, 0, body, 0.03, undefined, 'b');
    mg.box(W + 0.02, 0.075, 0.012, 0, 0.26, s * (D / 2 + 0.002), band);
    mg.box(W + 0.03, 0.05, 0.12, 0, H - 0.01, s * (D / 2 - 0.05), L === 1 ? '#c9d6da' : band, 0.018);
    mg.box(0.12, 0.05, D - 0.1, s * (W / 2 - 0.05), H - 0.01, 0, L === 1 ? '#c9d6da' : band, 0.018);
    p.g.box(W - 0.2, 0.03, 0.012, 0, H - 0.07, s * (D / 2 - 0.095), L === 4 ? '#fff2c2' : '#d9f4fb', 0, undefined, '');
    for (let i = 0; i < 5; i++) p.b.box(0.24, 0.012, 0.01, -W / 2 + 0.3, 0.13 + i * 0.022, s * (D / 2), L === 1 ? '#aab5b8' : '#7e8a88');
  }
  // 柜底一层霜
  p.b.box(W - 0.18, 0.02, D - 0.18, 0, 0.3, 0, '#e6f6fc');
  p.b.box(0.03, 0.24, D - 0.18, 0, 0.32, 0, '#c4dce6');
  const names = FROZEN[variant % 2];
  const cols = 6;
  const cw = (W - 0.24) / cols;
  for (const s of [1, -1]) for (let i = 0; i < cols; i++) for (let k = 0; k < 3; k++) {
    const id = names[(Math.floor(i / 2) + (s < 0 ? 1 : 0)) % names.length];
    const good = GOODS[id];
    const sc = Math.min(1.25, (cw - 0.02) / good.w);
    const x = (i - (cols - 1) / 2) * cw + (i < cols / 2 ? -0.015 : 0.015);
    const y = 0.33 + k * 0.095;
    const draw = (g: Geo) => g.at(x, y, 0.185, 0, () => good.draw(g, p.a, 0, 0, 0), sc, 0.22);
    p.goods.push({ order: k * 12 + p.rng.next() * 10, fn: (g) => (s < 0 ? g.at(0, 0, 0, Math.PI, () => draw(g)) : draw(g)) });
  }
  if (L === 1) return H + 0.12;
  // 中间的龙门架只留细杆和招牌，不挡冻品
  const top = [0, 1.02, 1.08, 1.12][Math.min(3, L - 1)];
  for (const s of [-1, 1]) mg.box(0.045, top - H + 0.06, 0.045, s * (W / 2 - 0.09), H, 0, L === 2 ? '#2f3332' : band, 0.01);
  if (L === 2) {
    sign(p, 2, '冰爽冻品', W * 0.98, top, 0, 0.22);
    return top + 0.34;
  }
  if (L === 3) {
    mg.box(W - 0.1, 0.04, 0.05, 0, top - 0.02, 0, GOLD_SOFT, 0.01);
    p.g.box(W - 0.24, 0.02, 0.06, 0, top - 0.045, 0, '#d9f4fb', 0, undefined, '');
    sign(p, 3, '冰爽冻品', W, top + 0.05, 0, 0.22);
    return top + 0.44;
  }
  p.m.box(W + 0.05, 0.04, D + 0.05, 0, 0.09, 0, C.gold, 0.012);
  for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) for (const z of [-D / 2 + 0.03, D / 2 - 0.03]) {
    p.m.lathe([[0.05, 0, C.gold], [0.035, 0.06, C.gold], [0.035, H + 0.08, C.gold], [0.055, H + 0.12, C.gold], [0, H + 0.12, C.gold]], x, 0, z, 8);
    p.g.ball(0.055, 0.055, 0.055, x, H + 0.17, z, C.bulb, 8, 6);
  }
  p.m.box(W - 0.1, 0.045, 0.06, 0, top - 0.02, 0, C.gold, 0.012);
  p.g.box(W - 0.24, 0.02, 0.07, 0, top - 0.05, 0, C.bar, 0, undefined, '');
  sign(p, L, '冰爽冻品', W * 0.98, top + 0.06, 0, 0.24);
  crown(p, L, top + 0.7, 0.9);
  return top + 0.95;
}

/** 一只斜放的果蔬箱，朝 +z */
function crate(p: Parts, L: Look, x: number, y: number, z: number, w: number, d: number, tilt: number, id: ProduceId, order: number, back: boolean) {
  const C = PAL[L];
  const wood = ['#c99a5f', '#d29a5b', '#17554a', C.cloth][Math.min(3, L - 1)];
  const rim = C.gold;
  const it = PRODUCE[id];
  const place = (g: Geo, fn: () => void) => (back ? g.at(0, 0, 0, Math.PI, () => g.at(x, y, z, 0, fn, 1, tilt)) : g.at(x, y, z, 0, fn, 1, tilt));
  place(p.b, () => {
    p.b.box(w, 0.03, d, 0, 0, 0, '#8f6236');
    for (const s of [-1, 1]) {
      p.b.box(w, 0.13, 0.03, 0, 0, s * (d / 2 - 0.015), wood, 0.008);
      p.b.box(0.03, 0.13, d - 0.04, s * (w / 2 - 0.015), 0, 0, wood, 0.008);
    }
    p.b.box(Math.min(0.5, w * 0.62), 0.085, 0.02, 0, 0.02, d / 2 + 0.008, L === 1 ? '#5a9a35' : '#fff6e0', 0, p.a.strip[L - 1], 'bk');
  });
  if (L >= 3) place(p.m, () => p.m.box(w + 0.015, 0.025, 0.04, 0, 0.125, d / 2 - 0.015, rim, 0.008));
  const step = it.r * 1.86;
  const nx = Math.max(1, Math.floor((w - 0.05) / step));
  const nz = Math.max(1, Math.floor((d - 0.05) / step));
  for (let layer = 0; layer < 2; layer++) {
    const ax = nx - layer;
    const az = nz - layer;
    for (let i = 0; i < ax; i++) for (let j = 0; j < az; j++) {
      const k = p.rng.next() * 6;
      const px = (i - (ax - 1) / 2) * step + (p.rng.next() - 0.5) * 0.02;
      const pz = (j - (az - 1) / 2) * step + (p.rng.next() - 0.5) * 0.02;
      const py = 0.03 + it.r + layer * it.r * 1.25;
      p.goods.push({ order: order + layer * 20 + p.rng.next() * 14, fn: (g) => place(g, () => it.draw(g, px, py, pz, k)) });
    }
  }
}

/** 生鲜木架：2×2 的阶梯果蔬台，四面都能拿 */
function produce(p: Parts, L: Look, variant: number): number {
  const C = PAL[L];
  const S = 1.9;
  const set = FRESH[variant % 2];
  const body = ['#b98455', '#a5713f', '#17554a', C.cloth][Math.min(3, L - 1)];
  const dark = ['#8f6236', '#2f3332', '#0c332b', C.dark][Math.min(3, L - 1)];
  const trim = C.gold;
  p.b.box(S - 0.1, 0.1, S - 0.1, 0, 0, 0, dark, 0.02);
  p.b.box(S - 0.16, 0.34, S - 0.16, 0, 0.1, 0, body, 0.02);
  if (L <= 2) for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
    p.b.box(0.02, 0.32, 0.015, (i - 3) * 0.25, 0.11, s * (S / 2 - 0.078), dark);
    p.b.box(0.015, 0.32, 0.02, s * (S / 2 - 0.078), 0.11, (i - 3) * 0.25, dark);
  }
  p.b.box(S - 0.3, 0.42, 0.56, 0, 0.4, 0, body, 0.02);
  if (L >= 3) {
    p.m.box(S - 0.06, 0.035, S - 0.06, 0, 0.1, 0, trim, 0.012);
    p.m.box(S - 0.1, 0.03, S - 0.1, 0, 0.4, 0, trim, 0.01);
    p.g.box(S - 0.09, 0.016, S - 0.09, 0, 0.38, 0, L >= 4 ? C.bar : '#ffdc8c', 0, undefined, '');
  }
  const w = S / 2 - 0.06;
  for (const back of [false, true]) for (const s of [-1, 1]) {
    const id = set[(back ? 2 : 0) + (s < 0 ? 0 : 1)];
    crate(p, L, s * (S / 4 - 0.005), 0.46, 0.61, w, 0.6, 0.3, id, (s < 0 ? 4 : 0) + (back ? 0 : 3), back);
  }
  for (const s of [-1, 1]) crate(p, L, s * (S / 4 - 0.03), 0.82, 0, w - 0.06, 0.52, 0, set[s < 0 ? 4 : 5], 18, false);
  if (L === 1) {
    // 一根木桩插块小价牌
    p.b.box(0.04, 0.62, 0.04, 0, 0.82, 0, '#8f6236');
    p.b.box(0.62, 0.2, 0.04, 0, 1.36, 0, '#5a9a35', 0, p.a.fruitSign, 'b', p.a.fruitSign);
    return 1.56;
  }
  const top = 1.5;
  const pole = L === 2 ? p.b : p.m;
  for (const s of [-1, 1]) pole.box(0.05, top - 0.8, 0.05, s * (S / 2 - 0.14), 0.82, 0, L === 2 ? '#2f3332' : trim, 0.012);
  if (L === 2) {
    // 暖光吊灯
    for (const s of [-1, 1]) {
      p.b.lathe([[0.02, 0.1, '#2f3332'], [0.12, 0, '#2f3332'], [0.11, 0, '#ffe9b0']], s * 0.42, top - 0.12, 0.02, 10);
      p.g.ball(0.06, 0.045, 0.06, s * 0.42, top - 0.125, 0.02, LAMP, 8, 5);
    }
    sign(p, 2, '生鲜果蔬', S * 0.98, top, 0, 0.26);
    return top + 0.4;
  }
  if (L === 3) {
    p.g.box(S - 0.3, 0.02, 0.07, 0, top - 0.04, 0, '#ffdc8c', 0, undefined, '');
    sign(p, 3, '生鲜果蔬', S, top, 0, 0.27);
    for (const x of [-1, 1]) for (const z of [-1, 1]) {
      p.m.lathe([[0.04, 0, GOLD_SOFT], [0.028, 0.05, GOLD_SOFT], [0.028, 0.86, GOLD_SOFT]], x * (S / 2 - 0.03), 0, z * (S / 2 - 0.03), 7);
      p.g.ball(0.07, 0.07, 0.07, x * (S / 2 - 0.03), 0.92, z * (S / 2 - 0.03), LAMP, 8, 6);
    }
    return top + 0.42;
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    p.m.lathe([[0.062, 0, C.gold], [0.062, 0.06, C.gold], [0.038, 0.1, C.gold], [0.038, 0.92, C.gold], [0.064, 0.98, C.gold], [0, 0.98, C.gold]], x * (S / 2 - 0.03), 0, z * (S / 2 - 0.03), 8);
    p.g.ball(0.075, 0.075, 0.075, x * (S / 2 - 0.03), 1.05, z * (S / 2 - 0.03), C.bulb, 9, 7);
  }
  // 金链子把四角围起来，留够拿货的空
  for (const s of [-1, 1]) {
    p.m.box(S - 0.1, 0.022, 0.022, 0, 0.3, s * (S / 2 - 0.02), C.gold);
    p.m.box(0.022, 0.022, S - 0.1, s * (S / 2 - 0.02), 0.3, 0, C.gold);
  }
  p.g.box(S - 0.3, 0.022, 0.08, 0, top - 0.04, 0, C.bar, 0, undefined, '');
  sign(p, L, '生鲜果蔬', S * 0.98, top, 0, 0.3);
  crown(p, L, top + 0.72, 1.05);
  return top + 0.98;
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

/** 按 key 缓存：第一次用到才画，画完四块几何体留着反复用 */
export function assemble(a: Atlas, key: string, L: Look, paint: (p: Parts) => number): FixtureModel {
  const hit = models.get(key);
  if (hit) return hit;
  const p: Parts = { b: new Geo(), m: new Geo(), g: new Geo(), goods: [], a, rng: createRng(hashString(key)), gem: null };
  const height = paint(p);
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
    gem: p.gem,
    pearl: L === 5,
    top: new THREE.Vector3(0, height * 0.6, 0),
  };
  models.set(key, model);
  return model;
}

export function fixtureModel(a: Atlas, typeId: FixtureTypeId, level: Look, variant: number): FixtureModel {
  return assemble(a, `${typeId}/${level}/${variant}`, level, (p) => {
    if (typeId === 'double-gondola') return gondola(p, level, variant, true);
    if (typeId === 'single-wall') return gondola(p, level, variant, false);
    if (typeId === 'endcap') return endcap(p, level, variant);
    if (typeId === 'promo-display') return promo(p, level, variant);
    if (typeId === 'checkout') return checkout(p);
    if (typeId === 'warehouse-rack') return warehouse(p, level, variant);
    if (typeId === 'island-freezer') return freezer(p, level, variant);
    if (typeId === 'wood-display') return produce(p, level, variant);
    return chiller(p, level);
  });
}
