import * as THREE from 'three';
import type { Board, Dir } from '../game/types';
import type { Theme } from '../game/levels';
import { drawShopSign, type MakeCanvas } from './atlas';
import { Geo } from './geo';
import type { Materials } from './materials';
import { frontOf } from './street';
import { canvasTex } from './tex';

export const WALL_H = 1.75;
export const LOW_H = 0.3;

export { blobTexture } from './tex';
export { Street, frontOf } from './street';

/** 图鉴奖励：气球、红毯和金栏杆，摆在门口两边 */
function decorFront(g: Geo, m: Geo, cx: number, z: number, n: number) {
  if (n >= 2) for (const s of [-1, 1]) {
    const x = cx + s * 1.42;
    g.lathe([[0.09, 0, '#ffba1c'], [0.07, 0.1, '#ffba1c'], [0, 0.12, '#ffba1c']], x, 0, z + 0.22, 8);
    [['#ff5a4a', -0.17, 0.72, 0.05], ['#ffc62e', 0.17, 0.78, 0.06], ['#ff93ab', 0, 0.94, 0], ['#3cc9a0', -0.02, 0.62, 0.2]].forEach(([c, dx, y, dz]) => {
      g.ball(0.17, 0.205, 0.17, x + (dx as number), y as number, z + 0.22 + (dz as number), c as string, 12, 9);
      g.box(0.01, (y as number) - 0.2, 0.01, x + (dx as number) * 0.5, 0.05, z + 0.22 + (dz as number) * 0.5, '#fffaf0');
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

type V = [number, number, number];

/** 难一档的打扮：后墙顶上一溜红灯笼，两边插着三角旗，进门口上头一顶大金冠。g 是实的，l 是自己发亮的 */
function dressHard(g: Geo, l: Geo, X: number, Z: number, enter: number) {
  const gold = '#ffc62e';
  const n = Math.max(4, Math.round((X * 2) / 1.35));
  const step = (X * 2) / n;
  const top = WALL_H + 0.1;
  const z = -Z - 0.08;
  for (let i = 0; i <= n; i++) {
    const x = -X + i * step;
    g.box(0.06, 0.62, 0.06, x, top - 0.02, z, '#7a1420', 0.01);
    g.ball(0.06, 0.06, 0.06, x, top + 0.62, z, gold, 7, 5);
    if (i === n) continue;
    // 垂下来的绳子，中间挂一只灯笼
    for (let k = 0; k < 6; k++) {
      const at = (u: number): V => [x + u * step, top + 0.56 - Math.sin(u * Math.PI) * 0.16, z];
      const [a, b] = [at(k / 6), at((k + 1) / 6)];
      g.box(step / 6 + 0.01, 0.025, 0.025, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z, gold);
    }
    const cx = x + step / 2;
    // 进门口上头留给金冠
    if (Math.abs(cx - enter) < step / 2) continue;
    l.ball(0.2, 0.165, 0.2, cx, top + 0.2, z, '#ff3b22', 11, 7);
    l.ball(0.1, 0.172, 0.206, cx, top + 0.2, z, '#ff9a3c', 7, 7);
    for (const y of [0.15, -0.19]) g.lathe([[0.1, y, gold], [0.1, y + 0.045, gold], [0, y + 0.05, gold]], cx, top + 0.2, z, 9);
    g.box(0.05, 0.16, 0.05, cx, top - 0.14, z, gold);
  }
  // 两边墙外的旗杆：矮，立在墙外侧，挡不着通道
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const x = s * (X + 0.24);
    const zz = -Z * 0.55 + i * Z * 0.6;
    g.box(0.05, 1.0, 0.05, x, 0, zz, gold, 0.01);
    g.ball(0.055, 0.055, 0.055, x, 1.03, zz, gold, 7, 5);
    // 三角旗：外红里金，跟着杆子往外飘
    const out = s * 0.5;
    const flag = (u: number, y0: number, y1: number, dz: number, c: string) => {
      const q: [V, V, V] = [[x, y0, zz + dz], [x + out * u, (y0 + y1) / 2 - 0.03, zz + dz + 0.05], [x, y1, zz + dz]];
      if (s > 0) g.quad(q[0], q[1], q[1], q[2], c);
      else g.quad(q[0], q[2], q[1], q[1], c);
    };
    flag(1, 0.46, 0.98, 0.02, '#b3122e');
    flag(0.62, 0.58, 0.86, 0.045, '#ffb52e');
  }
  // 进门口上头的大金冠：一进这家店就知道这回不一样
  for (const o of [g, l]) o.at(enter, top + 0.12, z + 0.12, 0, () => {
    const R = 0.4;
    if (o === g) o.lathe([[R - 0.05, 0, '#c9760a'], [R, 0.02, gold], [R + 0.02, 0.13, gold], [R - 0.05, 0.14, '#c9760a']], 0, 0, 0, 16);
    else o.ball(R - 0.09, 0.22, R - 0.09, 0, 0.1, 0, '#d3183f', 12, 5, 0, 0.5);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      if (o === g) o.at(Math.sin(a) * (R - 0.01), 0.1, Math.cos(a) * (R - 0.01), a, () => o.lathe([[0.13, 0, gold], [0.02, 0.38, '#ffe58a']], 0, 0, 0, 5), 1, 0.18);
      else o.ball(0.065, 0.065, 0.065, Math.sin(a) * (R + 0.07), 0.5, Math.cos(a) * (R + 0.07), i % 2 ? '#ff5a4a' : '#fff3b0', 8, 6);
    }
  }, 1.15);
}

/** 后墙的进门口，四家店四个样子。门楣要窄，不挡刚进门的人 */
function doorway(g: Geo, theme: Theme, x: number, h: number, T: number) {
  const post = (c: string, w: number, top: number) => {
    for (const s of [-1, 1]) g.box(w, top, T + 0.1, x + s * (0.5 + w * 0.32), 0, -T / 2, c, 0.02);
  };
  if (theme === 'corner') {
    post('#27a567', 0.1, h);
    g.box(1.2, 0.2, T + 0.12, x, h - 0.12, -T / 2, '#27a567', 0.03);
    // 门上一条小雨棚，朝街那边斜
    for (let i = 0; i < 5; i++) {
      const a = x - 0.62 + i * 0.248;
      const c = i % 2 ? '#fffaf0' : '#2aa876';
      g.quad([a + 0.248, h + 0.0, -T - 0.55], [a, h + 0.0, -T - 0.55], [a, h + 0.2, -T], [a + 0.248, h + 0.2, -T], c);
    }
  } else if (theme === 'fresh') {
    // 木头拱门，缠着藤和小红果
    post('#a9672f', 0.12, h);
    g.box(1.32, 0.14, T + 0.12, x, h - 0.04, -T / 2, '#8a5226', 0.03);
    for (let i = 0; i < 9; i++) {
      const u = i / 8 - 0.5;
      const y = h + 0.12 - Math.abs(u) * 0.1;
      g.ball(0.15, 0.12, 0.15, x + u * 1.3, y, -T / 2 + (i % 2 ? 0.08 : -0.03), i % 2 ? '#6fb53f' : '#8fcf4c', 7, 5);
      if (i % 2) g.ball(0.055, 0.055, 0.055, x + u * 1.3 + 0.06, y - 0.02, 0.1, '#e2342f', 6, 5);
    }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) g.ball(0.1, 0.13, 0.1, x + s * 0.56, h - 0.25 - i * 0.24, 0.03, i % 2 ? '#8fcf4c' : '#6fb53f', 6, 5);
  } else if (theme === 'bulk') {
    // 仓库卷帘门：卷起来的门筒，两边黄黑条
    for (const s of [-1, 1]) for (let i = 0; i < 9; i++) g.box(0.13, h / 9, T + 0.1, x + s * 0.545, (i * h) / 9, -T / 2, i % 2 ? '#2b2f33' : '#ffc93a');
    g.at(x, h + 0.02, -T / 2, 0, () => g.lathe([[0, -0.64, '#8fa0b2'], [0.15, -0.64, '#c3ced8'], [0.15, 0.64, '#c3ced8'], [0, 0.64, '#8fa0b2']], 0, 0, 0, 12), 1, 0, Math.PI / 2);
    for (const s of [-1, 1]) g.ball(0.09, 0.09, 0.09, x + s * 0.55, h + 0.16, 0.02, '#ff5a2e', 8, 6);
  } else {
    // 金门框、红丝绒帘子、门楣一颗星
    post('#ffc02e', 0.12, h);
    g.box(1.34, 0.18, T + 0.14, x, h - 0.08, -T / 2, '#ffc02e', 0.03);
    g.box(1.1, 0.05, T + 0.16, x, h - 0.02, -T / 2, '#c01f3c');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const w = 0.17 - i * 0.045;
      g.box(w, h * 0.32, 0.06, x + s * (0.5 - w / 2), h - 0.1 - (i + 1) * h * 0.3, -0.02, i % 2 ? '#c01f3c' : '#d92b4b', 0.015);
    }
    g.at(x, h + 0.26, 0.04, 0, () => g.star(0.22, 0.1, 0.06, '#ffd84a'), 1, -0.4);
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

/** 店面：地板、四面墙（背对镜头的高、挡视线的自动变矮）、门头 */
export class Shop {
  group = new THREE.Group();
  private floorMat: THREE.MeshStandardMaterial;
  private signMat: THREE.MeshStandardMaterial;
  private rimMat: THREE.MeshBasicMaterial;
  readonly cols: number;
  readonly rows: number;
  private flags: THREE.Mesh[] = [];
  private front: THREE.Group | null = null;
  private paw: THREE.Mesh | null = null;
  private lanterns: THREE.Group | null = null;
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
        if (dir === 0 && high) doorway(g, theme, board.entryX + 0.5 - X, h, T);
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
      };
      // 只有后墙立着，两边和前面都是矮墙：整间店铺满屏幕，也不挡人
      build(dir === 0 ? WALL_H : LOW_H, dir === 0);
    };
    ([0, 1, 2, 3] as Dir[]).forEach(raise);

    // 门脸：招牌和雨棚都压在矮墙外面，够低，挡不着最外面那条通道
    const g = new Geo();
    const f = frontOf(board);
    const zz = Z + 0.1;
    for (const s of [-1, 1]) {
      g.box(0.16, 0.95, 0.2, f.door + s * 1.06, 0, zz, look.trim, 0.03);
      g.box(0.24, 0.08, 0.28, f.door + s * 1.06, 0.95, zz, look.awning, 0.03);
    }
    const n = Math.max(6, Math.round(f.w / 0.36));
    const step = f.w / n;
    for (let i = 0; i < n; i++) {
      const x0 = f.sign - f.w / 2 + i * step;
      const c = i % 2 ? '#fffaf0' : look.awning;
      g.quad([x0, 0.14, zz + 1.1], [x0 + step, 0.14, zz + 1.1], [x0 + step, 0.4, zz + 0.12], [x0, 0.4, zz + 0.12], c);
      g.quad([x0, 0, zz + 1.1], [x0 + step, 0, zz + 1.1], [x0 + step, 0.14, zz + 1.1], [x0, 0.14, zz + 1.1], c);
    }
    const sh = Math.min(0.62, f.w * 0.205);
    const sw = sh * 4.73;
    g.at(f.sign, 0.32, zz + 0.56, 0, () => g.box(sw + 0.16, sh + 0.14, 0.1, 0, -0.07, 0, look.gold, 0.03), 1, -0.95);
    const signMat = new THREE.MeshStandardMaterial({ map: canvasTex(make, 832, 176, (c) => drawShopSign(c, look.name, look.sign, look.gold)), roughness: 0.6 });
    const face = new Geo();
    face.at(f.sign, 0.32, zz + 0.56, 0, () => face.quad([-sw / 2, 0, 0.055], [sw / 2, 0, 0.055], [sw / 2, sh, 0.055], [-sw / 2, sh, 0.055], '#ffffff', { u0: 0, v0: 0, u1: 1, v1: 1 }), 1, -0.95);
    this.group.add(new THREE.Mesh(face.build(), signMat));
    this.signMat = signMat;
    const front = new THREE.Mesh(g.build(), m.body);
    front.castShadow = true;
    this.group.add(front);
    this.doorAt = { x: f.door, z: zz };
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
      const cat = { x: x - frontOf(this.board).side * 1.7, z: z + 1.25 };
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

  /** 难一档的打扮，头一回用到才搭；两次绘制 */
  setHard(on: boolean) {
    if (on && !this.lanterns) {
      const g = new Geo();
      const l = new Geo();
      dressHard(g, l, this.cols / 2, this.rows / 2, this.board.entryX + 0.5 - this.cols / 2);
      this.lanterns = new THREE.Group();
      this.lanterns.add(new THREE.Mesh(g.build(), this.m.body), new THREE.Mesh(l.build(), this.m.glow));
      this.group.add(this.lanterns);
    }
    if (this.lanterns) this.lanterns.visible = on;
  }

  animate(t: number) {
    if (this.paw) this.paw.rotation.x = -0.25 + Math.sin(t * 4) * 0.45;
  }

  /** 天黑后店里开灯，地面泛暖光 */
  setGlow(k: number) {
    this.floorMat.emissiveIntensity = k;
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
