import * as THREE from 'three';
import { createRng, hashString, type Rng } from '../game/rng';
import type { KindId } from '../game/kinds';
import type { FixtureTypeId } from '../game/types';
import type { Atlas, HeadId } from './atlas';
import { Geo } from './geo';
import { BULK, FRESH, FROZEN, GOODS, PRODUCE, SETS, type GoodId, type ProduceId } from './goods';
import { TONES } from './tones';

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
  /** 是哪种货架；招牌货架不给，用等级自己的颜色 */
  kind: KindId | null;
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

/** 旗舰、黄金的大面换成这种货架自己的颜色；璀璨还是一律靛紫，那是它的身份 */
function palOf(p: Parts, L: Look): Pal {
  if ((L !== 3 && L !== 4) || !p.kind) return PAL[L];
  const t = TONES[p.kind];
  return { ...PAL[L], cloth: L === 3 ? t.three : t.four, dark: t.dark };
}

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
  5: { shelf: '#a48fe2', hi: '#6a52cf', lo: '#b9c8ff' },
};

/** 层板、立柱跟着大面的颜色走 */
function styleOf(L: Look, C: Pal): Style & { deep: string } {
  if (L === 3) return { ...STYLE[3], frame: C.cloth, shelf: '#fbe6bd', base: C.dark, deep: '#cfa869' };
  return { ...STYLE[L], ...(L === 4 ? { base: C.dark } : {}), deep: DIM[L].shelf };
}

/** 顶棚：一整块颜色；仓储架在上面压几道深色斜纹似的条，俯着看是黄黑相间 */
function canopy(p: Parts, L: Look, W: number, h: number, D: number, y: number, z: number) {
  p.b.box(W, h, D, 0, y, z, palOf(p, L).cloth, 0.02);
  const stripe = p.kind && TONES[p.kind].stripe;
  if (!stripe || L === 5) return;
  const n = 11;
  for (let i = 0; i < n; i += 2) p.b.box(W / n, h + 0.008, D + 0.006, (i - (n - 1) / 2) * (W / n), y, z, stripe);
}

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
  const C = palOf(p, L);
  const s = styleOf(L, C);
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
      const deep = L === 2 ? '#b98f66' : s.deep;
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

/** 立着的圆环：竖在 xy 平面里，略微往后仰，俯着看是个完整的圈 */
export function hoop(g: Geo, x: number, y: number, z: number, R: number, r: number, color: string, tilt = -0.5, seg = 22) {
  g.at(x, y, z, 0, () => g.lathe([[R - r, -r, color], [R + r, -r, color], [R + r, r, color], [R - r, r, color], [R - r, -r, color]], 0, 0, 0, seg), 1, Math.PI / 2 + tilt);
}

/** 头顶的标志：黄金是一顶小皇冠；璀璨是一圈光环，中间悬着一颗钻石 */
export function crown(p: Parts, L: Look, y: number, s: number, z = 0, x = 0) {
  const { m, g } = p;
  if (L === 5) {
    const R = 0.27 * s;
    const cy = y + R * 0.95;
    hoop(m, x, cy, z, R, 0.035 * s, '#ffeec8');
    // 环外八根短芒，远看是一颗星
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      m.at(x, cy, z, 0, () => m.at(Math.sin(a) * R * 1.1, Math.cos(a) * R * 1.1, 0, 0, () => m.lathe([[0.05 * s, 0, '#ffeec8'], [0.004, (i % 2 ? 0.1 : 0.17) * s, '#c9b4ee']], 0, 0, 0, 4), 1, 0, -a), 1, -0.5);
    }
    p.gem = { x, y: cy + 0.04 * s, z, s: s * 0.86 };
    return;
  }
  const k = s * 0.82;
  m.at(x, y, z, 0, () => {
    m.lathe([[0.2, 0, GOLD], [0.21, 0.07, GOLD], [0.18, 0.075, GOLD_DEEP]], 0, 0, 0, 12);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const cx = Math.sin(a) * 0.195;
      const cz = Math.cos(a) * 0.195;
      m.at(cx, 0.05, cz, a, () => m.lathe([[0.062, 0, GOLD], [0.012, 0.17, GOLD]], 0, 0, 0, 5));
    }
  }, k);
  g.at(x, y, z, 0, () => {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.ball(0.034, 0.034, 0.034, Math.sin(a) * 0.195, 0.235, Math.cos(a) * 0.195, '#fff3b8', 7, 5);
    }
    g.ball(0.1, 0.08, 0.1, 0, 0.08, 0, '#ff5a4a', 8, 5, 0, 0.5);
  }, k);
}

type Crest = 'shell' | 'spire' | 'ice' | 'fort' | 'house' | 'bower' | 'dome';

/** 璀璨才有的骨架：四角水晶柱，加上每种货架自己的顶。剪影一眼就和黄金不同 */
function regalia(p: Parts, crest: Crest, W: number, D: number, H: number, zc = 0) {
  const { m, b, g } = p;
  const P = PAL[5];
  const X = W / 2;
  const pillar = (x: number, z: number, h: number, r = 0.075) => {
    m.lathe([[r * 1.35, 0, P.gold], [r * 1.35, 0.07, P.gold], [r * 0.8, 0.1, P.gold], [r * 0.7, h - 0.02, P.gold], [r * 1.25, h, P.gold]], x, 0, z, 6);
    g.lathe([[r * 1.05, h, '#8f7bff'], [r * 1.25, h + 0.1, '#b9a8ff'], [0.004, h + 0.32, '#e9f6ff']], x, 0, z, 6);
  };
  const tall = crest === 'fort' ? H + 0.12 : crest === 'dome' || crest === 'bower' ? H + 0.05 : H - 0.06;
  for (const x of [-X, X]) for (const z of [zc - D / 2, zc + D / 2]) pillar(x, z, tall, crest === 'fort' ? 0.11 : 0.075);
  if (crest === 'shell') {
    // 高背板：一把打开的扇子
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) / 3;
      const h = 0.62 - Math.abs(u) * 0.26;
      b.at(u * 0.14, H - 0.05, zc - D * 0.2, 0, () => b.box(0.25, h, 0.05, 0, 0.18, 0, i % 2 ? P.cloth : '#7b62e6', 0.02), 1, -0.18, -u * 1.02);
      m.at(u * 0.14, H - 0.05, zc - D * 0.2, 0, () => m.ball(0.062, 0.062, 0.062, 0, 0.2 + h, 0, P.gold, 7, 5), 1, -0.18, -u * 1.02);
    }
  } else if (crest === 'spire') {
    // 尖塔顶
    m.at(0, 0, zc, Math.PI / 4, () => m.lathe([[X * 1.42, H + 0.1, P.gold], [X * 1.42, H + 0.16, P.gold]], 0, 0, 0, 4));
    b.at(0, 0, zc, Math.PI / 4, () => b.lathe([[X * 1.36, H + 0.16, P.cloth], [X * 0.62, H + 0.34, '#7b62e6'], [X * 0.2, H + 0.62, P.cloth]], 0, 0, 0, 4));
  } else if (crest === 'ice') {
    // 一排冰凌
    for (let i = 0; i < 9; i++) {
      const u = (i - 4) / 4;
      const h = [0.62, 0.3, 0.46, 0.24, 0.34][Math.abs(i - 4)];
      g.lathe([[0.085, H, '#6fb4ff'], [0.07, H + h * 0.4, '#9ed3ff'], [0.004, H + h, '#eafaff']], u * (X - 0.1), 0, zc - D * 0.22, 5);
    }
  } else if (crest === 'fort') {
    // 四座小塔楼，中间一溜垛口
    for (const x of [-X, X]) for (const z of [zc - D / 2, zc + D / 2]) b.lathe([[0.17, H + 0.1, P.cloth], [0.004, H + 0.42, '#7b62e6']], x, 0, z, 6);
    for (let i = 0; i < 6; i++) b.box(0.17, 0.16, 0.1, (i - 2.5) * (W / 6.6), H + 0.05, zc - D * 0.3, i % 2 ? '#7b62e6' : P.cloth, 0.015);
  } else if (crest === 'house') {
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.ball(0.05, 0.05, 0.05, s * (X * (0.3 + i * 0.3)), H + 0.62 - i * 0.18, zc + 0.02, P.bulb, 7, 5);
  } else {
    // 拱形：两道彩色拱架从一头跨到另一头
    const n = 14;
    const top = crest === 'dome' ? 0.62 : 0.8;
    for (const z of crest === 'dome' ? [zc] : [zc - D * 0.34]) for (let i = 0; i < n; i++) {
      const a = Math.PI * (i / (n - 1));
      const x = -Math.cos(a) * X;
      const y = H * 0.92 + Math.sin(a) * top;
      m.ball(0.075, 0.075, 0.075, x, y, z, P.gold, 7, 5);
      if (crest === 'bower' && i % 2) b.ball(0.13, 0.11, 0.13, x, y + 0.06, z, i % 4 === 1 ? '#8f7bff' : '#62c98f', 7, 5);
      if (crest === 'dome' && i > 0 && i < n - 1) g.ball(0.05, 0.05, 0.05, x, y + 0.1, z, i % 2 ? '#8fe3ff' : '#ffb3e2', 6, 5);
    }
  }
}

/** 顶面的滚边：从上往下看，黄金、璀璨的顶也得是一圈金 */
function roofTrim(p: Parts, L: Look, W: number, D: number, y: number, zc = 0) {
  const c = PAL[L].gold;
  const t = 0.085;
  for (const s of [-1, 1]) {
    p.m.box(W, 0.03, t, 0, y, zc + s * (D / 2 - t / 2), c, 0.008);
    p.m.box(t, 0.03, D, s * (W / 2 - t / 2), y, zc, c, 0.008);
  }
  if (L === 4) for (const s of [-1, 1]) p.m.at(s * W * 0.3, y + 0.02, zc - D * 0.06, 0, () => p.m.star(0.13, 0.055, 0.03, '#ffd34d'), 1, -Math.PI / 2);
}

/** 灯箱招牌：往后仰着，俯着看也是正脸 */
function sign(p: Parts, L: Look, head: HeadId, W: number, y: number, z: number, h = 0.25) {
  const lean = -0.62;
  p.b.at(0, y, z, 0, () => p.m.at(0, y, z, 0, () => p.g.at(0, y, z, 0, () => signFace(p, L, head, W, 0, 0, h), 1, lean), 1, lean), 1, lean);
}

function signFace(p: Parts, L: Look, head: HeadId, W: number, y: number, z: number, h: number) {
  const C = palOf(p, L);
  const uv = p.a.head(head, L);
  if (L === 2) {
    for (const x of [-W * 0.32, W * 0.32]) p.b.box(0.035, 0.1, 0.035, x, y - 0.07, z, '#2f3332');
    p.b.box(W * 0.84, h + 0.05, 0.08, 0, y, z, '#2f3332', 0.02);
    p.b.box(W * 0.8, h, 0.1, 0, y + 0.025, z, '#fff0cf', 0, uv, 'b', uv);
  } else if (L === 3) {
    for (const x of [-W * 0.32, W * 0.32]) p.m.box(0.035, 0.1, 0.035, x, y - 0.07, z, GOLD_SOFT);
    p.m.box(W * 0.88, h + 0.07, 0.085, 0, y, z, GOLD_SOFT, 0.025);
    p.b.box(W * 0.82, h, 0.105, 0, y + 0.035, z, C.cloth, 0, uv, 'b', uv);
  } else if (L >= 4) {
    // 拱形金招牌
    p.m.box(W * 0.94, h + 0.1, 0.1, 0, y - 0.02, z, C.gold, 0.035);
    if (L === 4) p.m.at(0, y + h + 0.06, z, 0, () => {
      const R = Math.max(0.2, W * 0.15);
      p.m.lathe([[0, -0.045, C.deep], [R, -0.045, C.gold], [R, 0.045, C.gold], [0, 0.045, C.gold]], 0, 0, 0, 22);
    }, 1, Math.PI / 2);
    p.b.box(W * 0.86, h, 0.125, 0, y + 0.03, z, C.cloth, 0, uv, 'b', uv);
    p.g.box(W * 0.9, 0.022, 0.12, 0, y + h + 0.045, z, C.bar);
    if (L === 4) for (const s of [1, -1]) p.m.at(0, y + h + 0.14, z + s * 0.055, s < 0 ? Math.PI : 0, () => p.m.star(0.11, 0.05, 0.045, '#ffd34d'));
  }
}

function goldPosts(p: Parts, L: Look, xs: number[], zs: number[], H: number) {
  const C = palOf(p, L);
  for (const x of xs) for (const z of zs) {
    p.m.lathe([[0.052, 0, C.gold], [0.052, 0.05, C.gold], [0.034, 0.08, C.gold], [0.034, H - 0.04, C.gold], [0.056, H, C.gold], [0.056, H + 0.04, C.gold], [0, H + 0.04, C.gold]], x, 0, z, 8);
    p.g.ball(0.055, 0.055, 0.055, x, H + 0.095, z, C.bulb, 8, 6);
  }
}

function gondola(p: Parts, L: Look, variant: number, double: boolean): number {
  const C = palOf(p, L);
  // 日用架：窄一点、两边封死、顶上一个尖屋顶，像间小药铺；零食架宽，顶上立两大包薯片
  const shop = variant === 2 && !double;
  const W = shop ? 1.5 : 1.92;
  const s = styleOf(L, C);
  const H = shop ? [1.2, 1.42, 1.5, 1.54][Math.min(3, L - 1)] : [1.24, 1.58, 1.64, 1.7][Math.min(3, L - 1)] + (double ? 0 : [0, 0.3, 0.3, 0.3][Math.min(3, L - 1)]);
  const tiers = (L === 1 ? 3 : 4) + (double || L === 1 || shop ? 0 : 1);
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
  if (shop) return drugstore(p, L, W, H, zc, db, head);
  if (double) {
    top = H + 0.5;
    const bag = GOODS[L % 2 ? 'chips1' : 'chips3'];
    const k = [2.1, 2, 2, 2.1, 1.9][L - 1];
    for (const x of [-1, 1]) p.b.at(x * (L === 1 ? 0.5 : W / 2 - 0.2), H + 0.03, L === 5 ? 0.2 : 0.04, -x * 0.22, () => bag.draw(p.b, p.a, 0, 0, 0), k, -0.3);
  }
  if (L === 2) {
    p.b.box(W + 0.02, 0.05, double ? 0.5 : 0.4, 0, H, double ? 0 : zc + 0.16, '#d29a5b', 0.015);
    sign(p, 2, head, double ? 1.32 : W, H + 0.12, double ? 0 : zc + 0.06);
    top = H + 0.42;
  } else if (L === 3) {
    const cd = double ? 0.6 : 0.46;
    const cz = double ? 0 : zc + 0.2;
    canopy(p, L, W + 0.06, 0.06, cd, H, cz);
    p.m.box(W + 0.09, 0.028, cd + 0.03, 0, H + 0.016, cz, GOLD_SOFT);
    p.g.box(W + 0.02, 0.016, cd - 0.02, 0, H - 0.014, cz, '#ffdc8c', 0, undefined, '');
    sign(p, 3, head, double ? 1.3 : W, H + 0.14, double ? 0 : zc + 0.08);
    top = H + 0.46;
  } else if (L >= 4) {
    const cd = double ? 0.66 : 0.5;
    const cz = double ? 0 : zc + 0.22;
    p.b.box(W + 0.04, 0.05, depth + 0.02, 0, 0, mid, C.dark, 0.02);
    p.m.box(W + 0.07, 0.035, depth + 0.05, 0, 0.05, mid, C.gold, 0.012);
    canopy(p, L, W + 0.04, 0.06, cd, H, cz);
    p.m.box(W + 0.09, 0.04, cd + 0.05, 0, H + 0.012, cz, C.gold, 0.014);
    p.g.box(W, 0.018, cd - 0.03, 0, H - 0.016, cz, C.bar, 0, undefined, '');
    roofTrim(p, L, W + 0.02, cd - 0.02, H + 0.052, cz);
    const zs = double ? [db - 0.06, -db + 0.06] : [zc + db - 0.05];
    if (L === 5) regalia(p, 'shell', W - 0.04, depth - 0.06, H, mid);
    else goldPosts(p, L, [-W / 2 + 0.03, W / 2 - 0.03], zs, H + 0.06);
    for (const x of [-W / 2 + 0.03, W / 2 - 0.03]) p.m.box(0.05, H, 0.07, x, 0.05, zc, C.gold, 0.012);
    sign(p, L, head, double ? 1.3 : W, H + 0.1, double ? 0.1 : zc + 0.1, 0.25);
    crown(p, L, H + (L === 5 ? 0.42 : 0.6), 0.9, double ? -0.22 : zc - 0.1);
    top = H + 0.82;
  }
  return top;
}

/** 日用架的上半截：山墙尖顶，招牌嵌在里面 */
function drugstore(p: Parts, L: Look, W: number, H: number, zc: number, db: number, head: HeadId): number {
  const C = palOf(p, L);
  const wall = ['#cdbcf2', '#8e6bd8', C.dark, C.cloth, C.cloth][L - 1];
  const roof = ['#8e6bd8', '#5f3fae', C.cloth, C.cloth, '#7b62e6'][L - 1];
  const D = db + 0.1;
  const z = zc + D / 2 - 0.03;
  const g = L >= 3 ? p.m : p.b;
  const edge = L === 3 ? GOLD_SOFT : L >= 4 ? C.gold : '#fffaf0';
  for (const s of [-1, 1]) {
    p.b.box(0.07, H, D, s * (W / 2), 0.02, z, wall, 0.015);
    if (L >= 3) p.m.box(0.08, H, 0.03, s * (W / 2), 0.02, z + D / 2, edge, 0.01);
  }
  // 尖顶：前后两片三角，加两面坡
  const X = W / 2 + 0.1;
  const y = H + 0.02;
  const t = y + 0.46;
  // 尖顶只盖后半截，前面的货露出来
  const f = zc + 0.24;
  const k = z - D / 2;
  p.b.quad([-X, y, f], [X, y, f], [0.001, t, f], [-0.001, t, f], wall);
  p.b.quad([X, y, k], [-X, y, k], [-0.001, t, k], [0.001, t, k], wall);
  for (const s of [-1, 1]) {
    const a: [number, number, number] = [s * (X + 0.04), y - 0.02, f + 0.05];
    const b: [number, number, number] = [0, t + 0.03, f + 0.05];
    const c: [number, number, number] = [0, t + 0.03, k - 0.03];
    const d: [number, number, number] = [s * (X + 0.04), y - 0.02, k - 0.03];
    if (s > 0) p.b.quad(a, d, c, b, roof);
    else p.b.quad(d, a, b, c, roof);
    g.at(s * X * 0.5, (y + t) / 2 + 0.03, f + 0.055, 0, () => g.box(Math.hypot(X, t - y) + 0.06, 0.06, 0.06, 0, -0.03, 0, edge, 0.015), 1, 0, -s * Math.atan2(t - y, X));
  }
  g.box(W + 0.24, 0.055, 0.08, 0, y - 0.045, f + 0.02, edge, 0.015);
  if (L === 1) {
    // 一个白圆牌，中间是颗星
    p.b.at(0, y + 0.22, f + 0.01, 0, () => p.b.lathe([[0.15, 0, '#fffaf0'], [0.15, 0.03, '#fffaf0'], [0, 0.031, '#fffaf0']], 0, 0, 0, 16), 1, Math.PI / 2);
    p.b.at(0, y + 0.22, f + 0.045, 0, () => p.b.star(0.11, 0.05, 0.02, '#8e6bd8'));
    return t;
  }
  const uv = p.a.head(head, L);
  const h = 0.2;
  g.at(0, y - 0.13, f + 0.17, 0, () => g.box(1.16, h + 0.06, 0.05, 0, -0.03, 0, edge, 0.02), 1, -0.5);
  p.b.at(0, y - 0.13, f + 0.17, 0, () => p.b.box(1.08, h, 0.07, 0, 0, 0, '#ffffff', 0, uv), 1, -0.5);
  if (L >= 3) p.g.box(W + 0.1, 0.02, 0.04, 0, y - 0.07, f, L === 3 ? '#ffdc8c' : C.bar, 0, undefined, '');
  if (L === 4) {
    goldPosts(p, L, [-W / 2 - 0.02, W / 2 + 0.02], [z + D / 2], H - 0.02);
    crown(p, L, t - 0.02, 0.85, z);
    return t + 0.3;
  }
  if (L === 5) {
    regalia(p, 'house', W + 0.12, D + 0.06, H - 0.1, z);
    crown(p, L, t - 0.04, 0.9, z);
    return t + 0.42;
  }
  return t + 0.05;
}

function endcap(p: Parts, L: Look, variant: number): number {
  const C = palOf(p, L);
  const W = 0.86;
  const H = [1.16, 1.42, 1.5, 1.56][Math.min(3, L - 1)];
  const s = styleOf(L, C);
  const side = L === 1 ? '#d7dcd9' : L === 2 ? '#d29a5b' : C.cloth;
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
    canopy(p, L, W + 0.04, 0.06, 0.7, H + 0.1, -0.03);
    p.m.box(W + 0.07, 0.028, 0.73, 0, H + 0.116, -0.03, GOLD_SOFT);
    p.g.box(W - 0.02, 0.016, 0.62, 0, H + 0.086, -0.03, '#ffdc8c', 0, undefined, '');
    sign(p, 3, head, W * 1.08, H + 0.24, 0.05, 0.19);
    return H + 0.55;
  }
  p.m.box(W + 0.05, 0.035, 0.77, 0, 0.05, 0, C.gold, 0.012);
  canopy(p, L, W + 0.02, 0.06, 0.7, H + 0.1, -0.03);
  p.m.box(W + 0.07, 0.035, 0.74, 0, H + 0.105, -0.03, C.gold, 0.014);
  if (L === 4) roofTrim(p, L, W, 0.68, H + 0.152, -0.03);
  if (L === 5) {
    regalia(p, 'spire', W + 0.02, 0.7, H, -0.03);
    p.m.at(0, H + 0.12, 0.38, 0, () => p.m.box(W * 1.06, 0.25, 0.05, 0, -0.03, 0, C.gold, 0.02), 1, -0.45);
    p.b.at(0, H + 0.12, 0.38, 0, () => p.b.box(W * 0.98, 0.19, 0.075, 0, 0, 0, C.cloth, 0, p.a.head(head, 5)), 1, -0.45);
    crown(p, L, H + 0.56, 0.78, -0.03);
    return H + 0.95;
  }
  goldPosts(p, L, [-W / 2 + 0.03, W / 2 - 0.03], [0.3], H + 0.14);
  sign(p, L, head, W * 1.02, H + 0.2, 0.05, 0.19);
  crown(p, L, H + 0.5, 0.74, -0.22);
  return H + 0.76;
}

/** 朝天仰着的爆炸牌：从上往下看也是一张正脸 */
function burst(p: Parts, L: Look, x: number, y: number, z: number, R: number, tilt: number) {
  const spikes = L === 1 ? 9 : 12;
  const edge = ['#ffd23f', '#ffd23f', GOLD_SOFT, GOLD, '#ffeec8'][L - 1];
  const back = ['#e4402f', '#e4402f', '#c92c2a', '#e8352f', '#4a35b4'][L - 1];
  const eg = L >= 3 ? p.m : p.b;
  eg.at(x, y, z, 0, () => eg.at(0, 0, 0, 0, () => eg.star(R, R * 0.78, 0.03, edge, spikes)), 1, tilt);
  p.b.at(x, y, z, 0, () => p.b.at(0, 0, 0.02, 0.0, () => p.b.star(R * 0.86, R * 0.7, 0.03, back, spikes)), 1, tilt);
  // 贴图里“特价”那个圆，只取圆心一块
  const { u0, u1, v0, v1 } = p.a.sale;
  const cut = { u0: u0 + (u1 - u0) * 0.1, u1: u0 + (u1 - u0) * 0.9, v0: v0 + (v1 - v0) * 0.33, v1: v0 + (v1 - v0) * 0.86 };
  const q = R * 0.62;
  p.b.at(x, y, z, 0, () => {
    const n = 16;
    const at = (i: number): [number, number, number] => [Math.sin((i / n) * Math.PI * 2) * q, Math.cos((i / n) * Math.PI * 2) * q, 0.062];
    const uv = (i: number): [number, number] => [(cut.u0 + cut.u1) / 2 + (Math.sin((i / n) * Math.PI * 2) * (cut.u1 - cut.u0)) / 2, (cut.v0 + cut.v1) / 2 + (Math.cos((i / n) * Math.PI * 2) * (cut.v1 - cut.v0)) / 2];
    const c = p.b.vert([0, 0, 0.062], [0, 0, 1], (cut.u0 + cut.u1) / 2, (cut.v0 + cut.v1) / 2, [1, 1, 1]);
    const ring = Array.from({ length: n + 1 }, (_, i) => p.b.vert(at(i), [0, 0, 1], uv(i)[0], uv(i)[1], [1, 1, 1]));
    for (let i = 0; i < n; i++) p.b.idx.push(c, ring[i + 1], ring[i]);
  }, 1, tilt);
}

function promo(p: Parts, L: Look, variant: number): number {
  const C = palOf(p, L);
  const id: GoodId = (['can1', 'can2', 'can3'] as const)[variant % 3];
  const good = GOODS[id];
  const k = 1.18;
  // 罐头盖子上一枚彩色瓶盖：俯着看不再是一片灰
  const caps = [['#ff6a4d', '#fff3dc'], ['#ff5a3c', '#ffd23f'], ['#2fa884', '#ffe3a3'], ['#ffc62e', '#e0322a'], ['#b9a4ff', '#8fe3ff']][L - 1];
  const can = (x: number, y: number, z: number, r: number, c: number) => p.goods.push({
    order: r * 20 + p.rng.next() * 12,
    fn: (g) => {
      g.at(x, y, z, 0, () => good.draw(g, p.a, 0, 0, 0), k);
      g.lathe([[0.05, good.h * k - 0.004, caps[c % 2]], [0.045, good.h * k + 0.012, caps[c % 2]], [0, good.h * k + 0.013, caps[c % 2]]], x, y, z, 8);
    },
  });
  const step = 0.16;
  const h = good.h * k;
  const square = (y: number, rows: number, from: number) => {
    for (let r = 0; r < rows; r++) {
      const n = from - r;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) can((i - (n - 1) / 2) * step, y + r * h, (j - (n - 1) / 2) * step, r, i + j + r);
    }
  };
  const round = (y: number, r0: number, r: number, c: number) => {
    const n = Math.max(1, Math.floor((r0 * Math.PI * 2) / step));
    for (let i = 0; i < n; i++) can(Math.sin((i / n) * Math.PI * 2) * r0, y, Math.cos((i / n) * Math.PI * 2) * r0, r, i + c);
  };
  if (L === 1) {
    // 木托盘上随手一堆，插块纸牌
    for (const z of [-0.3, 0, 0.3]) p.b.box(0.78, 0.05, 0.12, 0, 0.06, z, '#c9a678');
    for (const x of [-0.3, 0, 0.3]) p.b.box(0.1, 0.06, 0.74, x, 0, 0, '#b08d5e');
    square(0.12, 2, 5);
    burst(p, 1, 0, 0.12 + 2 * h + 0.16, 0.1, 0.26, -0.8);
    return 0.12 + 2 * h + 0.36;
  }
  if (L === 2) {
    // 红箱子上的方塔，两面小旗
    p.b.box(0.92, 0.2, 0.92, 0, 0, 0, '#e4402f', 0.03);
    for (let i = 0; i < 5; i++) p.b.box(0.1, 0.19, 0.93, (i - 2) * 0.185, 0.005, 0, i % 2 ? '#e4402f' : '#fff0cf');
    p.b.box(0.94, 0.03, 0.94, 0, 0.2, 0, '#ffd23f', 0.01);
    square(0.23, 4, 5);
    const y = 0.23 + 4 * h;
    for (const s of [-1, 1]) {
      p.b.box(0.025, 0.95, 0.025, s * 0.43, 0.2, -0.4, '#fff0cf');
      p.b.quad([s * 0.43, 0.9, -0.4], [s * 0.43 + s * 0.26, 1.0, -0.36], [s * 0.43 + s * 0.26, 1.02, -0.36], [s * 0.43, 1.14, -0.4], '#ffd23f');
      p.b.quad([s * 0.43, 1.14, -0.402], [s * 0.69, 1.02, -0.362], [s * 0.69, 1.0, -0.362], [s * 0.43, 0.9, -0.402], '#ffd23f');
    }
    burst(p, 2, 0, y + 0.12, 0.04, 0.33, -0.8);
    return y + 0.4;
  }
  // 旗舰往上是一层层的圆台，像婚礼蛋糕；层数和花样一级比一级多
  const cake = (r: number, y: number, t: number, c: string) => {
    p.b.lathe([[r, y, c], [r, y + t, c], [0, y + t, c]], 0, 0, 0, 22);
    p.m.lathe([[r + 0.012, y + t - 0.055, C.gold], [r + 0.016, y + t + 0.008, C.gold], [r - 0.05, y + t + 0.01, C.gold]], 0, 0, 0, 22);
    p.g.lathe([[r + 0.016, y + 0.025, C.bar], [r + 0.016, y + 0.05, C.bar]], 0, 0, 0, 22);
  };
  const c1 = C.cloth;
  if (L === 3) {
    cake(0.56, 0, 0.16, c1);
    round(0.17, 0.46, 0, 0);
    round(0.17 + h, 0.46, 1, 1);
    cake(0.37, 0.17, 2 * h + 0.03, c1);
    round(0.2 + 2 * h, 0.27, 2, 0);
    round(0.2 + 2 * h, 0.1, 2, 1);
    burst(p, 3, 0, 0.2 + 3 * h + 0.2, 0.06, 0.36, -0.8);
    return 0.2 + 3 * h + 0.5;
  }
  if (L === 4) {
    cake(0.64, 0, 0.13, c1);
    round(0.14, 0.54, 0, 0);
    cake(0.45, 0.14, h + 0.05, c1);
    round(0.19 + h, 0.36, 1, 1);
    cake(0.27, 0.19 + h, h + 0.05, c1);
    round(0.24 + 2 * h, 0.17, 2, 0);
    const y = 0.24 + 3 * h;
    p.m.lathe([[0.05, 0.24 + 2 * h, C.gold], [0.05, y + 0.12, C.gold]], 0, 0, 0, 8);
    burst(p, 4, 0, y + 0.22, 0.08, 0.4, -0.75);
    crown(p, L, y + 0.5, 0.8, -0.12);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      const x = Math.sin(a) * 0.72;
      const z = Math.cos(a) * 0.6;
      p.m.lathe([[0.06, 0, C.gold], [0.03, 0.05, C.gold], [0.025, 0.42, C.gold], [0.05, 0.45, C.gold]], x, 0, z, 8);
      p.g.ball(0.06, 0.06, 0.06, x, 0.5, z, C.bulb, 8, 6);
    }
    return y + 0.72;
  }
  // 璀璨：悬空的光环托着罐头转，一圈套一圈
  cake(0.6, 0, 0.13, c1);
  round(0.14, 0.5, 0, 0);
  cake(0.38, 0.14, h + 0.05, '#7b62e6');
  round(0.19 + h, 0.28, 1, 1);
  for (const [r, y, c] of [[0.74, 0.44, '#8fe3ff'], [0.56, 0.82, '#ffb3e2'], [0.38, 1.12, '#ffe58a']] as const) {
    p.m.lathe([[r - 0.045, y - 0.03, C.gold], [r + 0.045, y - 0.03, C.gold], [r + 0.045, y + 0.03, C.gold], [r - 0.045, y + 0.03, C.gold], [r - 0.045, y - 0.03, C.gold]], 0, 0, 0, 26);
    for (let i = 0; i < 10; i++) p.g.ball(0.04, 0.04, 0.04, Math.sin((i / 10) * 6.283) * r, y + 0.05, Math.cos((i / 10) * 6.283) * r, c, 6, 5);
  }
  p.m.lathe([[0.06, 0.19 + h, C.gold], [0.045, 1.1, C.gold]], 0, 0, 0, 8);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    p.m.box(Math.abs(Math.sin(a)) > 0.5 ? 1.1 : 0.03, 0.025, Math.abs(Math.sin(a)) > 0.5 ? 0.03 : 1.1, 0, 0.81, 0, C.gold);
  }
  round(0.86, 0.24, 2, 0);
  burst(p, 5, 0, 1.2, 0.3, 0.36, -0.75);
  crown(p, L, 1.28, 0.95, -0.1);
  return 1.75;
}

function chiller(p: Parts, L: Look): number {
  const C = palOf(p, L);
  const W = 1.92;
  const D = 0.84;
  const H = [1.62, 1.78, 1.84, 1.9][Math.min(3, L - 1)];
  const body = ['#eef2f2', '#4fb6cc', C.cloth, C.cloth][Math.min(3, L - 1)];
  const trim = ['#d3dbdc', '#d29a5b', GOLD_SOFT, C.gold][Math.min(3, L - 1)];
  const tg = L >= 3 ? p.m : p.b;
  p.b.box(W, H, 0.06, 0, 0, -D / 2 + 0.03, body, 0, undefined, 'b');
  for (const x of [-W / 2 + 0.035, W / 2 - 0.035]) p.b.box(0.07, H, D - 0.02, x, 0, 0, body, 0.025);
  p.b.box(W, 0.2, D, 0, 0, 0, body, 0.025);
  p.b.box(W, 0.1, D, 0, H - 0.06, 0, body, 0.03);
  for (let i = 0; i < 4; i++) p.b.box(W - 0.34, 0.014, 0.01, 0, 0.05 + i * 0.032, D / 2, L === 1 ? '#aab5b8' : '#7e8a88');
  p.g.box(W - 0.13, H - 0.28, 0.02, 0, 0.2, -D / 2 + 0.07, L === 4 ? '#ffe6a0' : L === 5 ? '#a9b6ff' : '#d9f4fb');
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
  sign(p, L, '冷藏鲜饮', L === 5 ? 1.5 : W, H + 0.08, D / 2 - 0.12, 0.23);
  // 精品：顶上铺一层木板，和别的精品货架是一家人
  if (L === 2) p.b.quad([-W / 2 + 0.05, H + 0.045, D / 2 - 0.06], [W / 2 - 0.05, H + 0.045, D / 2 - 0.06], [W / 2 - 0.05, H + 0.045, -D / 2 + 0.04], [-W / 2 + 0.05, H + 0.045, -D / 2 + 0.04], '#ffffff', p.a.wood);
  if (L === 3) {
    p.m.box(W + 0.04, 0.03, D + 0.03, 0, H, 0, GOLD_SOFT);
    p.g.box(W, 0.016, D + 0.005, 0, H - 0.075, 0, '#ffdc8c');
  }
  if (L >= 4) {
    // 金边只包一圈，顶面还是深色，不然一大片反白
    p.m.box(W + 0.06, 0.05, D + 0.05, 0, H - 0.03, 0, C.gold, 0.014);
    p.b.box(W - 0.02, 0.05, D - 0.04, 0, H + 0.0, 0, C.cloth, 0.015);
    roofTrim(p, L, W, D - 0.02, H + 0.042);
    p.m.box(W + 0.06, 0.04, D + 0.05, 0, 0.05, 0, C.gold, 0.014);
    if (L === 5) regalia(p, 'ice', W, D - 0.02, H + 0.03);
    else goldPosts(p, L, [-W / 2 + 0.01, W / 2 - 0.01], [D / 2 - 0.02], H + 0.04);
    crown(p, L, H + (L === 5 ? 0.38 : 0.56), 0.88, L === 5 ? -0.2 : -0.02);
    return H + 0.8;
  }
  return H + 0.42;
}

/** 仓储架：三格长，粗横梁、整箱整袋的大货 */
function warehouse(p: Parts, L: Look, variant: number): number {
  const C = palOf(p, L);
  const W = 2.92;
  const D = 0.82;
  const H = [1.5, 1.72, 1.8, 1.86][Math.min(3, L - 1)];
  const post = ['#2f68b8', '#2f3332', C.dark, C.gold][Math.min(3, L - 1)];
  const beam = ['#f08326', '#2b2f2e', GOLD_SOFT, C.gold][Math.min(3, L - 1)];
  const deck = ['#d8c3a0', '#d29a5b', '#fbe6bd', L === 5 ? '#f3ecff' : '#ffe7b4'][Math.min(3, L - 1)];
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
    canopy(p, L, W + 0.06, 0.07, D * 0.8, H + 0.04, -0.05);
    p.m.box(W + 0.09, 0.03, D * 0.8 + 0.03, 0, H + 0.06, -0.05, GOLD_SOFT);
    p.g.box(W, 0.016, D * 0.78, 0, H + 0.025, -0.05, '#ffdc8c', 0, undefined, '');
    sign(p, 3, '量贩仓储', 2, H + 0.2, 0.1, 0.27);
    return H + 0.58;
  }
  canopy(p, L, W + 0.04, 0.07, D * 0.86, H + 0.04, -0.03);
  p.m.box(W + 0.09, 0.045, D * 0.86 + 0.05, 0, H + 0.055, -0.03, C.gold, 0.014);
  p.g.box(W, 0.018, D * 0.84, 0, H + 0.022, -0.03, C.bar, 0, undefined, '');
  roofTrim(p, L, W + 0.02, D * 0.84, H + 0.1, -0.03);
  if (L === 5) regalia(p, 'fort', W - 0.06, D - 0.06, H + 0.08);
  else for (const x of [-W / 2 + 0.05, W / 2 - 0.05]) p.g.ball(0.07, 0.07, 0.07, x, H + 0.2, D / 2 - 0.08, C.bulb, 8, 6);
  sign(p, L, '量贩仓储', 2, H + 0.16, 0.1, 0.29);
  crown(p, L, H + (L === 5 ? 0.5 : 0.68), 1.0, -0.26);
  return H + 0.95;
}

/** 卧式冰柜：矮柜敞口，冻品标签朝上，从高处看一目了然 */
function freezer(p: Parts, L: Look, variant: number): number {
  const C = palOf(p, L);
  const W = 1.92;
  const D = 0.9;
  const H = 0.62;
  const body = ['#f4f7f7', '#5f79d6', C.cloth, C.cloth][Math.min(3, L - 1)];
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
  sign(p, L, '冰爽冻品', L === 5 ? 1.35 : W * 0.98, top + 0.06, 0, 0.24);
  if (L === 5) regalia(p, 'dome', W, D - 0.04, H + 0.3);
  crown(p, L, top + (L === 5 ? 0.36 : 0.52), 0.85, -0.3);
  return top + 0.78;
}

/** 一只斜放的果蔬箱，朝 +z */
function crate(p: Parts, L: Look, x: number, y: number, z: number, w: number, d: number, tilt: number, id: ProduceId, order: number, back: boolean) {
  const C = palOf(p, L);
  const wood = ['#c99a5f', '#d29a5b', C.cloth, C.cloth][Math.min(3, L - 1)];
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
  const C = palOf(p, L);
  const S = 1.9;
  const set = FRESH[variant % 2];
  const body = ['#b98455', '#a5713f', C.cloth, C.cloth][Math.min(3, L - 1)];
  const dark = ['#8f6236', '#2f3332', C.dark, C.dark][Math.min(3, L - 1)];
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
  if (L === 5) regalia(p, 'bower', S - 0.04, S - 0.06, top - 0.35);
  crown(p, L, top + (L === 5 ? 0.36 : 0.6), 1.0, -0.36);
  return top + 0.85;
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
export function assemble(a: Atlas, key: string, L: Look, paint: (p: Parts) => number, kind: KindId | null = null): FixtureModel {
  const hit = models.get(key);
  if (hit) return hit;
  const p: Parts = { b: new Geo(), m: new Geo(), g: new Geo(), goods: [], a, rng: createRng(hashString(key)), gem: null, kind };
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

/** 架子的样子 → 是哪种货架 */
const KIND_OF: Partial<Record<FixtureTypeId, KindId>> = {
  'double-gondola': 'snack', endcap: 'drink', 'promo-display': 'promo', 'upright-chiller': 'chill', 'warehouse-rack': 'bulk', 'single-wall': 'daily', 'wood-display': 'fresh', 'island-freezer': 'ice',
};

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
  }, KIND_OF[typeId] ?? null);
}
