import * as THREE from 'three';
import type { Theme } from '../game/levels';
import type { Board } from '../game/types';
import { FONT, type MakeCanvas } from './atlas';
import { Geo } from './geo';
import type { Materials } from './materials';
import { blobTexture, canvasTex } from './tex';

/** 门口的前脸：门在哪儿、招牌挂在哪儿、招牌那段有多宽。都是以店中心为原点 */
export function frontOf(b: Board) {
  const X = b.cols / 2;
  const door = b.doorX + b.doorW / 2 - X;
  const left = b.doorX;
  const right = b.cols - b.doorX - b.doorW;
  const side = left > right ? -1 : 1;
  const room = Math.max(left, right);
  return { door, sign: side < 0 ? -X + room / 2 : X - room / 2, w: Math.min(room - 0.35, 3.9), side };
}

interface Town {
  /** 地砖缝、几种砖色、砖长和砖高（64 的倍数） */
  joint: string;
  pave: string[];
  tile: [number, number];
  curb: string;
  road: string;
  mark: string;
  shops: { t: string; bg: string; ink: string; wall: string; trim: string; h: number }[];
  leaf: [string, string, string];
  /** 这条街的光：给太阳光和天光上一层色 */
  sun: string;
  sky: string;
  /** 橱窗的灯最暗也有几成 */
  lit: number;
}

/** 四家店开在四条不同的街上 */
const TOWNS: Record<Theme, Town> = {
  // 街角：老街坊，绿树、小吃店、红砖人行道
  corner: {
    joint: '#c9ab8c', pave: ['#ecd3b6', '#f1dbc0', '#e6c9a9', '#f3e0c8', '#ead0b0'], tile: [128, 64], curb: '#fff6e4', road: '#6f7c8c', mark: '#fff4d8',
    shops: [
      { t: '面包房', bg: '#d9622b', ink: '#fff4dc', wall: '#ffd685', trim: '#fff0cf', h: 4.2 },
      { t: '书屋', bg: '#3c64b8', ink: '#ffffff', wall: '#a9bdec', trim: '#eef2ff', h: 5 },
      { t: '茶饮', bg: '#23946c', ink: '#fffbe6', wall: '#ffbfcc', trim: '#fff0f0', h: 4 },
      { t: '花店', bg: '#e2607c', ink: '#fff6f8', wall: '#bfe2b8', trim: '#f5ffef', h: 4.8 },
    ],
    leaf: ['#5fae3f', '#469236', '#7cc552'], sun: '#ffffff', sky: '#ffffff', lit: 0,
  },
  // 早市：草地石板路，一溜菜摊
  fresh: {
    joint: '#8fbf5a', pave: ['#e6dfc4', '#eee8d0', '#dcd4b6', '#f0ead6', '#e2dabf'], tile: [128, 128], curb: '#e9d9ae', road: '#c79f6b', mark: '#e2c08e',
    shops: [
      { t: '豆腐坊', bg: '#8a5a2e', ink: '#fff4dc', wall: '#fbeccb', trim: '#b97a3f', h: 2.7 },
      { t: '早点铺', bg: '#d9622b', ink: '#fffbe6', wall: '#ffe0a8', trim: '#a9672f', h: 2.7 },
      { t: '鲜花铺', bg: '#d14f7c', ink: '#fff6f8', wall: '#fde3ea', trim: '#c07a4a', h: 2.7 },
      { t: '果蔬行', bg: '#4c8f2f', ink: '#fffbe6', wall: '#e3f0c4', trim: '#9a6a36', h: 2.7 },
    ],
    leaf: ['#7cbf3a', '#5da32f', '#a2d850'], sun: '#fff6d8', sky: '#f4ffe6', lit: 0,
  },
  // 大卖场：物流园，水泥地、集装箱、黄线
  bulk: {
    joint: '#a4b1bd', pave: ['#c6d0d9', '#cdd6de', '#c0cbd5', '#d2dae1', '#c8d2da'], tile: [256, 128], curb: '#ffc93a', road: '#56616f', mark: '#ffd34d',
    shops: [
      { t: '货运站', bg: '#234b86', ink: '#ffffff', wall: '#9fb7d3', trim: '#5f7fa8', h: 3.6 },
      { t: '五金行', bg: '#e07a1e', ink: '#fffbe6', wall: '#e3e8ec', trim: '#8fa0b2', h: 3.6 },
      { t: '修车铺', bg: '#c23a32', ink: '#ffffff', wall: '#c4d4e2', trim: '#6e879f', h: 3.6 },
      { t: '仓库', bg: '#3f5c78', ink: '#ffe9a8', wall: '#b9cbdb', trim: '#7890a8', h: 3.6 },
    ],
    leaf: ['#4f9a5c', '#3c824b', '#6fb673'], sun: '#f4f8ff', sky: '#e8f1ff', lit: 0,
  },
  // 旗舰店：灯火通明的大马路，深色地砖、霓虹招牌
  flagship: {
    joint: '#5b4a78', pave: ['#7d6a9c', '#8573a5', '#75628f', '#8d7bad', '#806da0'], tile: [128, 128], curb: '#ffd98a', road: '#3a3357', mark: '#ffe3a0',
    shops: [
      { t: '大剧院', bg: '#c01f4a', ink: '#fff0b8', wall: '#5a3f8f', trim: '#ffcf6a', h: 5.2 },
      { t: '钟表行', bg: '#17706a', ink: '#fff0b8', wall: '#3f4f96', trim: '#ffcf6a', h: 6 },
      { t: '西餐厅', bg: '#a8590a', ink: '#fff6d8', wall: '#7a3c74', trim: '#ffcf6a', h: 5 },
      { t: '珠宝行', bg: '#6a3fd0', ink: '#ffffff', wall: '#33518c', trim: '#ffcf6a', h: 5.8 },
    ],
    leaf: ['#3f9a78', '#2f7f66', '#63bd8e'], sun: '#fff0e0', sky: '#efe4ff', lit: 0.75,
  },
};

type V = [number, number, number];

// ---------- 小零件 ----------

function tree(g: Geo, x: number, z: number, s: number, c: [string, string, string], fruit = '') {
  g.at(x, 0, z, x * 7, () => {
    g.lathe([[0.16, -0.08, '#8a5a34'], [0.1, 0.9, '#8a5a34']], 0, 0, 0, 7);
    g.ball(0.82, 0.74, 0.82, 0, 1.45, 0, c[0], 11, 8);
    g.ball(0.56, 0.5, 0.56, 0.48, 1.2, 0.24, c[1], 9, 7);
    g.ball(0.52, 0.46, 0.52, -0.42, 1.85, 0.18, c[2], 9, 7);
    if (fruit) for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      g.ball(0.1, 0.1, 0.1, Math.sin(a) * 0.62, 1.5 + ((i * 0.37) % 1) * 0.6, Math.cos(a) * 0.62 + 0.1, fruit, 6, 5);
    }
  }, s);
}

/** 大马路边的棕榈：一眼就不是老街 */
function palm(g: Geo, l: Geo, x: number, z: number, s: number, c: [string, string, string]) {
  g.at(x, 0, z, x, () => {
    g.lathe([[0.15, -0.08, '#a9784a'], [0.1, 0.7, '#8f6238'], [0.085, 1.7, '#a9784a']], 0, 0, 0, 7);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.at(0, 1.72, 0, a, () => {
        g.at(0, 0.1, 0.32, 0, () => g.ball(0.13, 0.04, 0.36, 0, 0, 0, c[i % 3], 6, 4), 1, -0.15);
        g.at(0, 0, 0.8, 0, () => g.ball(0.11, 0.035, 0.3, 0, 0, 0, c[(i + 1) % 3], 6, 4), 1, 0.65);
      });
    }
  }, s);
  // 树干上缠着灯
  for (let i = 0; i < 9; i++) l.ball(0.04, 0.04, 0.04, x + Math.sin(i * 1.7) * 0.13 * s, (0.15 + i * 0.17) * s, z + Math.cos(i * 1.7) * 0.13 * s, '#ffe08a', 5, 4);
}

function planter(g: Geo, x: number, z: number, w: number, box: string, blooms: string[]) {
  g.box(w, 0.3, 0.4, x, -0.08, z, box, 0.03);
  g.box(w - 0.08, 0.04, 0.32, x, 0.2, z, '#5a3c22');
  const n = Math.floor(w / 0.17);
  for (let i = 0; i < n; i++) {
    const u = x - w / 2 + 0.1 + (i * (w - 0.2)) / Math.max(1, n - 1);
    g.ball(0.11, 0.1, 0.11, u, 0.27, z + (i % 2 ? 0.07 : -0.07), i % 2 ? '#5fae3f' : '#7cc552', 6, 4);
    g.ball(0.065, 0.055, 0.065, u, 0.37, z + (i % 2 ? 0.07 : -0.07), blooms[i % blooms.length], 6, 4);
  }
}

function pot(g: Geo, x: number, z: number, c = '#d9703a') {
  g.at(x, 0, z, x, () => {
    g.lathe([[0.17, -0.08, c], [0.23, 0.2, c], [0.25, 0.2, c], [0.25, 0.27, c], [0, 0.26, '#5a3c22']], 0, 0, 0, 10);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.at(Math.sin(a) * 0.1, 0.42, Math.cos(a) * 0.1, a, () => g.ball(0.08, 0.28, 0.05, 0, 0.05, 0.02, i % 2 ? '#4fa64a' : '#69bd52', 7, 6), 1, 0.5);
    }
  });
}

/** 一箱水果，斜着给人看 */
function crate(g: Geo, x: number, z: number, wood: string, fruit: string, h = 0.12) {
  g.box(0.62, h, 0.46, x, -0.08, z, wood, 0.01);
  g.at(x, h - 0.06, z, 0, () => {
    g.box(0.6, 0.12, 0.46, 0, 0, 0, wood, 0.012);
    g.box(0.54, 0.02, 0.4, 0, 0.115, 0, '#5a3c22');
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) g.ball(0.075, 0.07, 0.075, (i - 1.5) * 0.135, 0.15, (j - 1) * 0.13, fruit, 6, 4);
  }, 1, 0.22);
}

function bench(g: Geo, x: number, z: number, ry: number) {
  g.at(x, -0.08, z, ry, () => {
    for (let i = 0; i < 3; i++) g.box(1.3, 0.035, 0.1, 0, 0.26, -0.13 + i * 0.12, '#b5713c', 0.01);
    for (let i = 0; i < 2; i++) g.box(1.3, 0.1, 0.03, 0, 0.36 + i * 0.13, -0.2, '#b5713c', 0.01);
    for (const s of [-1, 1]) g.box(0.05, 0.58, 0.34, s * 0.55, 0, -0.04, '#2f4640', 0.01);
  });
}

function bike(g: Geo, x: number, z: number, ry: number, c: string) {
  g.at(x, -0.08, z, ry, () => {
    for (const s of [-1, 1]) g.at(s * 0.36, 0.24, 0, 0, () => g.lathe([[0.2, -0.02, '#2b2f33'], [0.24, -0.02, '#2b2f33'], [0.24, 0.02, '#2b2f33'], [0.2, 0.02, '#2b2f33'], [0.2, -0.02, '#2b2f33']], 0, 0, 0, 14), 1, Math.PI / 2);
    g.at(0, 0.24, 0, 0, () => g.box(0.5, 0.045, 0.045, -0.12, 0.12, 0, c), 1, 0, 0.25);
    g.at(0.1, 0.24, 0, 0, () => g.box(0.045, 0.34, 0.045, 0, 0, 0, c), 1, 0, -0.35);
    g.box(0.045, 0.34, 0.045, -0.36, 0.24, 0, c);
    g.box(0.04, 0.04, 0.4, -0.36, 0.58, 0, '#2b2f33');
    g.box(0.22, 0.05, 0.12, 0.2, 0.58, 0, '#5b3216', 0.02);
    g.box(0.24, 0.17, 0.26, -0.58, 0.42, 0, '#d8b06a', 0.02);
  });
}

/** 立在人行道上的小黑板 */
function easel(g: Geo, x: number, z: number, frame: string, chalk: string) {
  g.at(x, -0.08, z, 0.15, () => {
    g.at(0, 0, 0.1, 0, () => {
      g.box(0.5, 0.66, 0.04, 0, 0, 0, frame, 0.015);
      g.box(0.4, 0.5, 0.05, 0, 0.09, 0, '#2c4a40');
      for (let i = 0; i < 3; i++) g.box(0.28 - i * 0.05, 0.05, 0.056, -0.02, 0.44 - i * 0.12, 0, i ? '#fff6e2' : chalk);
    }, 1, -0.42);
  });
}

function pallet(g: Geo, x: number, z: number, n: number, seed: number) {
  g.at(x, -0.08, z, 0, () => {
    g.box(0.95, 0.1, 0.8, 0, 0, 0, '#c9a678');
    const c = ['#cf9250', '#d9a466', '#c4843f'];
    for (let y = 0; y < n; y++) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      if (y === n - 1 && (i + j + seed) % 3 === 0) continue;
      g.box(0.43, 0.3, 0.36, (i - 0.5) * 0.46, 0.1 + y * 0.31, (j - 0.5) * 0.39, c[(i + j * 2 + y + seed) % 3], 0.012);
      g.box(0.08, 0.305, 0.365, (i - 0.5) * 0.46, 0.1 + y * 0.31, (j - 0.5) * 0.39, '#f4dfb4');
    }
  });
}

function cones(g: Geo, x: number, z: number, n: number, dx: number) {
  for (let i = 0; i < n; i++) {
    g.box(0.26, 0.03, 0.26, x + i * dx, -0.08, z, '#e2581c');
    g.lathe([[0.1, -0.05, '#ff7a2a'], [0.075, 0.08, '#ff7a2a'], [0.055, 0.18, '#ffffff'], [0.02, 0.3, '#ff7a2a'], [0, 0.31, '#ff7a2a']], x + i * dx, 0, z, 9);
  }
}

function container(g: Geo, x: number, z: number, w: number, c: string, deep: string, y = -0.08) {
  g.box(w, 1.15, 1.2, x, y, z, c, 0.03);
  const n = Math.floor(w / 0.24);
  for (let i = 0; i < n; i++) g.box(0.09, 1.0, 0.03, x - w / 2 + 0.16 + (i * (w - 0.3)) / Math.max(1, n - 1), y + 0.07, z + 0.605, deep);
  for (let i = 0; i < n; i++) g.box(0.09, 0.025, 1.08, x - w / 2 + 0.16 + (i * (w - 0.3)) / Math.max(1, n - 1), y + 1.15, z, deep);
}

/** 一栋小楼。招牌往上仰一点，俯着看也读得出 */
function building(g: Geo, l: Geo, n: Geo, q: Town['shops'][number], i: number, x: number, z: number, w: number, look: Theme) {
  const h = q.h;
  const uv = { u0: 0, u1: 1, v0: 1 - (i + 1) / 4, v1: 1 - i / 4 };
  g.at(x, 0, z, 0, () => {
    g.box(w, h, 3, 0, -0.08, -1.5, q.wall, 0.06);
    if (look === 'fresh') {
      // 小瓦房：斜屋顶朝着街
      const y = h - 0.15;
      for (let k = 0; k < 7; k++) {
        const a = k / 7;
        const b = (k + 1) / 7;
        const p = (u: number, s: number): V => [(s * (w + 0.1)) / 2, y + 0.1 + u * 0.9, 0.05 - u * 2.2];
        g.quad(p(a, -1), p(a, 1), p(b, 1), p(b, -1), k % 2 ? q.trim : '#d08a52');
      }
    } else {
      g.box(w + 0.16, 0.2, 3.16, 0, h - 0.08, -1.5, q.trim, 0.05);
      if (look === 'bulk') for (let k = 0; k < 9; k++) g.box(0.05, h - 1.6, 0.05, -w / 2 + 0.3 + (k * (w - 0.6)) / 8, 1.5, 0.01, q.trim);
      if (look === 'flagship') for (const s of [-1, 1]) g.box(0.12, h, 0.1, s * (w / 2 - 0.08), 0, 0.03, q.trim, 0.02);
    }
    if (look === 'bulk') {
      // 卷帘门，两边黄黑警示条
      g.box(w * 0.62, 1.3, 0.06, 0, -0.08, 0.01, '#dfe6ec');
      for (let k = 0; k < 6; k++) g.box(w * 0.62, 0.03, 0.08, 0, 0.1 + k * 0.2, 0.01, '#aab8c4');
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) g.box(0.16, 0.215, 0.1, s * (w * 0.31 + 0.08), -0.08 + k * 0.215, 0.02, k % 2 ? '#2b2f33' : '#ffc93a');
    } else {
      g.box(w - 0.6, 1.05, 0.06, 0, 0.2, 0.02, '#bfe4ee', 0.02);
      for (let k = 0; k < 4; k++) g.box(0.06, 1.05, 0.1, -w / 2 + 0.35 + (k * (w - 0.7)) / 3, 0.2, 0.02, q.trim);
      // 条纹雨棚
      const m = 8;
      for (let k = 0; k < m; k++) {
        const a = -w / 2 + 0.1 + (k * (w - 0.2)) / m;
        const b = a + (w - 0.2) / m;
        const c = k % 2 ? '#fffaf0' : q.bg;
        g.quad([a, 1.12, 0.85], [b, 1.12, 0.85], [b, 1.5, 0.02], [a, 1.5, 0.02], c);
        g.quad([a, 0.98, 0.85], [b, 0.98, 0.85], [b, 1.12, 0.85], [a, 1.12, 0.85], c);
      }
    }
    g.at(0, 1.52, 0.5, 0, () => g.box(w - 0.3, 0.66, 0.08, 0, 0, 0, q.trim, 0.03), 1, -0.6);
    if (look !== 'fresh') for (let f = 0; f < 2; f++) for (let k = 0; k < 2; k++) {
      const y = 2.62 + f * 1.25;
      if (y + 0.8 > h || look === 'bulk') continue;
      const xx = (k - 0.5) * 1.5;
      g.box(0.86, 0.9, 0.06, xx, y - 0.04, 0.01, look === 'flagship' ? q.trim : '#fffaf0', 0.02);
      g.box(0.7, 0.76, 0.08, xx, y + 0.03, 0.01, '#a9d8ea');
      if (look === 'corner') {
        g.box(0.9, 0.14, 0.24, xx, y - 0.18, 0.1, '#b5713c', 0.02);
        for (let j = 0; j < 4; j++) g.ball(0.11, 0.1, 0.11, xx - 0.3 + j * 0.2, y + 0.02, 0.14, ['#ff8fa8', '#7cc55a', '#ffd34d', '#7cc55a'][j], 6, 5);
      }
    }
  });
  n.at(x, 1.555, z + 0.5, 0, () => {
    const W = w - 0.42;
    n.quad([-W / 2, 0, 0.05], [W / 2, 0, 0.05], [W / 2, 0.58, 0.05], [-W / 2, 0.58, 0.05], '#ffffff', uv);
  }, 1, -0.6);
  l.at(x, 0, z, 0, () => {
    if (look !== 'bulk') l.quad([-w / 2 + 0.35, 0.22, 0.09], [w / 2 - 0.35, 0.22, 0.09], [w / 2 - 0.35, 1.2, 0.09], [-w / 2 + 0.35, 1.2, 0.09], '#ffffff');
    if (look !== 'fresh' && look !== 'bulk') for (let f = 0; f < 2; f++) for (let k = 0; k < 2; k++) {
      const y = 2.65 + f * 1.25;
      if (y + 0.8 > h || (i + f + k) % 3 === 0) continue;
      const xx = (k - 0.5) * 1.5;
      l.quad([xx - 0.34, y, 0.1], [xx + 0.34, y, 0.1], [xx + 0.34, y + 0.74, 0.1], [xx - 0.34, y + 0.74, 0.1], '#ffffff');
    }
    // 霓虹边：绕着招牌一圈灯泡
    if (look === 'flagship') for (let k = 0; k < 11; k++) l.at(0, 1.52, 0.5, 0, () => l.ball(0.05, 0.05, 0.05, -w / 2 + 0.25 + (k * (w - 0.5)) / 10, 0.7, 0.05, k % 2 ? '#fff3c0' : '#ffb0d8', 5, 4), 1, -0.6);
  });
}

/** 摊位：四根杆撑着条纹布，下面三箱果蔬 */
function stall(g: Geo, x: number, z: number, c: string, fruits: string[]) {
  const W = 2.1;
  for (const s of [-1, 1]) {
    g.box(0.06, 1.25, 0.06, x + s * (W / 2 - 0.05), -0.08, z - 0.42, '#a9672f');
    g.box(0.06, 0.9, 0.06, x + s * (W / 2 - 0.05), -0.08, z + 0.1, '#a9672f');
  }
  for (let k = 0; k < 7; k++) {
    const a = x - W / 2 + (k * W) / 7;
    const b = a + W / 7;
    g.quad([a, 0.8, z + 0.14], [b, 0.8, z + 0.14], [b, 1.2, z - 0.6], [a, 1.2, z - 0.6], k % 2 ? '#fffaf0' : c);
    g.quad([a, 0.68, z + 0.14], [b, 0.68, z + 0.14], [b, 0.8, z + 0.14], [a, 0.8, z + 0.14], k % 2 ? '#fffaf0' : c);
  }
  fruits.forEach((f, i) => crate(g, x + (i - 1) * 0.68, z + 0.34, '#c99a5f', f, 0.3));
}

function lamp(g: Geo, l: Geo, x: number, z: number, look: Theme) {
  if (look === 'bulk') {
    g.lathe([[0.1, -0.08, '#ffc93a'], [0.06, 0.2, '#5f6f80'], [0.05, 1.7, '#5f6f80']], x, 0, z, 7);
    g.box(0.5, 0.08, 0.2, x, 1.7, z, '#5f6f80', 0.02);
    l.box(0.42, 0.03, 0.16, x, 1.66, z, '#ffffff', 0, undefined, '');
    return;
  }
  const c = look === 'flagship' ? '#e0a83a' : look === 'fresh' ? '#8a5a2e' : '#1f4a40';
  g.lathe([[0.1, -0.08, c], [0.055, 0.16, c], [0.045, 1.6, c]], x, 0, z, 8);
  for (const s of look === 'flagship' ? [-0.22, 0.22] : [0]) {
    g.ball(0.18, 0.16, 0.18, x + s, 1.72, z, '#fff3c4', 9, 6);
    g.ball(0.2, 0.11, 0.2, x + s, 1.8, z, c, 9, 4, 0, 0.5);
    l.ball(0.27, 0.24, 0.27, x + s, 1.71, z, '#ffffff', 9, 6);
  }
}

/** 店外街景：按店面大小和主题现搭，全部合成一块，三四次绘制 */
export class Street {
  readonly group = new THREE.Group();
  private night: THREE.MeshBasicMaterial;
  private pool: THREE.MeshBasicMaterial;
  private town: Town;
  private own: { dispose(): void }[] = [];
  private tint = new THREE.Color();

  constructor(m: Materials, make: MakeCanvas, board: Board, theme: Theme) {
    const town = (this.town = TOWNS[theme]);
    const X = board.cols / 2;
    const Z = board.rows / 2;
    const f = frontOf(board);
    const [tw, th] = town.tile;
    const paving = canvasTex(make, 512, 512, (c) => {
      c.fillStyle = town.joint;
      c.fillRect(0, 0, 512, 512);
      const gap = theme === 'fresh' ? 7 : 2.5;
      for (let r = 0; r < 512 / th; r++) for (let i = -1; i < 512 / tw; i++) {
        c.fillStyle = town.pave[(r * 3 + i * 7 + 40) % 5];
        c.beginPath();
        c.roundRect(i * tw + (r % 2) * (tw / 2) + gap, r * th + gap, tw - gap * 2, th - gap * 2, theme === 'fresh' ? 20 : 3);
        c.fill();
      }
    }, true);
    paving.repeat.set(9, 9);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(36, 36).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paving, roughness: 0.95 }));
    ground.position.y = -0.09;
    ground.receiveShadow = true;
    this.group.add(ground);
    const names = canvasTex(make, 512, 512, (c) => {
      town.shops.forEach((q, i) => {
        c.fillStyle = q.bg;
        c.fillRect(0, i * 128, 512, 128);
        c.fillStyle = q.ink;
        c.font = `900 96px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        [...q.t].forEach((ch, k, all) => c.fillText(ch, 256 + (k - (all.length - 1) / 2) * 128, i * 128 + 68));
      });
    });
    const signMat = new THREE.MeshStandardMaterial({ map: names, roughness: 0.7, emissive: '#ffffff', emissiveMap: names, emissiveIntensity: theme === 'flagship' ? 0.45 : 0 });
    this.night = new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    // 路灯照在地上的一圈光
    const blob = blobTexture(make);
    this.pool = new THREE.MeshBasicMaterial({ map: blob, color: '#ffc46a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });

    const g = new Geo();
    const l = new Geo();
    const n = new Geo();
    const slab = (x: number, z: number, w: number, d: number, y: number, c: string) => g.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], c);
    // 后面：一排铺子贴着店，抬头就看见
    const back = -Z - 2.25;
    const wide = theme === 'bulk' ? 4.4 : 3.5;
    for (let i = -2; i <= 2; i++) building(g, l, n, town.shops[(i + 6) % 4], (i + 6) % 4, i * (wide + 0.12) + (theme === 'bulk' ? 1.2 : 0.5), back, wide, theme);
    const enter = board.entryX + 0.5 - X;
    // 铺子和店之间的小巷：顾客就从这儿来，给进门的人留出路
    const spots = [-X - 0.4, -X * 0.42, 0.25, X * 0.45, X + 0.4].filter((x) => Math.abs(x - enter) > 1.15);
    spots.forEach((x, i) => {
      const z = -Z - 1.05;
      if (theme === 'corner') {
        if (i % 2) planter(g, x, z + 0.1, 1.1, '#b5713c', ['#ff8fa8', '#ffd34d', '#ffffff']);
        else tree(g, x, z - 0.05, 0.62, town.leaf);
      } else if (theme === 'fresh') {
        if (i % 2) stall(g, x, z - 0.1, ['#e8604c', '#5a9a35'][(i >> 1) % 2], [['#ff941f', '#e2342f', '#ffc91f'], ['#a9d65c', '#8a4fc0', '#ff7d24']][(i >> 1) % 2]);
        else tree(g, x, z - 0.05, 0.6, town.leaf, i % 4 ? '#ff941f' : '#e2342f');
      } else if (theme === 'bulk') {
        if (i % 2) container(g, x, z - 0.35, 2.1, ['#e8743a', '#3a6fb8'][(i >> 1) % 2], ['#c65a24', '#2c568f'][(i >> 1) % 2]);
        else pallet(g, x, z, 2, i);
      } else if (i % 2) {
        g.lathe([[0.3, -0.08, '#e0a83a'], [0.36, 0.2, '#e0a83a'], [0.3, 0.24, '#5a3c22']], x, 0, z, 12);
        g.ball(0.36, 0.34, 0.36, x, 0.5, z, '#3f9a78', 10, 7);
        for (let k = 0; k < 8; k++) l.ball(0.04, 0.04, 0.04, x + Math.sin(k * 2.4) * 0.33, 0.36 + (k % 4) * 0.12, z + Math.cos(k * 2.4) * 0.33, '#fff0b8', 5, 4);
      } else palm(g, l, x, z - 0.1, 0.72, town.leaf);
    });
    // 两边：露出来的只有窄窄一条，种一溜矮树
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = -Z + 0.8 + i * 2.6;
      const x = s * (X + 1.35);
      if (theme === 'bulk') pallet(g, x, z, 1 + (i % 2), i);
      else if (theme === 'flagship') palm(g, l, x + s * 0.4, z, 0.7, town.leaf);
      else tree(g, x + s * 0.3, z, 0.6 + (i % 2) * 0.1, town.leaf, theme === 'fresh' ? ['#e2342f', '#ff941f'][i % 2] : '');
    }

    // 前面：人行道窄一点，马路顶到跟前
    const curb = Z + 2.55;
    g.box(36, 0.1, 0.2, 0, -0.1, curb, town.curb, 0.03);
    slab(0, curb + 5.1, 36, 10, -0.075, town.road);
    if (theme === 'bulk') for (let i = -14; i < 14; i++) slab(i * 0.8, curb, 0.4, 0.2, 0.004, '#2b2f33');
    // 门口正对着斑马线；乡下土路没有，铺几块踏脚石
    for (let i = -4; i <= 4; i++) {
      if (theme === 'fresh') {
        if (i % 2 === 0) g.lathe([[0.34, -0.07, '#e6dfc4'], [0.3, -0.045, '#eee8d0'], [0, -0.04, '#eee8d0']], f.door + (i % 4 ? 0.35 : -0.35), 0, curb + 0.7 + (i + 4) * 0.42, 8);
      } else if (Math.abs(i) < 3) slab(f.door + i * 0.62, curb + 2, 0.34, 3, -0.065, town.mark);
    }
    for (let i = -6; i < 7; i++) {
      const x = i * 2.6;
      if (Math.abs(x - f.door) > 2.3) slab(x, curb + 2.05, 1.3, 0.13, -0.066, town.mark);
    }
    if (theme === 'fresh') for (let i = 0; i < 26; i++) {
      // 路边一溜青草和野花
      const x = -9 + i * 0.72;
      if (Math.abs(x - f.door) < 0.9) continue;
      g.ball(0.2, 0.13, 0.16, x, -0.04, curb - 0.02 + (i % 3) * 0.07, i % 2 ? '#7cbf3a' : '#93cf4c', 6, 4);
      if (i % 2) g.ball(0.05, 0.05, 0.05, x + 0.08, 0.1, curb + 0.04, ['#ffffff', '#ffd34d', '#ff93ab'][i % 3], 5, 4);
    }
    const z1 = Z + 1.25;
    const far = f.side; // 招牌那一侧
    const mid = f.sign;
    const w = f.w / 2;
    if (theme === 'corner') {
      planter(g, mid - w * 0.45, z1 + 0.25, 1.15, '#c98a4c', ['#ff8fa8', '#ffd34d', '#ffffff']);
      if (f.w > 3) bike(g, mid + far * (w * 0.62), z1 + 0.42, 0.12, '#2aa876');
      easel(g, f.door - far * 1.35, z1 + 0.55, '#b5713c', '#ffd34d');
      pot(g, f.door + far * 1.3, z1 + 0.55);
    } else if (theme === 'fresh') {
      ['#e2342f', '#ff941f', '#8bc34a', '#ffc91f'].slice(0, w > 1.6 ? 4 : 3).forEach((c, i, all) => crate(g, mid + (i - (all.length - 1) / 2) * 0.72, z1 + 0.22, '#c99a5f', c));
      g.lathe([[0.2, -0.08, '#c98a4c'], [0.24, 0.16, '#c98a4c'], [0.2, 0.17, '#5a3c22']], f.door - far * 1.4, 0, z1 + 0.1, 10);
      for (let i = 0; i < 7; i++) g.ball(0.07, 0.07, 0.07, f.door - far * 1.4 + Math.sin(i * 2.4) * 0.13, 0.32 + (i % 3) * 0.06, z1 + 0.1 + Math.cos(i * 2.4) * 0.13, ['#ff8fa8', '#ffffff', '#ffd34d'][i % 3], 6, 5);
      easel(g, f.door + far * 1.5, z1 + 0.35, '#a9672f', '#aef07a');
    } else if (theme === 'bulk') {
      pallet(g, mid - w * 0.5, z1 + 0.35, 2, 1);
      pallet(g, mid + w * 0.42, z1 + 0.35, 1, 0);
      cones(g, f.door - far * 1.35, z1 - 0.1, 2, 0.0001);
      cones(g, f.door - far * 1.35, z1 + 0.75, 1, 1);
      cones(g, f.door + far * 1.4, z1 + 0.75, 1, 1);
      // 停车线
      for (let i = -4; i < 5; i++) slab(i * 1.5, curb + 3.6, 0.09, 2, -0.066, '#ffffff');
    } else {
      // 红毯一直铺到马路边，两排金柱子
      g.box(1.5, 0.02, 2.0, f.door, -0.088, Z + 1.3, '#ffcf5a');
      g.box(1.34, 0.024, 2.0, f.door, -0.088, Z + 1.3, '#c01f3c');
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const z = Z + 0.55 + i * 0.75;
        g.lathe([[0.1, -0.08, '#ffc62e'], [0.03, -0.04, '#ffc62e'], [0.028, 0.4, '#ffc62e'], [0.06, 0.45, '#ffe08a'], [0, 0.5, '#ffe08a']], f.door + s * 0.92, 0, z, 8);
        if (i < 2) g.box(0.045, 0.045, 0.75, f.door + s * 0.92, 0.3, z + 0.37, '#c22338');
      }
      for (const s of [-1, 1]) {
        g.lathe([[0.26, -0.08, '#e0a83a'], [0.32, 0.16, '#e0a83a'], [0.26, 0.2, '#5a3c22']], mid + s * w * 0.62, 0, z1 + 0.35, 12);
        g.ball(0.32, 0.3, 0.32, mid + s * w * 0.62, 0.42, z1 + 0.35, '#3f9a78', 10, 7);
        for (let k = 0; k < 8; k++) l.ball(0.038, 0.038, 0.038, mid + s * w * 0.62 + Math.sin(k * 2.4) * 0.3, 0.3 + (k % 4) * 0.12, z1 + 0.35 + Math.cos(k * 2.4) * 0.3, '#fff0b8', 5, 4);
      }
    }
    const lamps = [-X - 0.25, X + 0.25];
    for (const x of lamps) lamp(g, l, x, curb - 0.32, theme);
    if (theme === 'corner' || theme === 'fresh') bench(g, mid, curb - 0.3, Math.PI);

    const body = new THREE.Mesh(g.build(), m.body);
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body, new THREE.Mesh(n.build(), signMat), new THREE.Mesh(l.build(), this.night));
    const pools = new Geo();
    const uv = { u0: 0, v0: 0, u1: 1, v1: 1 };
    const spill = (x: number, z: number, w2: number, d: number) => pools.quad([x - w2, -0.05, z + d], [x + w2, -0.05, z + d], [x + w2, -0.05, z - d], [x - w2, -0.05, z - d], '#ffffff', uv);
    for (const x of lamps) spill(x, curb - 0.3, 2, 1.7);
    spill(f.door, Z + 1, 2.4, 1.7);
    spill(0, back + 1, X + 2, 1.5);
    const glow = new THREE.Mesh(pools.build(), this.pool);
    glow.renderOrder = 1;
    this.group.add(glow);
    this.own.push(paving, ground.geometry, ground.material as THREE.Material, names, signMat, this.night, blob, this.pool, body.geometry);
  }

  /** 天黑以后橱窗和路灯亮起来；顺便给日光染上这条街的颜色 */
  setNight(k: number, sun: THREE.Color, sky: THREE.Color) {
    const lit = Math.max(k, this.town.lit);
    this.night.opacity = lit * 0.85;
    this.pool.opacity = lit * 0.42;
    this.pool.visible = lit > 0.01;
    sun.multiply(this.tint.set(this.town.sun));
    sky.multiply(this.tint.set(this.town.sky));
  }

  dispose() {
    for (const o of this.own) o.dispose();
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  }
}
