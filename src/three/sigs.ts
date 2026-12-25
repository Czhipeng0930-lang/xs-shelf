import type { KindId } from '../game/kinds';
import type { Atlas, SigHead } from './atlas';
import { assemble, crown, PAL, type FixtureModel, type Look, type Pal, type Parts } from './fixtures';
import type { Geo } from './geo';
import { GOODS, PRODUCE, type GoodId, type ProduceId } from './goods';

/**
 * 八件招牌货架，变身以后整件换掉，各有各的轮廓：
 * 爆米花机、饮料喷泉、抢购舞台、冰屋、大货车、会员柜台、遮阳伞试吃桌、冰淇淋推车。
 * 都占满 2×1 的货位。等级看底座、镶边和头顶：旗舰墨绿配星，黄金酒红配皇冠，璀璨靛紫配钻石。
 */
interface Ctx extends Parts {
  L: Look;
  C: Pal;
}

const WHITE = '#fffaf0';

// ---------- 小零件 ----------

/** 一瓣一瓣换颜色的旋转体：条纹纸桶、阳伞、华夫筒都用它 */
function fan(g: Geo, prof: [number, number][], seg: number, colors: string[], inside = false) {
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i];
    const [r1, y1] = prof[i + 1];
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * Math.PI * 2;
      const b = ((j + 1) / seg) * Math.PI * 2;
      const p = (r: number, y: number, k: number): [number, number, number] => [Math.sin(k) * r, y, Math.cos(k) * r];
      const c = colors[j % colors.length];
      if (r1 > r0 * 0.02) g.quad(p(r0, y0, a), p(r0, y0, b), p(r1, y1, b), p(r1, y1, a), c);
      else g.quad(p(r0, y0, a), p(r0, y0, b), p(1e-3, y1, b), p(1e-3, y1, a), c);
      if (inside) g.quad(p(r0, y0, b), p(r0, y0, a), p(Math.max(r1, 1e-3), y1, a), p(Math.max(r1, 1e-3), y1, b), c);
    }
  }
}

/** 条纹雨棚：从后上往前下斜，前沿垂一圈半圆边 */
function awning(g: Geo, W: number, zBack: number, zFront: number, yBack: number, yFront: number, n: number, colors: string[]) {
  const w = W / n;
  for (let i = 0; i < n; i++) {
    const a = -W / 2 + i * w;
    const b = a + w;
    const c = colors[i % colors.length];
    g.quad([a, yFront, zFront], [b, yFront, zFront], [b, yBack, zBack], [a, yBack, zBack], c);
    g.quad([b, yFront - 0.005, zFront], [a, yFront - 0.005, zFront], [a, yBack - 0.005, zBack], [b, yBack - 0.005, zBack], c);
    // 垂边：三段折成圆弧
    const h = 0.1;
    g.quad([a, yFront - h * 0.6, zFront], [b, yFront - h * 0.6, zFront], [b, yFront, zFront], [a, yFront, zFront], c);
    g.quad([a + w * 0.2, yFront - h, zFront], [b - w * 0.2, yFront - h, zFront], [b, yFront - h * 0.6, zFront], [a, yFront - h * 0.6, zFront], c);
  }
}

/** 朝前的轮子 */
function wheel(p: Ctx, x: number, z: number, r: number, spokes = 0) {
  const face = (g: Geo, fn: () => void) => g.at(x, r, z, 0, fn, 1, Math.PI / 2);
  face(p.b, () => {
    p.b.lathe([[r * 0.72, -0.05, '#2c3038'], [r, -0.04, '#2c3038'], [r, 0.04, '#2c3038'], [r * 0.72, 0.05, '#454b57'], [r * 0.7, 0.02, '#454b57']], 0, 0, 0, 14);
    if (!spokes) p.b.lathe([[r * 0.72, 0.03, '#eef1f2'], [0, 0.045, '#eef1f2']], 0, 0, 0, 12);
  });
  face(p.m, () => {
    p.m.lathe([[r * 0.26, 0.04, p.C.gold], [r * 0.2, 0.075, p.C.gold], [0, 0.08, p.C.gold]], 0, 0, 0, 8);
    for (let i = 0; i < spokes; i++) p.m.at(0, 0.03, 0, (i / spokes) * Math.PI * 2, () => p.m.box(0.03, 0.02, r * 1.5, 0, 0, 0, p.C.gold));
    if (spokes) p.m.lathe([[r * 0.66, 0.02, p.C.gold], [r * 0.74, 0.055, p.C.gold], [r * 0.76, 0.02, p.C.gold]], 0, 0, 0, 14);
  });
}

/** 底座：等级颜色 + 一圈金边 */
function plinth(p: Ctx, W: number, D: number, h = 0.1, z = 0) {
  p.b.box(W, h, D, 0, 0, z, p.C.cloth, 0.03);
  p.m.box(W + 0.03, 0.03, D + 0.03, 0, h * 0.62, z, p.C.gold, 0.01);
  if (p.L >= 4) p.g.box(W + 0.035, 0.014, D + 0.035, 0, 0.02, z, p.C.bar, 0, undefined, '');
}

/** 招牌：金框白底，写变身后的名字 */
function board(p: Ctx, t: SigHead, W: number, y: number, z: number, h = 0.24, x = 0, tilt = -0.12) {
  const uv = p.a.sig[t];
  p.m.at(x, y, z, 0, () => p.m.box(W + 0.09, h + 0.09, 0.06, 0, -0.045, 0, p.C.gold, 0.025), 1, tilt);
  p.b.at(x, y, z, 0, () => p.b.box(W, h, 0.075, 0, 0, 0, WHITE, 0, uv, 'b', uv), 1, tilt);
  if (p.L === 3) return;
  for (const s of [-1, 1]) p.g.at(x, y, z, 0, () => p.g.ball(0.04, 0.04, 0.04, s * (W / 2 + 0.045), h + 0.045, 0.02, p.C.bulb, 6, 5), 1, tilt);
}

/** 头顶的等级标志：旗舰一颗金星，往上是皇冠、钻石 */
function topper(p: Ctx, x: number, y: number, z: number, s = 0.9) {
  if (p.L >= 4) crown(p, p.L, y, s, z, x);
  else for (const k of [1, -1]) p.m.at(x, y + 0.13 * s, z + k * 0.012, k < 0 ? Math.PI : 0, () => p.m.star(0.15 * s, 0.068 * s, 0.045, '#ffc94d'), 1, -0.25 * k);
}

const good = (p: Ctx, id: GoodId, x: number, y: number, z: number, s = 1, ry = 0, order = 0) => {
  p.goods.push({ order, fn: (g) => g.at(x, y, z, ry, () => GOODS[id].draw(g, p.a, 0, 0, 0), s) });
};
const fruit = (p: Ctx, id: ProduceId, x: number, y: number, z: number, s = 1) => {
  const k = p.rng.next() * 6;
  p.goods.push({ order: 0, fn: (g) => g.at(x, y, z, 0, () => PRODUCE[id].draw(g, 0, 0, 0, k), s) });
};

/** 一堆爆米花：中间高、四周低 */
function popcorn(p: Ctx, x: number, y: number, z: number, rx: number, rz: number, h: number, n: number, r: number) {
  const cs = ['#fff6d8', '#ffe9a6', '#fffdf2', '#ffd873'];
  p.b.ball(rx * 0.92, h * 0.86, rz * 0.92, x, y, z, '#ffe08a', 9, 4, 0, 0.5);
  for (let i = 0; i < n; i++) {
    const u = Math.sqrt((i + 0.5) / n);
    const a = i * 2.4;
    const q = r * (0.85 + p.rng.next() * 0.4);
    p.b.ball(q, q * 0.86, q, x + Math.sin(a) * u * rx, y + h * (1 - u * u) + q * 0.15, z + Math.cos(a) * u * rz, cs[i % 4], 5, 4);
  }
}

// ---------- 八件 ----------

/** 爆米花机：玻璃柜里堆着爆米花、吊着锅，顶上一只冒尖的大纸桶 */
function snack(p: Ctx) {
  const W = 1.62;
  const D = 0.76;
  plinth(p, W + 0.14, D + 0.12);
  const red = '#ea3f37';
  const n = 9;
  p.b.box(W, 0.46, D, 0, 0.1, 0, red, 0.02);
  for (let i = 1; i < n; i += 2) for (const s of [-1, 1]) {
    const w = W / n;
    p.b.box(w, 0.44, 0.012, -W / 2 + w * (i + 0.5), 0.11, (s * D) / 2, WHITE);
  }
  for (const s of [-1, 1]) p.b.box(0.012, 0.44, D * 0.34, (s * W) / 2, 0.11, 0, WHITE);
  p.m.box(W + 0.06, 0.05, D + 0.06, 0, 0.55, 0, p.C.gold, 0.015);
  // 玻璃柜
  p.g.quad([-W / 2 + 0.06, 0.6, -D / 2 + 0.05], [W / 2 - 0.06, 0.6, -D / 2 + 0.05], [W / 2 - 0.06, 1.2, -D / 2 + 0.05], [-W / 2 + 0.06, 1.2, -D / 2 + 0.05], '#ffdf8e');
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.m.box(0.05, 0.64, 0.05, x * (W / 2 - 0.03), 0.58, z * (D / 2 - 0.03), p.C.gold, 0.01);
  popcorn(p, 0, 0.6, 0.02, W / 2 - 0.12, D / 2 - 0.1, 0.27, 34, 0.085);
  // 吊锅
  p.m.box(0.5, 0.03, 0.03, 0, 1.13, 0.06, p.C.gold);
  p.m.ball(0.17, 0.13, 0.17, 0, 1.0, 0.06, '#e8edf0', 10, 6, 0.4, 1);
  p.m.lathe([[0.18, 0, '#e8edf0'], [0.18, 0.05, '#e8edf0'], [0, 0.09, '#e8edf0']], 0, 1.02, 0.06, 10);
  // 顶棚
  p.b.box(W + 0.1, 0.07, D * 0.7, 0, 1.2, -0.1, p.C.cloth, 0.02);
  awning(p.b, W + 0.16, 0.1, D / 2 + 0.13, 1.29, 1.14, 9, [red, WHITE]);
  board(p, '爆米花机', 1.02, 1.24, D / 2 - 0.02, 0.22);
  // 大纸桶
  p.b.at(0, 1.27, -0.13, 0.17, () => fan(p.b, [[0.23, 0], [0.33, 0.4]], 18, [red, WHITE]));
  p.m.lathe([[0.335, 0.38, p.C.gold], [0.355, 0.42, p.C.gold], [0.3, 0.43, p.C.gold]], 0, 1.27, -0.13, 18);
  popcorn(p, 0, 1.68, -0.13, 0.31, 0.31, 0.22, 24, 0.098);
  topper(p, 0, 1.93, -0.13, 0.86);
}

/** 饮料喷泉：三层水盘往下淌，两边立着巨型饮料杯和汽水瓶 */
function drink(p: Ctx) {
  plinth(p, 1.86, 0.9);
  const { gold } = p.C;
  const basin = (r: number, y: number, h: number, juice: string) => {
    p.b.lathe([[r * 0.5, 0, WHITE], [r, h, WHITE], [r + 0.03, h + 0.03, WHITE], [r - 0.03, h + 0.03, WHITE]], 0, y, 0, 18);
    p.m.lathe([[r + 0.035, h, gold], [r + 0.045, h + 0.035, gold], [r - 0.02, h + 0.045, gold]], 0, y, 0, 18);
    p.g.lathe([[r - 0.02, h + 0.015, juice], [0, h + 0.03, juice]], 0, y, 0, 18);
  };
  const fall = (r0: number, y0: number, r1: number, y1: number, n: number, off: number, c: string) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + off) / n) * Math.PI * 2;
      p.g.at(0, 0, 0, a, () => {
        const w = 0.055;
        let prev: [number, number] = [r0, y0];
        for (let k = 1; k <= 4; k++) {
          const u = k / 4;
          const next: [number, number] = [r0 + (r1 - r0) * u, y0 + (y1 - y0) * u * u + Math.sin(u * Math.PI) * 0.035];
          const [za, ya] = prev;
          const [zb, yb] = next;
          const col = k % 2 ? c : '#f2fdff';
          p.g.quad([-w, yb, zb], [w, yb, zb], [w, ya, za], [-w, ya, za], col);
          p.g.quad([w, yb, zb], [-w, yb, zb], [-w, ya, za], [w, ya, za], col);
          prev = next;
        }
      });
    }
  };
  p.b.lathe([[0.16, 0, WHITE], [0.09, 0.2, WHITE], [0.07, 1.3, WHITE]], 0, 0.1, 0, 10);
  basin(0.47, 0.1, 0.24, '#35bdf5');
  basin(0.33, 0.62, 0.15, '#4fd0fb');
  basin(0.21, 1.04, 0.12, '#7fe3ff');
  fall(0.33, 0.8, 0.43, 0.38, 9, 0, '#7fe0ff');
  fall(0.2, 1.2, 0.29, 0.82, 7, 0.5, '#9beaff');
  p.g.lathe([[0.075, 0, '#c9f5ff'], [0.05, 0.2, '#ffffff'], [0.11, 0.3, '#c9f5ff'], [0, 0.34, '#ffffff']], 0, 1.18, 0, 8);
  // 左边：橙色大杯，插吸管和一片橙子
  p.b.at(-0.69, 0.1, 0.02, 0, () => {
    p.b.lathe([[0.15, 0, '#ff9a1f'], [0.21, 0.62, '#ff9a1f'], [0.225, 0.64, '#ffffff'], [0.225, 0.69, '#ffffff'], [0.18, 0.7, '#ffc25e'], [0, 0.7, '#ffc25e']], 0, 0, 0, 14);
    p.b.lathe([[0.186, 0.3, '#fff1cf'], [0.206, 0.46, '#fff1cf']], 0, 0, 0, 14);
    p.b.at(0.05, 0.6, 0, 0, () => p.b.lathe([[0.026, 0, '#e4402f'], [0.026, 0.5, '#e4402f'], [0, 0.5, '#e4402f']], 0, 0, 0, 7), 1, 0, -0.3);
    p.b.at(-0.14, 0.76, 0.05, 0.3, () => {
      fan(p.b, [[0.13, 0], [0, 0.012]], 10, ['#ffb030', '#ffd27a']);
      p.b.lathe([[0.14, -0.02, '#ff8412'], [0.14, 0.01, '#ff8412'], [0.12, 0.012, '#fff1cf']], 0, 0, 0, 14);
    }, 1, Math.PI / 2 - 0.35);
  });
  // 右边：蓝色大汽水瓶
  p.b.at(0.69, 0.1, 0.02, 0, () => {
    p.b.lathe([[0.17, 0, '#1f9bd6'], [0.2, 0.05, '#1f9bd6'], [0.2, 0.46, '#1f9bd6'], [0.15, 0.62, '#6fc9f2'], [0.075, 0.8, '#6fc9f2'], [0.075, 0.9, '#e4402f'], [0.095, 0.9, '#e4402f'], [0.095, 0.99, '#e4402f'], [0, 0.99, '#ff7a6a']], 0, 0, 0, 14);
    p.b.lathe([[0.205, 0.14, '#e3f8ff'], [0.205, 0.4, '#e3f8ff']], 0, 0, 0, 14, 0, p.a.goods.soda);
  });
  for (let i = 0; i < 3; i++) {
    good(p, 'can1', -0.42 + i * 0.13, 0.1, 0.37, 0.95);
    good(p, 'juice', 0.2 + i * 0.13, 0.1, 0.36, 0.9);
  }
  board(p, '畅饮喷泉', 0.86, 0.07, 0.47, 0.2, 0, -0.2);
  topper(p, 0, 1.5, 0, 0.8);
}

/** 抢购舞台：爆炸花背板、大喇叭、罐头塔和两面旗 */
function promo(p: Ctx) {
  const { gold, cloth } = p.C;
  p.b.box(1.88, 0.14, 0.9, 0, 0, 0, cloth, 0.03);
  p.m.box(1.91, 0.03, 0.93, 0, 0.1, 0, gold, 0.01);
  p.b.box(1.62, 0.13, 0.64, 0, 0.14, -0.06, '#ff4d3d', 0.03);
  p.m.box(1.65, 0.028, 0.67, 0, 0.25, -0.06, gold, 0.01);
  for (let i = 0; i < 9; i++) p.g.ball(0.035, 0.035, 0.035, -0.8 + i * 0.2, 0.09, 0.465, i % 2 ? '#fff3b0' : '#ff9d4a', 6, 5);
  // 爆炸花背板
  p.b.at(-0.06, 1.05, -0.33, 0, () => p.b.star(0.74, 0.5, 0.05, '#ffcf1f', 12), 1, -0.18);
  p.b.at(-0.06, 1.05, -0.29, 0, () => p.b.star(0.6, 0.42, 0.05, '#ff3b2e', 12), 1, -0.18);
  for (const s of [-1, 1]) p.b.box(0.05, 0.75, 0.05, -0.06 + s * 0.3, 0.26, -0.36, '#8a4a1c');
  board(p, '抢购台', 0.76, 0.98, -0.2, 0.3, -0.06, -0.18);
  // 罐头塔
  for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) for (let j = 0; j < 2; j++) good(p, (['can1', 'can2', 'can3'] as const)[r], -0.56 + (i - (2 - r) / 2) * 0.165, 0.27 + r * 0.2, 0.12 - j * 0.16, 1.22);
  // 大喇叭，朝着店里喊
  p.b.at(0.26, 0.42, 0.06, 0.95, () => {
    p.b.lathe([[0, -0.03, '#c92a22'], [0.1, -0.03, '#c92a22'], [0.11, 0.02, '#ff4d3d'], [0.12, 0.26, '#ffffff'], [0.17, 0.4, '#ff4d3d'], [0.36, 0.66, '#ffd23f'], [0.39, 0.7, '#ffd23f']], 0, 0, 0, 18);
    p.b.box(0.06, 0.05, 0.24, 0, 0.12, -0.16, '#8a1f18', 0.02);
  }, 1.15, 1.02);
  p.g.at(0.26, 0.42, 0.06, 0.95, () => p.g.lathe([[0.36, 0.69, '#ffc02e'], [0.13, 0.42, '#e4502f'], [0, 0.4, '#a32a1a']].map(([r, y, c]) => [r, y, c] as [number, number, string]), 0, 0, 0, 18), 1.15, 1.02);
  p.m.at(0.26, 0.42, 0.06, 0.95, () => p.m.lathe([[0.385, 0.675, gold], [0.405, 0.7, gold], [0.36, 0.712, gold]], 0, 0, 0, 18), 1.15, 1.02);
  p.m.box(0.08, 0.26, 0.08, 0.36, 0.26, 0.1, gold, 0.02);
  // 两面三角旗
  for (const s of [-1, 1]) {
    p.m.lathe([[0.022, 0, gold], [0.022, 1.5, gold], [0, 1.52, gold]], s * 0.86, 0.12, -0.36, 6);
    p.g.ball(0.05, 0.05, 0.05, s * 0.86, 1.66, -0.36, p.C.bulb, 7, 5);
    const x = s * 0.86;
    for (const k of [1, -1]) {
      const a: [number, number, number] = [x + s * 0.02, 1.58, -0.36];
      const b: [number, number, number] = [x + s * 0.02, 1.26, -0.36];
      const c: [number, number, number] = [x + s * 0.34, 1.4, -0.28];
      if (k * s > 0) p.b.quad(b, c, c, a, '#ff4d3d');
      else p.b.quad(b, a, c, c, '#ff4d3d');
    }
  }
  topper(p, -0.06, 1.62, -0.33, 0.85);
}

/** 冰屋：冰砖垒的圆顶、挂冰凌的门洞，门口摆着冰镇饮料 */
function chill(p: Ctx) {
  const { gold, cloth } = p.C;
  plinth(p, 1.88, 0.92, 0.1);
  p.b.box(1.8, 0.05, 0.84, 0, 0.1, 0, '#f2fbff', 0.02);
  const [RX, RY, RZ] = [0.83, 1.12, 0.42];
  const cy = 0.12;
  const cz = -0.05;
  p.b.ball(RX * 0.97, RY * 0.97, RZ * 0.97, 0, cy, cz, '#86c6ea', 16, 6, 0, 0.5);
  const at = (h: number, a: number, k = 1.015): [number, number, number] => [Math.sin(a) * Math.cos(h) * RX * k, cy + Math.sin(h) * RY * k, cz + Math.cos(a) * Math.cos(h) * RZ * k];
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    const n = [16, 15, 13, 10, 6][r];
    const h0 = (r / rows) * 1.42 + 0.012;
    const h1 = ((r + 1) / rows) * 1.42 - 0.022;
    for (let j = 0; j < n; j++) {
      const a0 = ((j + (r % 2) * 0.5 + 0.045) / n) * Math.PI * 2;
      const a1 = ((j + (r % 2) * 0.5 + 0.955) / n) * Math.PI * 2;
      const c = ['#ffffff', '#e2f4ff', '#f3fbff', '#cfeafb'][(j * 3 + r * 5) % 4];
      p.b.quad(at(h0, a0), at(h0, a1), at(h1, a1), at(h1, a0), c);
    }
  }
  p.b.ball(0.3, 0.12, 0.17, 0, cy + RY * 0.96, cz, '#ffffff', 10, 5, 0, 0.6);
  // 门洞
  const arch = (r0: number, r1: number, z0: number, z1: number, g: Geo, c: string, lift = 0.13) => {
    const n = 10;
    const q = (r: number, a: number, z: number): [number, number, number] => [-Math.cos(a) * r, lift + 0.3 + Math.sin(a) * r, z];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI;
      const b = ((i + 1) / n) * Math.PI;
      g.quad(q(r1, a, z1), q(r0, a, z1), q(r0, b, z1), q(r1, b, z1), c);
      g.quad(q(r1, a, z0), q(r1, a, z1), q(r1, b, z1), q(r1, b, z0), c);
    }
    for (const s of [-1, 1]) g.box(r1 - r0, 0.31, z1 - z0, (s * (r0 + r1)) / 2, lift, (z0 + z1) / 2, c);
  };
  arch(0.3, 0.43, 0.02, 0.43, p.b, '#eaf7ff');
  arch(0.415, 0.45, 0.4, 0.45, p.m, gold);
  p.g.box(0.62, 0.32, 0.02, 0, 0.13, 0.3, '#5fc8f5');
  p.g.at(0, 0.43, 0.31, 0, () => p.g.lathe([[0.31, 0, '#5fc8f5'], [0, 0.005, '#bff0ff']], 0, 0, 0, 16), 1, Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    good(p, (['milk1', 'juice', 'milk2', 'soda'] as const)[i], -0.21 + i * 0.14, 0.14, 0.37, 0.95);
    if (i < 3) good(p, (['grape', 'milk1', 'tea'] as const)[i], -0.14 + i * 0.14, 0.45, 0.33, 0.7);
  }
  // 冰凌
  for (let i = 0; i < 9; i++) {
    const a = ((i + 0.5) / 9) * Math.PI;
    const len = 0.1 + ((i * 7) % 4) * 0.035;
    p.b.lathe([[0.001, -len, '#ffffff'], [0.034, 0, '#bfe8fb']], -Math.cos(a) * 0.36, 0.44 + Math.sin(a) * 0.32, 0.455, 5);
  }
  // 两边冰桶里插着饮料
  for (const s of [-1, 1]) {
    p.b.lathe([[0.14, 0, cloth], [0.19, 0.2, cloth], [0.17, 0.2, '#e8f8ff'], [0, 0.22, '#e8f8ff']], s * 0.7, 0.13, 0.3, 12);
    p.m.lathe([[0.193, 0.18, gold], [0.2, 0.215, gold], [0.17, 0.22, gold]], s * 0.7, 0.13, 0.3, 12);
    for (let i = 0; i < 3; i++) good(p, s < 0 ? 'soda' : 'juice', s * 0.7 + (i - 1) * 0.1, 0.27, 0.3 + (i === 1 ? 0.06 : -0.03), 0.95);
  }
  board(p, '冰雪屋', 0.66, 0.93, 0.42, 0.23, 0, -0.3);
  topper(p, 0, cy + RY + 0.02, cz, 0.95);
}

/** 整车批发：满载的小货车，车头朝右，货堆得老高 */
function bulk(p: Ctx) {
  const { gold, cloth } = p.C;
  p.b.box(1.84, 0.1, 0.62, 0, 0.17, -0.02, '#39424a', 0.02);
  for (const x of [-0.68, -0.28, 0.62]) for (const z of [0.37, -0.4]) wheel(p, x, z, 0.19);
  // 车头
  p.b.box(0.5, 0.42, 0.8, 0.67, 0.26, -0.02, cloth, 0.06);
  p.b.box(0.42, 0.36, 0.74, 0.63, 0.66, -0.02, cloth, 0.07);
  p.b.box(0.46, 0.05, 0.78, 0.63, 1.0, -0.02, WHITE, 0.02);
  p.g.box(0.3, 0.22, 0.02, 0.64, 0.72, 0.352, '#bfeeff');
  p.g.box(0.02, 0.22, 0.58, 0.845, 0.72, -0.02, '#bfeeff');
  p.b.box(0.5, 0.09, 0.012, 0.67, 0.44, 0.382, WHITE);
  p.b.box(0.012, 0.09, 0.7, 0.922, 0.44, -0.02, WHITE);
  p.m.box(0.07, 0.1, 0.84, 0.93, 0.24, -0.02, gold, 0.02);
  for (const s of [-1, 1]) p.g.ball(0.05, 0.065, 0.065, 0.925, 0.5, -0.02 + s * 0.27, '#fff6c8', 8, 6);
  p.m.box(0.1, 0.03, 0.03, 0.5, 0.56, 0.385, gold);
  for (const s of [-1, 1]) p.g.ball(0.045, 0.05, 0.045, 0.63 + s * 0.12, 1.07, 0.2, '#ff9d2e', 7, 5);
  // 车斗：木栏板
  p.b.box(1.36, 0.05, 0.86, -0.27, 0.27, -0.02, '#a5713f');
  for (const s of [-1, 1]) {
    p.b.box(1.36, 0.22, 0.04, -0.27, 0.3, -0.02 + s * 0.42, '#c98f52', 0.012);
    p.m.box(1.4, 0.035, 0.06, -0.27, 0.51, -0.02 + s * 0.42, gold, 0.01);
  }
  p.b.box(0.04, 0.22, 0.84, -0.94, 0.3, -0.02, '#c98f52', 0.012);
  board(p, '整车批发', 0.98, 0.31, 0.43, 0.17, -0.27, 0);
  // 货：下面水箱，中间大米，上面油和纸箱
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) good(p, 'water', -0.7 + i * 0.43, 0.32, 0.17 - j * 0.38, 1.18);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) good(p, i % 2 ? 'rice' : 'oil', -0.73 + i * 0.31, 0.64, 0.2 - j * 0.36, i % 2 ? 1.02 : 1.05);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) good(p, 'water', -0.52 + i * 0.44, 1.03, 0.16 - j * 0.35, 1.16);
  good(p, 'rice', -0.38, 1.34, 0.02, 1.05, 0.15);
  good(p, 'rice', -0.06, 1.34, -0.06, 0.95, -0.2);
  // 两道绑带
  for (const x of [-0.6, -0.02]) for (const s of [-1, 1]) p.m.at(x, 0.5, -0.02 + s * 0.415, 0, () => p.m.box(0.045, 0.88, 0.018, 0, 0, 0, gold), 1, -s * 0.12);
  topper(p, -0.68, 1.38, -0.02, 0.85);
}

/** 会员柜台：弧形前台、星星拱门、立着一张大会员卡 */
function daily(p: Ctx) {
  const { gold, cloth } = p.C;
  const lilac = '#b288ff';
  plinth(p, 1.88, 0.92);
  // 拱门背板
  p.b.box(1.2, 0.86, 0.08, 0, 0.1, -0.36, lilac, 0.02);
  const disc = (g: Geo, r: number, z: number, h: number, c: string) => g.at(0, 0.96, z, 0, () => g.lathe([[0, -h, c], [r, -h, c], [r, h, c], [0, h, c]], 0, 0, 0, 26), 1, Math.PI / 2);
  disc(p.m, 0.66, -0.37, 0.035, gold);
  disc(p.b, 0.59, -0.36, 0.045, lilac);
  disc(p.b, 0.46, -0.35, 0.048, '#d9c4ff');
  p.m.at(0, 0.98, -0.29, 0, () => p.m.star(0.36, 0.165, 0.1, '#ffc533'));
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5) * Math.PI * 1.15;
    p.g.ball(0.036, 0.036, 0.036, Math.sin(a) * 0.625, 0.96 + Math.cos(a) * 0.625, -0.31, i % 2 ? '#ffffff' : p.C.bulb, 6, 5);
  }
  // 两侧小货塔
  for (const s of [-1, 1]) {
    p.b.box(0.34, 0.92, 0.42, s * 0.75, 0.1, -0.2, WHITE, 0.03);
    p.m.box(0.37, 0.035, 0.45, s * 0.75, 1.01, -0.2, gold, 0.012);
    for (let r = 0; r < 2; r++) {
      p.b.box(0.28, 0.34, 0.02, s * 0.75, 0.2 + r * 0.4, 0.012, '#8d6bd8');
      p.m.box(0.3, 0.025, 0.12, s * 0.75, 0.18 + r * 0.4, 0.06, gold);
    }
    good(p, s < 0 ? 'det1' : 'det2', s * 0.75 - 0.07, 0.205, 0.07, 0.95);
    good(p, 'det3', s * 0.75 + 0.08, 0.205, 0.07, 0.85);
    good(p, s < 0 ? 'tis2' : 'tis1', s * 0.75, 0.605, 0.07, 1.15);
    good(p, s < 0 ? 'tis1' : 'tis2', s * 0.75, 0.745, 0.07, 1.05);
    good(p, 'tis1', s * 0.75, 1.04, -0.12, 1.3, s * 0.2);
    good(p, 'det1', s * 0.75, 1.04, -0.32, 1.1);
  }
  // 弧形前台
  const front = (g: Geo, rx: number, y0: number, y1: number, c: string[]) => {
    const n = 12;
    const q = (a: number, y: number): [number, number, number] => [Math.sin(a) * rx, y, -0.02 + Math.cos(a) * 0.44 * (rx / 0.64)];
    for (let i = 0; i < n; i++) {
      const a = (i / n - 0.5) * Math.PI;
      const b = ((i + 1) / n - 0.5) * Math.PI;
      g.quad(q(a, y0), q(b, y0), q(b, y1), q(a, y1), c[i % c.length]);
      g.quad(q(a, y1), q(b, y1), [0, y1, -0.02], [0, y1, -0.02], c[0]);
    }
  };
  front(p.b, 0.62, 0.1, 0.52, [cloth]);
  front(p.m, 0.655, 0.5, 0.55, [gold]);
  front(p.b, 0.64, 0.5, 0.575, [WHITE]);
  front(p.m, 0.632, 0.15, 0.19, [gold]);
  p.m.at(0, 0.34, 0.425, 0, () => p.m.star(0.13, 0.06, 0.05, '#ffc533'));
  // 桌上：铃、小票机、大会员卡
  p.m.ball(0.075, 0.075, 0.075, -0.36, 0.575, 0.12, gold, 9, 5, 0, 0.5);
  p.b.lathe([[0.09, 0, '#3a2a6a'], [0.09, 0.02, '#3a2a6a'], [0, 0.02, '#3a2a6a']], -0.36, 0.572, 0.12, 10);
  p.b.at(0.2, 0.6, 0.14, -0.18, () => {
    p.b.box(0.5, 0.32, 0.03, 0, 0, 0, '#8a4fe8', 0.012);
    p.b.box(0.5, 0.06, 0.034, 0, 0.2, 0, '#ffd34d');
    for (let i = 0; i < 3; i++) p.b.box(0.07, 0.035, 0.036, 0.0 + i * 0.09, 0.05, 0, '#e6d8ff');
  }, 1, -0.35);
  p.m.at(0.2, 0.6, 0.14, -0.18, () => p.m.at(-0.15, 0.1, 0.02, 0, () => p.m.star(0.075, 0.034, 0.02, '#ffc533')), 1, -0.35);
  board(p, '会员柜台', 0.86, 0.2, 0.48, 0.18, 0, -0.1);
  topper(p, 0, 1.6, -0.36, 0.9);
}

/** 试吃桌：条纹大阳伞、插着小旗的果盘、两头堆成小山的水果 */
function fresh(p: Ctx) {
  const { gold, cloth } = p.C;
  const leaf = '#4fb046';
  plinth(p, 1.88, 0.92);
  const W = 1.8;
  const D = 0.8;
  p.b.box(W - 0.06, 0.4, D - 0.06, 0, 0.1, 0, leaf, 0.02);
  // 桌布：绿白竖条，下摆收成波浪
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = -W / 2 + (i / n) * W;
    const b = a + W / n;
    const c = i % 2 ? WHITE : leaf;
    p.b.quad([a, 0.24, D / 2 + 0.03], [b, 0.24, D / 2 + 0.03], [b, 0.52, D / 2], [a, 0.52, D / 2], c);
    p.b.quad([a + 0.03, 0.17, D / 2 + 0.035], [b - 0.03, 0.17, D / 2 + 0.035], [b, 0.24, D / 2 + 0.03], [a, 0.24, D / 2 + 0.03], c);
    if (i < 6) for (const s of [-1, 1]) {
      const z0 = D / 2 - (i / 6) * D;
      const z1 = z0 - D / 6;
      const x = (s * W) / 2;
      if (s > 0) p.b.quad([x + 0.02, 0.2, z0], [x + 0.02, 0.2, z1], [x, 0.52, z1], [x, 0.52, z0], c);
      else p.b.quad([x - 0.02, 0.2, z1], [x - 0.02, 0.2, z0], [x, 0.52, z0], [x, 0.52, z1], c);
    }
  }
  p.b.box(W + 0.03, 0.05, D + 0.03, 0, 0.5, 0, WHITE, 0.02);
  p.m.box(W + 0.05, 0.022, D + 0.05, 0, 0.505, 0, gold, 0.008);
  // 两头水果堆
  const pile = (x: number, ids: ProduceId[]) => {
    for (const [i, [dx, dz, y]] of ([[-0.17, 0.2, 0], [0, 0.22, 0], [0.17, 0.2, 0], [-0.17, 0.02, 0], [0.02, 0.03, 0], [0.18, 0.02, 0], [-0.09, 0.12, 0.13], [0.09, 0.12, 0.13], [0, -0.03, 0.14]] as const).entries()) fruit(p, ids[i % ids.length], x + dx, 0.64 + y, dz, 1.1);
  };
  pile(-0.64, ['apple', 'apple', 'orange']);
  pile(0.64, ['orange', 'pear', 'pepper']);
  fruit(p, 'melon', -0.62, 0.72, -0.24, 1.15);
  fruit(p, 'pine', 0.62, 0.74, -0.24, 1.3);
  // 试吃盘：三只银盘，果丁插小旗
  for (let k = 0; k < 3; k++) {
    const x = (k - 1) * 0.29;
    const z = 0.2 + (k === 1 ? 0.04 : 0);
    p.b.lathe([[0.09, 0, '#eef4f6'], [0.145, 0.03, '#ffffff'], [0.12, 0.03, '#dfe9ec'], [0, 0.022, '#dfe9ec']], x, 0.55, z, 12);
    const c = ['#ff5a5f', '#ffd23f', '#9be15d'][k];
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26;
      const cx = x + Math.sin(a) * 0.065;
      const c2 = z + Math.cos(a) * 0.065;
      p.b.box(0.062, 0.062, 0.062, cx, 0.575, c2, c, 0.012);
      if (i % 2 === 0) {
        p.b.box(0.01, 0.13, 0.01, cx, 0.63, c2, '#e9c98a');
        p.b.box(0.06, 0.04, 0.012, cx + 0.03, 0.72, c2, ['#e4402f', '#2f8a45', '#ff8a2a'][k]);
      }
    }
  }
  // 阳伞
  p.m.lathe([[0.035, 0, gold], [0.028, 0.95, gold]], 0, 0.54, -0.14, 8);
  const R = 0.66;
  p.b.at(0, 1.22, -0.14, Math.PI / 12, () => {
    fan(p.b, [[R, 0], [R * 0.68, 0.17], [R * 0.32, 0.29], [0.03, 0.35]], 12, [leaf, WHITE], true);
    fan(p.b, [[R + 0.01, -0.1], [R, 0]], 12, [leaf, WHITE], true);
  }, 1, 0.1);
  p.m.lathe([[0.07, 0, gold], [0.05, 0.05, gold], [0, 0.06, gold]], 0, 1.55, -0.12, 9);
  p.b.box(0.2, 0.02, 0.2, 0, 0.53, -0.14, cloth);
  board(p, '试吃专场', 0.9, 0.2, 0.45, 0.2, 0, -0.1);
  topper(p, 0, 1.6, -0.12, 0.9);
}

/** 冰淇淋推车：大轮子、粉蓝条纹棚、棚顶一支三球大甜筒 */
function ice(p: Ctx) {
  const { gold, cloth } = p.C;
  const pink = '#ff9cc2';
  const sky = '#8fd6f7';
  const W = 1.5;
  const D = 0.68;
  p.b.box(W, 0.44, D, 0, 0.2, 0, '#ffd3e3', 0.06);
  p.b.box(W + 0.02, 0.1, D + 0.02, 0, 0.17, 0, cloth, 0.03);
  p.m.box(W + 0.05, 0.035, D + 0.05, 0, 0.27, 0, gold, 0.012);
  for (let i = 0; i < 5; i++) p.b.box(0.15, 0.24, 0.012, (i - 2) * 0.28, 0.34, D / 2 + 0.002, i % 2 ? WHITE : sky, 0);
  p.b.box(W + 0.1, 0.06, D + 0.1, 0, 0.62, 0, WHITE, 0.025);
  p.m.box(W + 0.12, 0.025, D + 0.12, 0, 0.62, 0, gold, 0.01);
  for (const x of [-0.5, 0.5]) for (const z of [D / 2 + 0.05, -D / 2 - 0.05]) wheel(p, x, z, 0.24, 4);
  // 推把
  p.m.at(-W / 2 - 0.03, 0.5, 0, 0, () => p.m.box(0.18, 0.04, D * 0.8, -0.06, 0, 0, gold, 0.015), 1, 0, 0.3);
  // 六桶冰淇淋
  const cs = ['#ff8fb4', '#fff0c4', '#8b5a3c', '#9fe3c0', '#c8a4f2', '#ffb35c'];
  for (let i = 0; i < 6; i++) {
    const x = ((i % 3) - 1) * 0.42;
    const z = i < 3 ? 0.17 : -0.17;
    p.b.lathe([[0.15, 0, '#dfe9ec'], [0.17, 0.05, '#dfe9ec'], [0.14, 0.05, cs[i]]], x, 0.67, z, 12);
    p.b.ball(0.145, 0.11, 0.145, x, 0.7, z, cs[i], 9, 4, 0, 0.5);
    p.b.ball(0.075, 0.07, 0.075, x + 0.03, 0.8, z, cs[i], 7, 5);
  }
  good(p, 'ice1', -0.42, 0.69, 0.36, 0.7);
  // 四根柱子撑着双坡条纹棚
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.m.box(0.04, 0.6, 0.04, x * (W / 2 - 0.03), 0.66, z * (D / 2 - 0.05), gold, 0.01);
  awning(p.b, W + 0.16, -0.06, D / 2 + 0.1, 1.42, 1.23, 8, [pink, WHITE]);
  p.b.at(0, 0, -0.12, Math.PI, () => awning(p.b, W + 0.16, -0.06, D / 2 - 0.02, 1.42, 1.23, 8, [WHITE, pink]));
  p.m.box(W + 0.18, 0.045, 0.06, 0, 1.4, -0.06, gold, 0.015);
  board(p, '冰淇淋车', 0.86, 1.13, D / 2 + 0.13, 0.19, 0, -0.35);
  // 大甜筒
  p.b.at(0.02, 1.38, -0.08, 0.2, () => {
    fan(p.b, [[0.06, 0], [0.21, 0.34], [0.23, 0.36], [0.23, 0.42]], 14, ['#e9a552', '#d98c3a']);
    p.b.ball(0.24, 0.2, 0.24, 0, 0.5, 0, '#ff8fb4', 12, 7);
    p.b.ball(0.155, 0.15, 0.155, -0.11, 0.7, 0.05, '#fff3cf', 10, 7);
    p.b.ball(0.155, 0.15, 0.155, 0.12, 0.71, -0.02, '#9fe3c0', 10, 7);
    for (let i = 0; i < 8; i++) p.b.box(0.045, 0.016, 0.016, Math.sin(i * 2.1) * 0.2, 0.5 + (i % 3) * 0.05, 0.12 + Math.cos(i * 2.1) * 0.09, ['#ffd23f', '#4fb0ff', '#ffffff'][i % 3]);
    if (p.L === 3) p.b.ball(0.06, 0.06, 0.06, 0, 0.87, 0.02, '#e4242f', 7, 5);
  }, 0.95);
  topper(p, 0.02, 2.14, -0.08, 0.72);
}

const DRAW: Record<KindId, (p: Ctx) => void> = { snack, drink, promo, chill, bulk, daily, fresh, ice };

export function sigModel(a: Atlas, kind: KindId, L: Look): FixtureModel {
  return assemble(a, `sig/${kind}/${L}`, L, (p) => {
    const c = p as Ctx;
    c.L = L;
    c.C = PAL[L];
    DRAW[kind](c);
    // 顶多高直接量，小图取景、浮字都靠它
    let top = p.gem ? p.gem.y + p.gem.s * 0.15 : 0;
    for (const g of [p.b, p.m]) for (let i = 1; i < g.pos.length; i += 3) top = Math.max(top, g.pos[i]);
    return top;
  });
}
