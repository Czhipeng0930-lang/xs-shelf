import * as THREE from 'three';
import type { Board, Dir } from '../game/types';
import type { Theme } from '../game/levels';
import { FONT, drawShopSign, type MakeCanvas } from './atlas';
import { Geo } from './geo';
import type { Materials } from './materials';

export const WALL_H = 2.15;
export const LOW_H = 0.3;

/** 纯装饰的画布贴图 */
function canvasTex(make: MakeCanvas, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) {
  const cv = make(w, h);
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function blobTexture(make: MakeCanvas) {
  return canvasTex(make, 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,.72)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}

function tree(g: Geo, x: number, z: number, s: number, tone = 0) {
  const c = [['#5fae3f', '#469236', '#7cc552'], ['#74ba45', '#549c37', '#93d25c']][tone % 2];
  g.at(x, 0, z, x * 7, () => {
    g.lathe([[0.16, 0, '#8a5a34'], [0.1, 0.9, '#8a5a34']], 0, 0, 0, 8);
    g.ball(0.82, 0.74, 0.82, 0, 1.55, 0, c[0], 12, 9);
    g.ball(0.56, 0.5, 0.56, 0.48, 1.25, 0.24, c[1], 10, 8);
    g.ball(0.52, 0.46, 0.52, -0.42, 1.95, 0.18, c[2], 10, 8);
  }, s);
}

/** 天黑后绕着树冠亮起来的小灯 */
function fairy(l: Geo, x: number, z: number, s: number) {
  l.at(x, 0, z, x * 7, () => {
    for (let i = 0; i < 16; i++) {
      const a = i * 0.98;
      const h = i / 15;
      const r = 0.42 + Math.sin(h * Math.PI) * 0.5;
      l.ball(0.045, 0.045, 0.045, Math.sin(a) * r, 1.0 + h * 1.2, Math.cos(a) * r, '#ffffff', 5, 4);
    }
  }, s);
}

/** 图鉴奖励：气球、红毯和金栏杆，摆在门口两边 */
function decorFront(g: Geo, m: Geo, cx: number, z: number, n: number) {
  if (n >= 2) for (const s of [-1, 1]) {
    const x = cx + s * 1.5;
    g.lathe([[0.09, 0, '#ffba1c'], [0.07, 0.1, '#ffba1c'], [0, 0.12, '#ffba1c']], x, 0, z + 0.22, 8);
    [['#ff5a4a', -0.17, 1.5, 0], ['#ffc62e', 0.17, 1.62, 0.02], ['#ff93ab', 0, 1.86, -0.03], ['#3cc9a0', -0.02, 1.36, 0.12]].forEach(([c, dx, y, dz]) => {
      g.ball(0.17, 0.205, 0.17, x + (dx as number), y as number, z + 0.22 + (dz as number), c as string, 12, 9);
      g.box(0.01, (y as number) - 0.28, 0.01, x + (dx as number) * 0.5, 0.1, z + 0.22 + (dz as number) * 0.5, '#fffaf0');
    });
  }
  if (n >= 4) {
    g.box(1.5, 0.018, 1.5, cx, -0.085, z + 0.72, '#ffba1c');
    g.box(1.36, 0.022, 1.5, cx, -0.085, z + 0.72, '#b3202f');
    for (const s of [-1, 1]) {
      for (const dz of [0.35, 1.3]) {
        m.lathe([[0.09, -0.08, '#ffba1c'], [0.03, -0.04, '#ffba1c'], [0.026, 0.46, '#ffba1c'], [0.05, 0.5, '#ffba1c'], [0, 0.55, '#ffe08a']], cx + s * 0.82, 0, z + dz, 10);
      }
      for (let i = 0; i < 6; i++) {
        const u = (i + 0.5) / 6;
        g.box(0.045, 0.045, 0.17, cx + s * 0.82, 0.4 - Math.sin(u * Math.PI) * 0.12, z + 0.35 + u * 0.95, '#c22338', 0.01);
      }
    }
  }
}

/** 门口的招财猫：身子和会摆的那只手分开画 */
function luckyCat(g: Geo) {
  const gold = '#ffc233';
  const deep = '#e08e0c';
  g.box(0.5, 0.12, 0.42, 0, 0, 0, '#b3202f', 0.03);
  g.box(0.54, 0.03, 0.46, 0, 0.12, 0, gold, 0.01);
  g.ball(0.24, 0.27, 0.21, 0, 0.4, 0, gold, 14, 10);
  g.ball(0.15, 0.19, 0.06, 0, 0.38, 0.17, '#fff3cf', 12, 8);
  g.ball(0.23, 0.205, 0.2, 0, 0.78, 0.01, gold, 14, 10);
  for (const s of [-1, 1]) {
    g.at(s * 0.13, 0.93, 0, 0, () => g.lathe([[0.075, 0, gold], [0.01, 0.13, gold]], 0, 0, 0, 4));
    g.ball(0.03, 0.012, 0.012, s * 0.085, 0.8, 0.2, '#3a2412', 6, 4);
    g.ball(0.036, 0.022, 0.012, s * 0.135, 0.735, 0.178, '#ff9d8a', 6, 4);
    g.ball(0.085, 0.06, 0.11, s * 0.13, 0.185, 0.14, deep, 8, 6);
  }
  g.ball(0.02, 0.014, 0.012, 0, 0.76, 0.21, '#c2452a', 6, 4);
  g.box(0.32, 0.045, 0.3, 0, 0.6, 0.02, '#d3283a', 0.02);
  g.ball(0.045, 0.045, 0.045, 0, 0.59, 0.19, '#fff0a8', 8, 6);
  g.box(0.15, 0.2, 0.03, 0.1, 0.27, 0.22, '#fff3cf', 0.01);
  g.box(0.06, 0.13, 0.034, 0.1, 0.305, 0.222, '#d3283a');
}

function pot(g: Geo, x: number, z: number) {
  g.at(x, 0, z, x, () => {
    g.lathe([[0.17, 0, '#d9703a'], [0.23, 0.28, '#d9703a'], [0.25, 0.28, '#e58449'], [0.25, 0.35, '#e58449'], [0, 0.34, '#5a3c22']], 0, 0, 0, 10);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.at(Math.sin(a) * 0.1, 0.5, Math.cos(a) * 0.1, a, () => g.ball(0.08, 0.28, 0.05, 0, 0.05, 0.02, i % 2 ? '#4fa64a' : '#69bd52', 7, 6), 1, 0.5);
    }
  });
}

function building(g: Geo, l: Geo, x: number, z: number, ry: number, w: number, h: number, wall: string, awn: string, trim: string) {
  l.at(x, 0, z, ry, () => {
    l.quad([-w / 2 + 0.35, 0.4, 0.09], [w / 2 - 0.35, 0.4, 0.09], [w / 2 - 0.35, 1.65, 0.09], [-w / 2 + 0.35, 1.65, 0.09], '#ffffff');
    for (let f = 0; f < 3; f++) for (let i = 0; i < Math.floor(w / 1.4); i++) {
      const xx = (i - (Math.floor(w / 1.4) - 1) / 2) * 1.35;
      const y = 2.98 + f * 1.35;
      if (y + 0.8 > h || (i * 2 + f * 3) % 4 === 1) continue;
      l.quad([xx - 0.3, y, 0.1], [xx + 0.3, y, 0.1], [xx + 0.3, y + 0.74, 0.1], [xx - 0.3, y + 0.74, 0.1], '#ffffff');
    }
  });
  g.at(x, 0, z, ry, () => {
    g.box(w, h, 3, 0, 0, -1.5, wall, 0.06);
    g.box(w + 0.2, 0.2, 3.2, 0, h, -1.5, trim, 0.05);
    g.box(w - 0.7, 1.35, 0.06, 0, 0.35, 0.02, '#bfe4ee', 0.02);
    for (let i = 0; i < 4; i++) g.box(0.07, 1.35, 0.1, -w / 2 + 0.45 + (i * (w - 0.9)) / 3, 0.35, 0.02, trim);
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = -w / 2 + 0.2 + (i * (w - 0.4)) / n;
      const b = a + (w - 0.4) / n;
      const c = i % 2 ? '#fffaf0' : awn;
      g.quad([a, 1.6, 0.7], [b, 1.6, 0.7], [b, 1.95, 0.02], [a, 1.95, 0.02], c);
      g.quad([a, 1.46, 0.7], [b, 1.46, 0.7], [b, 1.6, 0.7], [a, 1.6, 0.7], c);
    }
    for (let f = 0; f < 3; f++) {
      const wn = Math.floor(w / 1.4);
      for (let i = 0; i < wn; i++) {
        const xx = (i - (wn - 1) / 2) * 1.35;
        const y = 2.95 + f * 1.35;
        if (y + 0.8 > h) continue;
        g.box(0.74, 0.92, 0.06, xx, y - 0.04, 0.01, '#fffaf0', 0.02);
        g.box(0.6, 0.78, 0.08, xx, y + 0.03, 0.01, '#a9d8ea');
        g.box(0.78, 0.14, 0.22, xx, y - 0.18, 0.1, '#b5713c', 0.02);
        for (let k = 0; k < 4; k++) g.ball(0.1, 0.09, 0.1, xx - 0.27 + k * 0.18, y + 0.02, 0.12, ['#ff8fa8', '#7cc55a', '#ffd34d', '#7cc55a'][k], 6, 5);
      }
    }
  });
}

const SHOPS = [
  { t: '面包房', bg: '#d9622b', ink: '#fff4dc' },
  { t: '书屋', bg: '#3c64b8', ink: '#ffffff' },
  { t: '茶饮', bg: '#23946c', ink: '#fffbe6' },
  { t: '花店', bg: '#e2607c', ink: '#fff6f8' },
];

function bench(g: Geo, x: number, z: number, ry: number) {
  g.at(x, 0, z, ry, () => {
    for (let i = 0; i < 3; i++) g.box(1.3, 0.035, 0.1, 0, 0.26, -0.13 + i * 0.12, '#b5713c', 0.01);
    for (let i = 0; i < 2; i++) g.box(1.3, 0.1, 0.03, 0, 0.36 + i * 0.13, -0.2, '#b5713c', 0.01);
    for (const s of [-1, 1]) g.box(0.05, 0.58, 0.34, s * 0.55, 0, -0.04, '#2f4640', 0.01);
  });
}

function van(g: Geo, x: number, z: number, ry: number) {
  g.at(x, 0, z, ry, () => {
    g.box(2.1, 1.25, 1.1, -0.35, 0.22, 0, '#fff7e4', 0.08);
    g.box(2.12, 0.3, 1.12, -0.35, 0.55, 0, '#1f8f63', 0.02);
    g.box(0.85, 0.95, 1.06, 1.1, 0.22, 0, '#1f8f63', 0.12);
    g.box(0.5, 0.4, 1.08, 1.2, 0.68, 0, '#a9d8ea', 0.05);
    for (const wx of [-1, 1.05]) for (const wz of [-0.52, 0.52]) g.at(wx, 0.2, wz, 0, () => g.lathe([[0, -0.07, '#2b2f33'], [0.22, -0.07, '#2b2f33'], [0.22, 0.07, '#2b2f33'], [0, 0.07, '#c9ced2']], 0, 0, 0, 12), 1, Math.PI / 2);
  });
}

/** 店外街景：楼、树、草地、马路。一次合并，两三次绘制 */
export class Street {
  group = new THREE.Group();
  private sides: THREE.Group[] = [];
  private night: THREE.MeshBasicMaterial;
  private pool: THREE.MeshBasicMaterial;
  constructor(m: Materials, make: MakeCanvas) {
    const paving = canvasTex(make, 512, 512, (c) => {
      c.fillStyle = '#b3afa4';
      c.fillRect(0, 0, 512, 512);
      const cs = ['#cfccc2', '#d7d4ca', '#c8c5ba', '#dcd9d0', '#d2cdc0'];
      for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) {
        c.fillStyle = cs[(r * 3 + i * 7 + 40) % 5];
        c.fillRect(i * 128 + (r % 2) * 64 + 2.5, r * 64 + 2.5, 123, 59);
      }
    }, true);
    paving.repeat.set(17, 17);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(68, 68).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paving, roughness: 0.95 }));
    ground.position.y = -0.09;
    ground.receiveShadow = true;
    this.group.add(ground);

    // 四边各自一组，店面变大时整组往外挪
    const names = canvasTex(make, 512, 512, (c) => {
      SHOPS.forEach((q, i) => {
        c.fillStyle = q.bg;
        c.fillRect(0, i * 128, 512, 128);
        c.fillStyle = q.ink;
        c.font = `900 92px ${FONT}`;
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        [...q.t].forEach((ch, k, all) => c.fillText(ch, 256 + (k - (all.length - 1) / 2) * 120, i * 128 + 68));
      });
    });
    const signMat = new THREE.MeshStandardMaterial({ map: names, roughness: 0.7 });
    this.night = new THREE.MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    // 路灯照在地上的一圈光
    this.pool = new THREE.MeshBasicMaterial({ map: blobTexture(make), color: '#ffc46a', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    const side = (z: number, x: number, ry: number, paint: (g: Geo, l: Geo, sign: (x: number, y: number, z: number, w: number, i: number) => void) => void) => {
      const g = new Geo();
      const l = new Geo();
      const n = new Geo();
      const sg = new THREE.Group();
      // 几块店招拼成一块几何体，一次画完
      paint(g, l, (sx, sy, sz, w, i) => n.quad([sx - w / 2, sy - 0.31, sz], [sx + w / 2, sy - 0.31, sz], [sx + w / 2, sy + 0.31, sz], [sx - w / 2, sy + 0.31, sz], '#ffffff', { u0: 0, u1: 1, v0: 1 - (i + 1) / 4, v1: 1 - i / 4 }));
      if (n.tris > 0) sg.add(new THREE.Mesh(n.build(), signMat));
      const mesh = new THREE.Mesh(g.build(), m.body);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      sg.add(mesh);
      if (l.tris > 0) sg.add(new THREE.Mesh(l.build(), this.night));
      sg.rotation.y = ry;
      sg.userData.out = { x, z };
      this.group.add(sg);
      return sg;
    };
    const slab = (g: Geo, x: number, z: number, w: number, d: number, y: number, c: string) =>
      g.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], c);
    const lawn = (g: Geo, x: number, z: number, w: number, d: number) => {
      g.box(w + 0.26, 0.1, d + 0.26, x, -0.09, z, '#f3eee0', 0.03);
      g.box(w, 0.12, d, x, -0.07, z, '#93c952', 0.04);
      for (let i = 0; i < Math.floor(w * d * 0.5); i++) {
        const fx = x + (((i * 0.618) % 1) - 0.5) * (w - 0.5);
        const fz = z + (((i * 0.414 + 0.2) % 1) - 0.5) * (d - 0.4);
        if (i % 3 === 0) g.ball(0.2, 0.15, 0.2, fx, 0.1, fz, i % 2 ? '#6fae3c' : '#7dbb45', 7, 5);
        else g.ball(0.045, 0.045, 0.045, fx, 0.07, fz, ['#fff3f6', '#ffd24a', '#ff93ab'][i % 3], 5, 4);
      }
    };
    // 背面：一排小店贴着人行道，正好垫在店铺后面
    this.sides.push(side(-1, 0, 0, (g, l, sign) => {
      building(g, l, -7.6, -3.6, 0, 5.6, 5.4, '#ffd685', '#ef7a34', '#fff0cf');
      sign(-7.6, 2.18, -3.52, 4.6, 0);
      building(g, l, -1.4, -3.9, 0, 6, 6.6, '#a9bdec', '#4d74c8', '#eef2ff');
      sign(-1.4, 2.18, -3.82, 5, 1);
      building(g, l, 4.8, -3.6, 0, 5.6, 5.2, '#ffbfcc', '#2f9e78', '#fff0f0');
      sign(4.8, 2.18, -3.52, 4.6, 2);
      building(g, l, 10.8, -3.9, 0, 5.6, 6.2, '#bfe2b8', '#e8604c', '#f5ffef');
      sign(10.8, 2.18, -3.82, 4.6, 3);
      [[-4.7, -1.5, 0.8], [1.8, -1.6, 0.85], [7.8, -1.5, 0.8], [-10.8, -1.3, 0.9]].forEach(([x, z, s], i) => {
        g.box(0.9, 0.06, 0.9, x, -0.08, z, '#8a5f3c', 0.02);
        tree(g, x, z, s, i);
        fairy(l, x, z, s);
      });
    }));
    // 左右：草坪和树
    this.sides.push(side(0, -1, 0, (g, l) => {
      lawn(g, -2.5, 0.4, 2.9, 8.6);
      [[-2.3, -3, 1], [-3, 0.6, 1.1], [-2.2, 3.6, 0.85]].forEach(([x, z, s], i) => {
        tree(g, x, z, s, i);
        fairy(l, x, z, s);
      });
      bench(g, -0.72, 1.6, Math.PI / 2);
    }));
    this.sides.push(side(0, 1, 0, (g, l) => {
      lawn(g, 2.5, -0.6, 2.9, 8.2);
      [[2.4, -3.6, 1.05], [3.1, -0.2, 0.95], [2.3, 2.6, 0.9]].forEach(([x, z, s], i) => {
        tree(g, x, z, s, i + 1);
        fairy(l, x, z, s);
      });
      bench(g, 0.72, -1.4, -Math.PI / 2);
    }));
    this.sides.push(side(0, -1, 0, (g, l) => {
      building(g, l, -7.6, -2, Math.PI / 2, 6.4, 5.4, '#e3c3ec', '#e8604c', '#fff2ff');
      building(g, l, -7.8, 4.8, Math.PI / 2, 6.4, 5, '#ffe19a', '#2f9e78', '#fffbe6');
    }));
    this.sides.push(side(0, 1, 0, (g, l) => {
      building(g, l, 7.6, -2, -Math.PI / 2, 6.4, 5.6, '#ffdca0', '#8a5cc9', '#fff6e0');
      building(g, l, 7.8, 4.8, -Math.PI / 2, 6.4, 5, '#aedde4', '#f0893a', '#f0ffff');
    }));
    // 前面：人行道、路灯、马路和斑马线
    this.sides.push(side(1, 0, 0, (g, l) => {
      g.box(68, 0.1, 0.22, 0, -0.1, 3.05, '#f1ede2', 0.03);
      slab(g, 0, 6.2, 68, 6.1, -0.075, '#5f6875');
      for (let i = -9; i < 9; i++) if (i < 0 || i > 2) slab(g, i * 3.2, 6.1, 1.5, 0.15, -0.065, '#f3ead2');
      for (let i = 0; i < 6; i++) slab(g, 2.2 + i * 0.95, 6.1, 0.5, 4.8, -0.065, '#f7f1e0');
      for (const x of [-4.8, 5.2]) {
        g.lathe([[0.1, 0, '#1f4a40'], [0.055, 0.2, '#1f4a40'], [0.045, 2.3, '#1f4a40']], x, 0, 2.5, 8);
        g.ball(0.2, 0.17, 0.2, x, 2.42, 2.5, '#fff3c4', 10, 7);
        g.ball(0.23, 0.13, 0.23, x, 2.52, 2.5, '#1f4a40', 10, 5, 0, 0.5);
        l.ball(0.34, 0.3, 0.34, x, 2.4, 2.5, '#ffffff', 10, 7);
      }
      // 停着的小货车：给店里送货的
      van(g, -4.6, 5, 0);
    }));
    const pools = new Geo();
    const uv = { u0: 0, v0: 0, u1: 1, v1: 1 };
    for (const x of [-4.8, 5.2]) pools.quad([x - 2.2, -0.05, 4.4], [x + 2.2, -0.05, 4.4], [x + 2.2, -0.05, 0.6], [x - 2.2, -0.05, 0.6], '#ffffff', uv);
    pools.quad([-3.4, -0.045, 3], [3.4, -0.045, 3], [3.4, -0.045, -0.9], [-3.4, -0.045, -0.9], '#ffffff', uv);
    const glow = new THREE.Mesh(pools.build(), this.pool);
    glow.renderOrder = 1;
    this.sides[this.sides.length - 1].add(glow);
    this.place(7, 9);
  }

  /** 店面多大，街道就让开多远 */
  place(cols: number, rows: number) {
    for (const s of this.sides) {
      const o = s.userData.out as { x: number; z: number };
      s.position.set(o.x * (cols / 2 + 1.1), 0, o.z * (rows / 2 + (o.z < 0 ? 0.6 : 0.5)));
    }
  }

  /** 天黑以后橱窗和路灯亮起来 */
  setNight(k: number) {
    this.night.opacity = k * 0.85;
    this.pool.opacity = k * 0.5;
    this.pool.visible = k > 0.01;
  }
}

interface Look {
  name: string;
  /** 门柱、墙帽、踢脚线 */
  trim: string;
  /** 墙裙 */
  wains: string;
  line: string;
  wall: string;
  awning: string;
  floor: string;
  sign: string;
  gold: string;
}

/** 四家店四套装修 */
const LOOKS: Record<Theme, Look> = {
  corner: { name: '润达便利店', trim: '#17554a', wains: '#1f6d5a', line: '#e9b765', wall: '#fdf3df', awning: '#2aa876', floor: '#ffffff', sign: '#17554a', gold: '#dcb879' },
  fresh: { name: '润达生鲜店', trim: '#7a4a26', wains: '#c98a4c', line: '#5a9a35', wall: '#fbf6df', awning: '#6fae3c', floor: '#fff0d2', sign: '#3f7a2a', gold: '#ffe08a' },
  bulk: { name: '润达大卖场', trim: '#234b86', wains: '#3a6fb8', line: '#f59a23', wall: '#f3f4f2', awning: '#f08326', floor: '#e3eaf0', sign: '#234b86', gold: '#ffb84a' },
  flagship: { name: '润达旗舰店', trim: '#5c1120', wains: '#8a2234', line: '#ffc233', wall: '#fdf0da', awning: '#a81f36', floor: '#ffeacb', sign: '#6d1526', gold: '#ffcf5a' },
};

type V = [number, number, number];

interface WallSide {
  dir: Dir;
  high: THREE.Object3D;
  low: THREE.Object3D;
  normal: THREE.Vector2;
}

/** 店面：地板、四面墙（背对镜头的高、挡视线的自动变矮）、门头 */
export class Shop {
  group = new THREE.Group();
  walls: WallSide[] = [];
  private floorMat: THREE.MeshStandardMaterial;
  private signMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshBasicMaterial;
  readonly cols: number;
  readonly rows: number;
  private flags: THREE.Mesh[] = [];
  private front: THREE.Group | null = null;
  private paw: THREE.Mesh | null = null;
  private decor = -1;
  private doorAt: { x: number; z: number };

  constructor(readonly board: Board, private m: Materials, make: MakeCanvas, floorTex: THREE.Texture, theme: Theme) {
    const look = LOOKS[theme];
    const { cols, rows } = board;
    this.cols = cols;
    this.rows = rows;
    const X = cols / 2;
    const Z = rows / 2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(cols, rows).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorTex.clone(), color: look.floor, roughness: 0.55 }));
    this.floorMat = floor.material;
    const ft = floor.material.map!;
    floor.material.emissive.set('#ffce8a');
    floor.material.emissiveMap = ft;
    floor.material.emissiveIntensity = 0;
    ft.repeat.set(cols / 2, rows / 2);
    ft.needsUpdate = true;
    floor.receiveShadow = true;
    this.group.add(floor);

    const door0 = board.doorX;
    const door1 = board.doorX + board.doorW;
    const T = 0.16;
    const base = new Geo();
    base.box(cols + T * 2 + 0.16, 0.085, rows + T * 2 + 0.16, 0, -0.088, 0, '#f7eedb', 0.03);
    // 门口地垫
    base.box(1.7, 0.02, 0.8, (door0 + door1) / 2 - X, 0, Z - 0.45, '#a8623a', 0.008);
    base.box(1.5, 0.022, 0.62, (door0 + door1) / 2 - X, 0.001, Z - 0.45, '#8f4f2c');
    const bm = new THREE.Mesh(base.build(), m.body);
    bm.receiveShadow = true;
    this.group.add(bm);

    // 墙根压一圈暗，地和墙才接得上
    const ao = new Geo();
    const rim = (a: V, b: V, c: V, d: V) => ao.quad(a, b, c, d, '#ffffff', { u0: 0, v0: 0, u1: 1, v1: 1 });
    const R = 0.75;
    const y0 = 0.004;
    rim([-X, y0, -Z + R], [X, y0, -Z + R], [X, y0, -Z], [-X, y0, -Z]);
    rim([X, y0, Z - R], [-X, y0, Z - R], [-X, y0, Z], [X, y0, Z]);
    rim([-X + R, y0, Z], [-X + R, y0, -Z], [-X, y0, -Z], [-X, y0, Z]);
    rim([X - R, y0, -Z], [X - R, y0, Z], [X, y0, Z], [X, y0, -Z]);
    this.rimMat = new THREE.MeshBasicMaterial({ map: rimTexture(make), color: '#4a2c12', transparent: true, opacity: 0.42, depthWrite: false });
    const rimMesh = new THREE.Mesh(ao.build(), this.rimMat);
    rimMesh.renderOrder = 1;
    this.group.add(rimMesh);

    // 每面墙先在“内侧朝 +z、中心在原点”的坐标里画，再转过去
    const raise = (dir: Dir) => {
      const len = dir % 2 === 0 ? cols : rows;
      const gaps: [number, number][] = dir === 2 ? [[door0 - X, door1 - X]] : [];
      if (dir === 0) gaps.push([-(board.entryX + 1 - X), -(board.entryX - X)]);
      const seg: [number, number][] = [];
      let from = -len / 2 - T;
      for (const [g0, g1] of gaps) {
        // 南墙转 180° 后左右颠倒
        seg.push([from, -g1]);
        from = -g0;
      }
      seg.push([from, len / 2 + T]);
      const build = (h: number, high: boolean) => {
        const g = new Geo();
        for (const [s0, s1] of seg) {
          const w = s1 - s0;
          const x = (s0 + s1) / 2;
          g.box(w, h, T, x, 0, -T / 2, high ? look.wall : '#fff8ea', 0);
          g.box(w + 0.02, 0.1, T + 0.07, x, h, -T / 2, look.trim, 0.025);
          g.box(w, 0.12, 0.03, x, 0, 0.012, look.trim);
          if (high) {
            g.box(w, 0.78, 0.02, x, 0.12, 0.008, look.wains);
            g.box(w, 0.045, 0.035, x, 0.9, 0.012, look.line);
          }
        }
        if (high) {
          for (let i = 0; i < Math.floor(len / 3); i++) {
            const x = (i - (Math.floor(len / 3) - 1) / 2) * 3;
            if (dir === 2) continue;
            g.box(1.2, 0.8, 0.03, x, 1.12, 0.005, '#fffaf0', 0.012);
            g.box(1.04, 0.64, 0.035, x, 1.2, 0.008, '#b5e2f2');
            g.box(0.05, 0.64, 0.045, x, 1.2, 0.008, '#fffaf0');
          }
        }
        // 后墙的进门口：绿色门框，顾客从这儿来
        if (dir === 0) {
          const x = board.entryX + 0.5 - X;
          const top = high ? h : 0.36;
          for (const s of [-1, 1]) g.box(0.09, top, T + 0.08, x + s * 0.5, 0, -T / 2, '#27a567', 0.02);
          if (high) {
            g.box(1.1, 0.42, T + 0.1, x, h - 0.4, -T / 2, '#27a567', 0.03);
            for (let i = 0; i < 3; i++) g.box(0.13, 0.05, 0.03, x - 0.2 + i * 0.2, h - 0.22, 0.03, '#eafff2', 0.01);
          }
        }
        const mesh = new THREE.Mesh(g.build(), m.body);
        mesh.receiveShadow = true;
        if (high) {
          // 彩旗：图鉴第一档奖励，平时藏着
          const f = new Geo();
          const n = Math.round(len / 0.42);
          const CS = ['#ff5a4a', '#ffc62e', '#2fb887', '#ff93ab', '#4a90e2'];
          for (let i = 0; i < n; i++) {
            const at = (k: number) => {
              const u = k / n;
              return [-len / 2 + 0.1 + u * (len - 0.2), WALL_H - 0.04 - Math.abs(Math.sin(u * Math.PI * Math.max(2, Math.round(len / 2.6)))) * 0.24] as const;
            };
            const [ax, ay] = at(i + 0.08);
            const [bx, by] = at(i + 0.92);
            const mid = (ax + bx) / 2;
            f.quad([mid, (ay + by) / 2 - 0.3, 0.09], [bx, by, 0.09], [mid, (ay + by) / 2 + 0.01, 0.09], [ax, ay, 0.09], CS[i % 5]);
          }
          const flag = new THREE.Mesh(f.build(), m.body);
          flag.visible = false;
          this.flags.push(flag);
          mesh.add(flag);
        }
        const grp = new THREE.Group();
        grp.add(mesh);
        const at: Record<Dir, [number, number, number]> = { 0: [0, -Z, 0], 1: [X, 0, -Math.PI / 2], 2: [0, Z, Math.PI], 3: [-X, 0, Math.PI / 2] };
        grp.position.set(at[dir][0], 0, at[dir][1]);
        grp.rotation.y = at[dir][2];
        this.group.add(grp);
        return grp;
      };
      const n: Record<Dir, [number, number]> = { 0: [0, -1], 1: [1, 0], 2: [0, 1], 3: [-1, 0] };
      this.walls.push({ dir, high: build(WALL_H, true), low: build(LOW_H, false), normal: new THREE.Vector2(...n[dir]) });
    };
    ([0, 1, 2, 3] as Dir[]).forEach(raise);

    // 门头：两根柱 + 招牌 + 条纹雨棚
    const g = new Geo();
    const cx = (door0 + door1) / 2 - X;
    const zz = Z + 0.1;
    for (const s of [-1, 1]) g.box(0.14, 1.5, 0.2, cx + s * 1.06, 0, zz, look.trim, 0.02);
    g.box(2.7, 0.56, 0.16, cx, 1.42, zz, look.trim, 0.03);
    const signMat = new THREE.MeshStandardMaterial({ map: canvasTex(make, 832, 176, (c) => drawShopSign(c, look.name, look.sign, look.gold)), roughness: 0.6 });
    const face = new Geo();
    const full = { u0: 0, v0: 0, u1: 1, v1: 1 };
    face.at(cx, 1.7, zz, 0, () => face.quad([-1.32, -0.265, 0.083], [1.32, -0.265, 0.083], [1.32, 0.265, 0.083], [-1.32, 0.265, 0.083], '#ffffff', full));
    face.at(cx, 1.7, zz, Math.PI, () => face.quad([-1.32, -0.265, 0.083], [1.32, -0.265, 0.083], [1.32, 0.265, 0.083], [-1.32, 0.265, 0.083], '#ffffff', full));
    this.group.add(new THREE.Mesh(face.build(), signMat));
    this.signMat = signMat;
    for (let i = 0; i < 8; i++) {
      const x0 = cx - 1.32 + i * 0.33;
      const c = i % 2 ? '#fffaf0' : look.awning;
      g.quad([x0, 1.12, zz + 0.62], [x0 + 0.33, 1.12, zz + 0.62], [x0 + 0.33, 1.43, zz + 0.08], [x0, 1.43, zz + 0.08], c);
      g.quad([x0, 1.0, zz + 0.62], [x0 + 0.33, 1.0, zz + 0.62], [x0 + 0.33, 1.12, zz + 0.62], [x0, 1.12, zz + 0.62], c);
      g.quad([x0 + 0.33, 1.12, zz + 0.61], [x0, 1.12, zz + 0.61], [x0, 1.42, zz + 0.07], [x0 + 0.33, 1.42, zz + 0.07], c);
    }
    pot(g, cx - 1.75, zz + 0.62);
    pot(g, cx + 1.75, zz + 0.62);
    const front = new THREE.Mesh(g.build(), m.body);
    front.castShadow = true;
    this.group.add(front);
    this.doorAt = { x: cx, z: zz };
  }

  /** 图鉴集得越多，店面越热闹：彩旗 → 气球 → 招财猫 → 红毯 */
  setDecor(n: number) {
    if (n === this.decor) return;
    this.decor = n;
    for (const f of this.flags) f.visible = n >= 1;
    if (this.front) {
      this.group.remove(this.front);
      this.front.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.front = null;
    this.paw = null;
    if (n < 2) return;
    const { x, z } = this.doorAt;
    const g = new Geo();
    const m = new Geo();
    decorFront(g, m, x, z + 0.1, n);
    this.front = new THREE.Group();
    if (n >= 3) {
      const cat = { x: x - 2.35, z: z + 0.62 };
      m.at(cat.x, -0.08, cat.z, 0.18, () => luckyCat(m), 1.25);
      const p = new Geo();
      p.ball(0.07, 0.17, 0.075, 0, 0.13, 0, '#ffc233', 9, 7);
      p.ball(0.082, 0.075, 0.085, 0, 0.3, 0.01, '#ffd766', 9, 7);
      this.paw = new THREE.Mesh(p.build(), this.m.metal);
      this.paw.position.set(cat.x - 0.27, 0.58, cat.z + 0.09);
      this.paw.scale.setScalar(1.25);
      this.front.add(this.paw);
    }
    for (const [geo, mat] of [[g, this.m.body], [m, this.m.metal]] as const) {
      if (geo.tris === 0) continue;
      const mesh = new THREE.Mesh(geo.build(), mat);
      mesh.castShadow = true;
      this.front.add(mesh);
    }
    this.group.add(this.front);
  }

  animate(t: number) {
    if (this.paw) this.paw.rotation.x = -0.25 + Math.sin(t * 4) * 0.45;
  }

  /** 天黑后店里开灯，地面泛暖光 */
  setGlow(k: number) {
    this.floorMat.emissiveIntensity = k;
  }

  /** 朝镜头的墙变矮，背面的墙立起来 */
  faceCamera(yaw: number) {
    const c = new THREE.Vector2(Math.sin(yaw), Math.cos(yaw));
    for (const w of this.walls) {
      const near = w.normal.dot(c) > 0.12;
      w.high.visible = !near;
      w.low.visible = near;
    }
  }

  dispose() {
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
    });
    for (const m of [this.signMat, this.floorMat, this.rimMat]) {
      m.map?.dispose();
      m.dispose();
    }
  }
}

function rimTexture(make: MakeCanvas) {
  return canvasTex(make, 4, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 64);
  });
}

export function floorTexture(make: MakeCanvas) {
  return canvasTex(make, 256, 256, (c) => {
    c.fillStyle = '#d9cbb0';
    c.fillRect(0, 0, 256, 256);
    [['#fbf5e8', 0, 0], ['#f3ead8', 128, 0], ['#f4ecdb', 0, 128], ['#fcf7ec', 128, 128]].forEach(([col, x, y]) => {
      c.fillStyle = col as string;
      c.fillRect((x as number) + 1.5, (y as number) + 1.5, 125, 125);
      c.fillStyle = 'rgba(255,255,255,.5)';
      c.fillRect((x as number) + 1.5, (y as number) + 1.5, 125, 3);
    });
  }, true);
}
