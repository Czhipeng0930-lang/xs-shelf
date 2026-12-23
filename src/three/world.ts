import * as THREE from 'three';
import { hasPower } from '../game/grid';
import type { Board, Dir } from '../game/types';
import type { Atlas, MakeCanvas } from './atlas';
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
  const c = [['#79b83f', '#5fa335', '#8dcb4e'], ['#8bc34a', '#6aa93a', '#a1d65f']][tone % 2];
  g.at(x, 0, z, x * 7, () => {
    g.lathe([[0.16, 0, '#8a5a34'], [0.1, 0.9, '#8a5a34']], 0, 0, 0, 8);
    g.ball(0.82, 0.74, 0.82, 0, 1.55, 0, c[0], 12, 9);
    g.ball(0.56, 0.5, 0.56, 0.48, 1.25, 0.24, c[1], 10, 8);
    g.ball(0.52, 0.46, 0.52, -0.42, 1.95, 0.18, c[2], 10, 8);
  }, s);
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

function building(g: Geo, x: number, z: number, ry: number, w: number, h: number, wall: string, awn: string, trim: string) {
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
      g.quad([a, 1.75, 0.85], [b, 1.75, 0.85], [b, 2.2, 0.02], [a, 2.2, 0.02], c);
      g.quad([a, 1.6, 0.85], [b, 1.6, 0.85], [b, 1.75, 0.85], [a, 1.75, 0.85], c);
    }
    for (let f = 0; f < Math.floor((h - 2.6) / 1.5) + 1; f++) {
      const wn = Math.floor(w / 1.4);
      for (let i = 0; i < wn; i++) {
        const xx = (i - (wn - 1) / 2) * 1.35;
        const y = 2.75 + f * 1.5;
        if (y + 0.9 > h) continue;
        g.box(0.74, 0.92, 0.06, xx, y - 0.04, 0.01, '#fffaf0', 0.02);
        g.box(0.6, 0.78, 0.08, xx, y + 0.03, 0.01, '#a9d8ea');
        g.box(0.78, 0.14, 0.22, xx, y - 0.18, 0.1, '#b5713c', 0.02);
        for (let k = 0; k < 4; k++) g.ball(0.1, 0.09, 0.1, xx - 0.27 + k * 0.18, y + 0.02, 0.12, ['#ff8fa8', '#7cc55a', '#ffd34d', '#7cc55a'][k], 6, 5);
      }
    }
  });
}

/** 店外街景：楼、树、草地、马路。一次合并，两三次绘制 */
export class Street {
  group = new THREE.Group();
  constructor(m: Materials, make: MakeCanvas) {
    const paving = canvasTex(make, 512, 512, (c) => {
      c.fillStyle = '#e9ddc6';
      c.fillRect(0, 0, 512, 512);
      const cs = ['#e4d6bb', '#ecdfc8', '#e0d0b3', '#eee3cf'];
      for (let r = 0; r < 8; r++) for (let i = -1; i < 4; i++) {
        c.fillStyle = cs[(r * 3 + i * 5 + 40) % 4];
        c.fillRect(i * 128 + (r % 2) * 64 + 3, r * 64 + 3, 122, 58);
      }
    }, true);
    paving.repeat.set(17, 17);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(68, 68).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: paving, roughness: 0.95 }));
    ground.position.y = -0.09;
    ground.receiveShadow = true;
    this.group.add(ground);

    const g = new Geo();
    const slab = (x: number, z: number, w: number, d: number, y: number, c: string) =>
      g.quad([x - w / 2, y, z + d / 2], [x + w / 2, y, z + d / 2], [x + w / 2, y, z - d / 2], [x - w / 2, y, z - d / 2], c);
    slab(0, 13.2, 68, 5, -0.075, '#6d7480');
    for (let i = -9; i < 9; i++) if (i < 1 || i > 4) slab(i * 3.4, 13.2, 1.5, 0.16, -0.065, '#f3ead2');
    for (let i = 0; i < 6; i++) slab(4.6 + i * 0.95, 13.2, 0.5, 4.2, -0.065, '#f7f1e0');
    for (const [x, z, w, d] of [[-9.8, 1, 5.4, 13], [10.4, -2.4, 5, 9.5], [-3, -9.6, 5, 2.4], [5.2, -9.4, 3.4, 2]]) {
      g.box(w + 0.3, 0.08, d + 0.3, x, -0.09, z, '#f6ecd4', 0.03);
      g.box(w, 0.1, d, x, -0.07, z, '#a5cf62', 0.03);
    }
    building(g, -8.2, -13, 0, 6.4, 6.4, '#ffd98a', '#f0893a', '#fff0cf');
    building(g, -1.2, -13.6, 0, 6.8, 7.6, '#aebfe8', '#5478c4', '#eef2ff');
    building(g, 6.2, -13, 0, 6.4, 6, '#ffc4cf', '#2f9e78', '#fff0f0');
    building(g, 13.4, -13.4, 0, 6.6, 7.2, '#c9e6c0', '#e8604c', '#f5ffef');
    building(g, -15.6, -13.8, 0, 6.6, 7, '#f7c7a0', '#4a90e2', '#fff2e2');
    building(g, 17.5, -3, -Math.PI / 2, 7, 6, '#ffe0a8', '#8a5cc9', '#fff6e0');
    building(g, 17.8, 5, -Math.PI / 2, 7, 5, '#b9e0e6', '#f0893a', '#f0ffff');
    building(g, -17.5, -3, Math.PI / 2, 7, 5.6, '#e6c8ee', '#e8604c', '#fff2ff');
    building(g, -17.8, 5, Math.PI / 2, 7, 5.2, '#ffe6a0', '#2f9e78', '#fffbe6');
    [[-3.6, -8.7, 0.95], [5.4, -8.8, 1.05], [-8.7, -3.6, 1.15], [-9.6, 2.2, 1], [-8.6, 6, 0.8], [10, -5, 1.1], [9.2, 0.6, 0.9], [-12, -8, 1], [11.5, -8.6, 1]].forEach(([x, z, s], i) => tree(g, x, z, s, i));
    // 路灯
    for (const x of [-7.4, 8.4]) {
      g.lathe([[0.09, 0, '#2f4640'], [0.05, 0.2, '#2f4640'], [0.045, 2.6, '#2f4640']], x, 0, 9.6, 8);
      g.ball(0.2, 0.16, 0.2, x, 2.7, 9.6, '#fff3c4', 10, 7);
      g.box(0.36, 0.05, 0.36, x, 2.84, 9.6, '#2f4640', 0.015);
    }
    const mesh = new THREE.Mesh(g.build(), m.body);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }
}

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
  readonly cols: number;
  readonly rows: number;

  constructor(readonly board: Board, m: Materials, a: Atlas, floorTex: THREE.Texture) {
    const { cols, rows } = board;
    this.cols = cols;
    this.rows = rows;
    const X = cols / 2;
    const Z = rows / 2;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(cols, rows).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: floorTex.clone(), roughness: 0.55 }));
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

    // 每面墙先在“内侧朝 +z、中心在原点”的坐标里画，再转过去
    const make = (dir: Dir) => {
      const len = dir % 2 === 0 ? cols : rows;
      const gaps: [number, number][] = dir === 2 ? [[door0 - X, door1 - X]] : [];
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
          g.box(w, h, T, x, 0, -T / 2, high ? '#fbeacb' : '#fff3da', 0);
          g.box(w + 0.02, 0.1, T + 0.07, x, h, -T / 2, '#17554a', 0.025);
          g.box(w, 0.12, 0.03, x, 0, 0.012, '#17554a');
          if (high) g.box(w, 0.42, 0.02, x, 0.12, 0.008, '#f1d9ae');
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
        // 电源墙：黄色带 + 插座，冷柜背靠这里
        for (let k = 0; k < len; k++) {
          const along = dir === 0 ? k : dir === 1 ? k : dir === 2 ? len - 1 - k : len - 1 - k;
          const cx = dir === 1 ? cols - 1 : dir === 3 ? 0 : along;
          const cy = dir === 0 ? 0 : dir === 2 ? rows - 1 : along;
          if (!hasPower(board, cx, cy, dir)) continue;
          const x = k - len / 2 + 0.5;
          const y = high ? 0.6 : 0.13;
          g.box(1, high ? 0.36 : 0.13, 0.03, x, y, 0.014, '#ffd45e');
          if (high) {
            g.box(0.24, 0.2, 0.03, x, y + 0.08, 0.03, '#fffbe8', 0.01);
            for (const s of [-1, 1]) g.box(0.025, 0.07, 0.01, x + s * 0.045, y + 0.145, 0.05, '#5a4a2a');
          }
        }
        const mesh = new THREE.Mesh(g.build(), m.body);
        mesh.receiveShadow = true;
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
    ([0, 1, 2, 3] as Dir[]).forEach(make);

    // 门头：两根柱 + 招牌 + 条纹雨棚
    const g = new Geo();
    const cx = (door0 + door1) / 2 - X;
    const zz = Z + 0.1;
    for (const s of [-1, 1]) g.box(0.14, 1.5, 0.2, cx + s * 1.06, 0, zz, '#17554a', 0.02);
    g.box(2.7, 0.56, 0.16, cx, 1.42, zz, '#17554a', 0.03, a.sign, 'b', a.sign);
    for (let i = 0; i < 8; i++) {
      const x0 = cx - 1.32 + i * 0.33;
      const c = i % 2 ? '#fffaf0' : '#2aa876';
      g.quad([x0, 1.12, zz + 0.62], [x0 + 0.33, 1.12, zz + 0.62], [x0 + 0.33, 1.43, zz + 0.08], [x0, 1.43, zz + 0.08], c);
      g.quad([x0, 1.0, zz + 0.62], [x0 + 0.33, 1.0, zz + 0.62], [x0 + 0.33, 1.12, zz + 0.62], [x0, 1.12, zz + 0.62], c);
      g.quad([x0 + 0.33, 1.12, zz + 0.61], [x0, 1.12, zz + 0.61], [x0, 1.42, zz + 0.07], [x0 + 0.33, 1.42, zz + 0.07], c);
    }
    pot(g, cx - 1.75, zz + 0.62);
    pot(g, cx + 1.75, zz + 0.62);
    const front = new THREE.Mesh(g.build(), m.body);
    front.castShadow = true;
    this.group.add(front);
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
  }
}

export function floorTexture(make: MakeCanvas) {
  return canvasTex(make, 256, 256, (c) => {
    c.fillStyle = '#e3cda3';
    c.fillRect(0, 0, 256, 256);
    [['#fbf0d9', 0, 0], ['#f7e9cd', 128, 0], ['#f7e9cd', 0, 128], ['#fcf3df', 128, 128]].forEach(([col, x, y]) => {
      c.fillStyle = col as string;
      c.fillRect((x as number) + 1.5, (y as number) + 1.5, 125, 125);
    });
  }, true);
}
