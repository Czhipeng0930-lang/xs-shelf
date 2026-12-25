import * as THREE from 'three';
import { RULES, type Tip } from '../game/battle';
import type { MakeCanvas } from './atlas';
import { Geo } from './geo';

/** 贴地圈的花样：抢购圈、光芒、冰圈、方框、脚下告急的红饼 */
const TILES = ['zone', 'rays', 'ice', 'frame', 'late'] as const;
export type RingLook = (typeof TILES)[number];
const MAX_RING = 80;

function ringSheet(make: MakeCanvas) {
  const S = 256;
  const cv = make(S * 4, S * 2);
  const c = cv.getContext('2d')!;
  const cell = (id: RingLook, fn: () => void) => {
    const i = TILES.indexOf(id);
    c.save();
    c.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
    c.beginPath();
    c.rect(-S / 2 + 1, -S / 2 + 1, S - 2, S - 2);
    c.clip();
    fn();
    c.restore();
  };
  const W = (a: number) => `rgba(255,255,255,${a})`;
  cell('zone', () => {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 112);
    g.addColorStop(0, W(0.08));
    g.addColorStop(1, W(0.34));
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, 112, 0, 7);
    c.fill();
    c.strokeStyle = W(1);
    c.lineWidth = 13;
    c.beginPath();
    c.arc(0, 0, 112, 0, 7);
    c.stroke();
    // 一圈往里指的小三角：快来抢
    c.fillStyle = W(0.95);
    for (let i = 0; i < 8; i++) {
      c.rotate(Math.PI / 4);
      c.beginPath();
      c.moveTo(-15, -94);
      c.lineTo(15, -94);
      c.lineTo(0, -68);
      c.fill();
    }
  });
  cell('rays', () => {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const g = c.createRadialGradient(0, 0, 20, 0, 0, 124);
      g.addColorStop(0, W(0.95));
      g.addColorStop(0.6, W(i % 2 ? 0.5 : 0.75));
      g.addColorStop(1, W(0));
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, 0);
      const a = (i / n) * Math.PI * 2;
      const w = i % 2 ? 0.1 : 0.17;
      c.lineTo(Math.cos(a - w) * 125, Math.sin(a - w) * 125);
      c.lineTo(Math.cos(a + w) * 125, Math.sin(a + w) * 125);
      c.fill();
    }
  });
  cell('ice', () => {
    c.fillStyle = W(0.3);
    c.beginPath();
    c.arc(0, 0, 108, 0, 7);
    c.fill();
    c.strokeStyle = W(1);
    c.lineCap = 'round';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(0, 0, 112, 0, 7);
    c.stroke();
    for (let i = 0; i < 6; i++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -88);
      c.moveTo(0, -52);
      c.lineTo(-22, -74);
      c.moveTo(0, -52);
      c.lineTo(22, -74);
      c.stroke();
    }
  });
  cell('frame', () => {
    c.lineWidth = 26;
    c.strokeStyle = W(0.35);
    c.beginPath();
    c.roundRect(-104, -104, 208, 208, 44);
    c.stroke();
    c.lineWidth = 13;
    c.strokeStyle = W(1);
    c.stroke();
  });
  cell('late', () => {
    c.fillStyle = W(0.62);
    c.beginPath();
    c.arc(0, 0, 100, 0, 7);
    c.fill();
    c.strokeStyle = W(1);
    c.lineWidth = 18;
    c.beginPath();
    c.arc(0, 0, 108, 0, 7);
    c.stroke();
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 地上所有会发光的圈：全店一次绘制，每个圈各有颜色和透明度 */
export class Rings {
  readonly mesh: THREE.InstancedMesh;
  private col: THREE.InstancedBufferAttribute;
  private tile: THREE.InstancedBufferAttribute;
  private bound = new THREE.Vector2(20, 20);
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private c = new THREE.Color();

  constructor(make: MakeCanvas) {
    const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RING * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.tile = new THREE.InstancedBufferAttribute(new Float32Array(MAX_RING), 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aColor', this.col);
    g.setAttribute('aTile', this.tile);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: ringSheet(make) }, bound: { value: this.bound } },
      transparent: true,
      depthWrite: false,
      vertexShader: `attribute vec4 aColor; attribute float aTile; varying vec4 vC; varying vec2 vU; varying vec2 vP;
        void main(){ vC = aColor; vec4 w = instanceMatrix * vec4(position, 1.0); vP = w.xz; vU = (vec2(mod(aTile, 4.0), 1.0 - floor(aTile / 4.0)) + uv) * vec2(0.25, 0.5); gl_Position = projectionMatrix * modelViewMatrix * w; }`,
      fragmentShader: `uniform sampler2D map; uniform vec2 bound; varying vec4 vC; varying vec2 vU; varying vec2 vP;
        void main(){ if (abs(vP.x) > bound.x || abs(vP.y) > bound.y) discard; gl_FragColor = vec4(vC.rgb, texture2D(map, vU).a * vC.a); if (gl_FragColor.a < 0.01) discard;
        #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MAX_RING);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 5;
  }

  /** 光圈只画在店里，不漏到街上 */
  clip(cols: number, rows: number) {
    this.bound.set(cols / 2, rows / 2);
  }

  begin() {
    this.n = 0;
  }

  /** w、d 是直径 */
  add(look: RingLook, x: number, z: number, w: number, d: number, color: string, alpha: number, turn = 0) {
    if (this.n >= MAX_RING || alpha <= 0) return;
    const i = this.n++;
    this.m.compose(this.p.set(x, 0.034 + i * 0.0004, z), this.q.setFromAxisAngle(this.up, turn), this.s.set(w, 1, d));
    this.mesh.setMatrixAt(i, this.m);
    this.c.set(color);
    this.col.setXYZW(i, this.c.r, this.c.g, this.c.b, Math.min(1, alpha));
    this.tile.setX(i, TILES.indexOf(look));
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = this.col.needsUpdate = this.tile.needsUpdate = true;
  }
}

const MAX_TIP = 64;

/** 几块钱以上换成钱袋 */
export const BIG_TIP = 5;

/** 地上的小费：立着晃的金币，多的是一只钱袋。快没了就一闪一闪 */
export class Tips {
  readonly group = new THREE.Group();
  private coin: THREE.InstancedMesh;
  private bag: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(body: THREE.Material) {
    const c = new Geo();
    // 深色粗边 + 亮黄币面，米色地板上也一眼看得见
    c.at(0, 0, 0, 0, () => {
      c.lathe([[0, -0.028, '#ffd83a'], [0.13, -0.028, '#ffd83a'], [0.13, -0.04, '#a85a00'], [0.175, -0.04, '#a85a00'], [0.175, 0.04, '#d98200'], [0.13, 0.04, '#d98200'], [0.13, 0.028, '#ffd83a'], [0, 0.028, '#ffe873']], 0, 0, 0, 14);
      for (const s of [-1, 1]) c.at(0, s * 0.031, 0, 0, () => c.box(0.055, 0.004, 0.13, 0, 0, 0, '#c06c00', 0, undefined, ''));
    }, 1, Math.PI / 2);
    const b = new Geo();
    b.ball(0.2, 0.19, 0.18, 0, 0.01, 0, '#b8602a', 12, 8);
    b.lathe([[0.1, 0.15, '#b8602a'], [0.07, 0.2, '#ffd23f'], [0.075, 0.23, '#ffd23f'], [0.13, 0.31, '#d07a3a'], [0.02, 0.28, '#8a431a']], 0, 0, 0, 10);
    b.at(0, 0.02, 0.15, 0, () => b.lathe([[0.1, 0, '#a85a00'], [0.1, 0.04, '#a85a00'], [0.08, 0.05, '#ffd83a'], [0, 0.052, '#ffe873']], 0, 0, 0, 12), 1, Math.PI / 2);
    b.at(0, 0.02, -0.15, Math.PI, () => b.lathe([[0.1, 0, '#a85a00'], [0.1, 0.04, '#a85a00'], [0.08, 0.05, '#ffd83a'], [0, 0.052, '#ffe873']], 0, 0, 0, 12), 1, Math.PI / 2);
    const make = (g: Geo) => {
      const m = new THREE.InstancedMesh(g.build(), body, MAX_TIP);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false;
      m.count = 0;
      this.group.add(m);
      return m;
    };
    this.coin = make(c);
    this.bag = make(b);
  }

  update(tips: Tip[], cols: number, rows: number, t: number) {
    let n = 0;
    let k = 0;
    for (const tip of tips) {
      const left = RULES.tipLife - tip.t;
      if (left < 1 && Math.sin(tip.t * 26) > 0.35) continue;
      const big = tip.coins >= BIG_TIP;
      if ((big ? k : n) >= MAX_TIP) continue;
      // 落地：弹两下
      const u = Math.min(1, tip.t / 0.45);
      const hop = Math.abs(Math.cos(u * Math.PI * 1.5)) * (1 - u) * 0.9;
      const size = (big ? Math.min(1.75, 0.95 + tip.coins * 0.022) : 1.18 + tip.coins * 0.08) * (0.4 + 0.6 * u) * (left < 1 ? 0.8 + left * 0.2 : 1);
      // 左右晃着亮币面，不整圈转：侧过去那一下就看不见了
      const spin = Math.sin(t * (big ? 2.4 : 3.6) + tip.id) * (big ? 0.5 : 0.75);
      this.m.compose(this.p.set(tip.x - cols / 2, 0.2 * size + hop + Math.sin(t * 3 + tip.id) * 0.02, tip.y - rows / 2), this.q.setFromEuler(this.e.set(big ? -0.25 : -0.35, spin, 0, 'XYZ')), this.s.set(size, size, size));
      if (big) this.bag.setMatrixAt(k++, this.m);
      else this.coin.setMatrixAt(n++, this.m);
    }
    this.coin.count = n;
    this.bag.count = k;
    for (const m of [this.coin, this.bag]) {
      m.visible = m.count > 0;
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
  }
}
