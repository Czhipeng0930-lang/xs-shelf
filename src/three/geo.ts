import * as THREE from 'three';

/** 图集里一块区域（0~1，v 向上） */
export interface Uv {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

const tmpColor = new THREE.Color();
const cache = new Map<string, [number, number, number]>();
function rgb(hex: string): [number, number, number] {
  let c = cache.get(hex);
  if (!c) {
    tmpColor.set(hex);
    c = [tmpColor.r, tmpColor.g, tmpColor.b];
    cache.set(hex, c);
  }
  return c;
}

/** 纯色部件统一指向图集里的白点 */
let WHITE: Uv = { u0: 0, v0: 0, u1: 0, v1: 0 };
export function setWhite(uv: Uv) {
  WHITE = uv;
}

type V3 = [number, number, number];

/**
 * 手工攒顶点：一件货架不管多少零件，最后只有几次绘制。
 * 坐标：x 右，y 上，z 朝前（取货面）。
 */
export class Geo {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  private m = new THREE.Matrix4();
  private stack: THREE.Matrix4[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private nm = new THREE.Matrix3();

  get tris() {
    return this.idx.length / 3;
  }

  /** 在局部坐标里画一段 */
  at(x: number, y: number, z: number, ry: number, fn: () => void, scale = 1, rx = 0, rz = 0) {
    this.stack.push(this.m.clone());
    const t = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')),
      new THREE.Vector3(scale, scale, scale),
    );
    this.m.multiply(t);
    this.nm.getNormalMatrix(this.m);
    fn();
    this.m = this.stack.pop()!;
    this.nm.getNormalMatrix(this.m);
  }

  vert(p: V3, n: V3, u: number, v: number, c: [number, number, number]) {
    this.v.set(p[0], p[1], p[2]).applyMatrix4(this.m);
    this.n.set(n[0], n[1], n[2]).applyMatrix3(this.nm).normalize();
    this.pos.push(this.v.x, this.v.y, this.v.z);
    this.nor.push(this.n.x, this.n.y, this.n.z);
    this.uv.push(u, v);
    this.col.push(c[0], c[1], c[2]);
    return this.pos.length / 3 - 1;
  }

  /** 四边形，逆时针 a b c d（左下、右下、右上、左上） */
  quad(a: V3, b: V3, c: V3, d: V3, color: string, uv: Uv = WHITE) {
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const k = rgb(color);
    const i = this.vert(a, n, uv.u0, uv.v0, k);
    this.vert(b, n, uv.u1, uv.v0, k);
    this.vert(c, n, uv.u1, uv.v1, k);
    this.vert(d, n, uv.u0, uv.v1, k);
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /** 四角各一个颜色的四边形：假的环境光遮蔽，不花任何运行开销 */
  shade(a: V3, b: V3, c: V3, d: V3, ca: string, cb: string, cc: string, cd: string, uv: Uv = WHITE) {
    this.quad(a, b, c, d, ca, uv);
    const n = this.col.length - 12;
    [ca, cb, cc, cd].forEach((h, i) => this.col.splice(n + i * 3, 3, ...rgb(h)));
  }

  /**
   * 方块，底面中心在 (x, y, z)。r > 0 时倒角并做圆润法线（玩具感的来源）。
   * front 给正面贴图；skip 里的面不画（b 底 / k 背）。
   */
  box(w: number, h: number, d: number, x: number, y: number, z: number, color: string, r = 0, front?: Uv, skip = 'b', back?: Uv) {
    const X = w / 2;
    const Z = d / 2;
    if (r <= 0) {
      const a = x - X, b = x + X, y0 = y, y1 = y + h, f = z + Z, k = z - Z;
      this.quad([a, y0, f], [b, y0, f], [b, y1, f], [a, y1, f], front ? '#ffffff' : color, front);
      if (!skip.includes('k')) this.quad([b, y0, k], [a, y0, k], [a, y1, k], [b, y1, k], back ? '#ffffff' : color, back);
      this.quad([b, y0, f], [b, y0, k], [b, y1, k], [b, y1, f], color);
      this.quad([a, y0, k], [a, y0, f], [a, y1, f], [a, y1, k], color);
      this.quad([a, y1, f], [b, y1, f], [b, y1, k], [a, y1, k], color);
      if (!skip.includes('b')) this.quad([a, y0, k], [b, y0, k], [b, y0, f], [a, y0, f], color);
      return;
    }
    r = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
    const c = rgb(color);
    const cy = y + h / 2;
    const Y = h / 2;
    const half: V3 = [X, Y, Z];
    // 每个角 3 个点，分别属于三个面
    const id: number[][] = [];
    for (let k = 0; k < 8; k++) {
      const s: V3 = [k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1];
      const row: number[] = [];
      for (let ax = 0; ax < 3; ax++) {
        const p: V3 = [0, 0, 0];
        const n: V3 = [0, 0, 0];
        for (let q = 0; q < 3; q++) p[q] = s[q] * (half[q] - (q === ax ? 0 : r));
        n[ax] = s[ax];
        row.push(this.vert([p[0] + x, p[1] + cy, p[2] + z], n, WHITE.u0, WHITE.v0, c));
      }
      id.push(row);
    }
    const tri = (a: number, b: number, e: number, flip: boolean) => (flip ? this.idx.push(a, e, b) : this.idx.push(a, b, e));
    const quad = (a: number, b: number, e: number, f: number, flip: boolean) => {
      tri(a, b, e, flip);
      tri(a, e, f, flip);
    };
    for (let ax = 0; ax < 3; ax++) {
      const u = 1 << ((ax + 1) % 3);
      const v = 1 << ((ax + 2) % 3);
      for (const s of [0, 1]) {
        if (ax === 1 && s === 0 && skip.includes('b')) continue;
        if (ax === 2 && s === 0 && skip.includes('k')) continue;
        const o = s << ax;
        quad(id[o][ax], id[o | u][ax], id[o | u | v][ax], id[o | v][ax], s === 0);
      }
    }
    // 12 条棱
    for (let ax = 0; ax < 3; ax++) {
      const a1 = (ax + 1) % 3;
      const a2 = (ax + 2) % 3;
      for (const s1 of [0, 1]) for (const s2 of [0, 1]) {
        if (skip.includes('b') && ((a1 === 1 && s1 === 0) || (a2 === 1 && s2 === 0))) continue;
        const o = (s1 << a1) | (s2 << a2);
        const e = o | (1 << ax);
        quad(id[o][a1], id[e][a1], id[e][a2], id[o][a2], (s1 ^ s2) === 0);
      }
    }
    for (let k = 0; k < 8; k++) {
      if (skip.includes('b') && !(k & 2)) continue;
      const odd = ((k & 1) + ((k >> 1) & 1) + ((k >> 2) & 1)) % 2 === 1;
      tri(id[k][0], id[k][1], id[k][2], !odd);
    }
    const e = 0.0015;
    if (front) this.quad([x - X + r, y + r, z + Z + e], [x + X - r, y + r, z + Z + e], [x + X - r, y + h - r, z + Z + e], [x - X + r, y + h - r, z + Z + e], '#ffffff', front);
    if (back) this.quad([x + X - r, y + r, z - Z - e], [x - X + r, y + r, z - Z - e], [x - X + r, y + h - r, z - Z - e], [x + X - r, y + h - r, z - Z - e], '#ffffff', back);
  }

  /** 旋转体。prof: [半径, 高度, 颜色]；wrap 指定哪一段贴标签（标签正对 +z） */
  lathe(prof: [number, number, string][], x: number, y: number, z: number, seg = 8, wrap = -1, label?: Uv) {
    for (let i = 0; i < prof.length - 1; i++) {
      const [r0, y0, col] = prof[i];
      const [r1, y1] = prof[i + 1];
      const dy = y1 - y0;
      const dr = r1 - r0;
      const len = Math.hypot(dy, dr) || 1;
      const ny = -dr / len;
      const nr = dy / len;
      const lab = i === wrap && label ? label : null;
      const c = rgb(lab ? '#ffffff' : col);
      const base = this.pos.length / 3;
      for (let j = 0; j <= seg; j++) {
        // 从背面开始绕，标签中心落在正前方
        const a = (j / seg) * Math.PI * 2 + Math.PI;
        const s = Math.sin(a);
        const k = Math.cos(a);
        // 标签只占正面半圈，两侧用标签边缘的底色
        const t = Math.min(1, Math.max(0, (j / seg - 0.22) / 0.56));
        const u = lab ? lab.u0 + (lab.u1 - lab.u0) * t : WHITE.u0;
        this.vert([x + s * r0, y + y0, z + k * r0], [s * nr, ny, k * nr], u, lab ? lab.v0 : WHITE.v0, c);
        this.vert([x + s * r1, y + y1, z + k * r1], [s * nr, ny, k * nr], u, lab ? lab.v1 : WHITE.v0, c);
      }
      for (let j = 0; j < seg; j++) {
        const a = base + j * 2;
        if (r0 > 1e-4) this.idx.push(a, a + 2, a + 1);
        if (r1 > 1e-4) this.idx.push(a + 1, a + 2, a + 3);
      }
    }
  }

  ball(rx: number, ry: number, rz: number, x: number, y: number, z: number, color: string, seg = 10, rings = 7, from = 0, to = 1) {
    const c = rgb(color);
    const base = this.pos.length / 3;
    for (let i = 0; i <= rings; i++) {
      const phi = (from + ((to - from) * i) / rings) * Math.PI;
      const sy = Math.cos(phi);
      const sr = Math.sin(phi);
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * Math.PI * 2;
        const n: V3 = [Math.sin(a) * sr, sy, Math.cos(a) * sr];
        this.vert([x + n[0] * rx, y + n[1] * ry, z + n[2] * rz], [n[0] / rx, n[1] / ry, n[2] / rz], WHITE.u0, WHITE.v0, c);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j;
      const b = a + seg + 1;
      this.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }

  /** 平放在地上的五角星 / 立起来的五角星用 at() 转 */
  star(R: number, r: number, h: number, color: string, points = 5) {
    const c = rgb(color);
    const ring: V3[] = [];
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * Math.PI * 2;
      const q = i % 2 === 0 ? R : r;
      ring.push([Math.sin(a) * q, Math.cos(a) * q, 0]);
    }
    for (const s of [1, -1]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const apex: V3 = [0, 0, h * s];
        const p = s > 0 ? [apex, b, a] : [apex, a, b];
        const e1 = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
        const e2 = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
        const n: V3 = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
        const k = this.vert(p[0], n, WHITE.u0, WHITE.v0, c);
        this.vert(p[1], n, WHITE.u0, WHITE.v0, c);
        this.vert(p[2], n, WHITE.u0, WHITE.v0, c);
        this.idx.push(k, k + 1, k + 2);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    // 法线、颜色压成 8 位，手机显存和带宽都省一半以上
    const n = new Int8Array(this.nor.length);
    for (let i = 0; i < n.length; i++) n[i] = Math.round(Math.max(-1, Math.min(1, this.nor[i])) * 127);
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3, true));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const c = new Uint16Array(this.col.length);
    for (let i = 0; i < c.length; i++) c[i] = Math.round(Math.max(0, Math.min(1, this.col[i])) * 65535);
    g.setAttribute('color', new THREE.BufferAttribute(c, 3, true));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

/** 共用顶点、各自控制显示多少（货卖掉就少画一截） */
export function shareGeometry(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.getAttribute(k));
  g.setIndex(src.getIndex());
  g.boundingSphere = src.boundingSphere;
  return g;
}
