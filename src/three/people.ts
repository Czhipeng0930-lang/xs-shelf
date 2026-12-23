import * as THREE from 'three';
import { Geo } from './geo';

export const MAX_PEOPLE = 44;

const SKIN = ['#ffd9b8', '#f6c49a', '#e0a272', '#b87850'];
const SHIRT = ['#f2603f', '#ff93ab', '#ffb930', '#4a90e2', '#8a5cc9', '#3cb4a4', '#7cc04a', '#f4f1e6'];
const PANTS = ['#39506e', '#5c4a3c', '#2f3540', '#7a5a8c'];
const HAIR = ['#2b211d', '#5a3822', '#8a5a2e', '#1f2230', '#c8c3bd'];

export interface Pose {
  x: number;
  z: number;
  face: number;
  walk: number;
  moving: boolean;
  look: { skin: number; shirt: number; pants: number; hair: number; style: number };
  vip: boolean;
  basket: boolean;
  staff: boolean;
  /** 伸手拿货 0~1 */
  reach: number;
  hop: number;
  /** 抱着一箱货 */
  box?: boolean;
}

const HIP = 0.25;
const SHOULDER = 0.52;
const HEAD = 0.76;

/** 店里的小人：按部位做实例化，四十来个人一共十来次绘制 */
export class PeopleMesh {
  group = new THREE.Group();
  private parts: Record<string, THREE.InstancedMesh> = {};
  private counts: Record<string, number> = {};
  private m = new THREE.Matrix4();
  private root = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private c = new THREE.Color();

  constructor(mat: THREE.Material, blobTex: THREE.Texture) {
    const add = (id: string, fn: (g: Geo) => void, material: THREE.Material = mat) => {
      const g = new Geo();
      fn(g);
      const mesh = new THREE.InstancedMesh(g.build(), material, MAX_PEOPLE);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.c.set('#fff'));
      mesh.receiveShadow = false;
      this.parts[id] = mesh;
      this.group.add(mesh);
    };
    add('head', (g) => {
      g.ball(0.205, 0.195, 0.19, 0, 0, 0, '#ffffff', 14, 10);
      for (const s of [-1, 1]) {
        g.ball(0.024, 0.032, 0.014, s * 0.075, -0.005, 0.176, '#1b1714', 6, 5);
        g.ball(0.03, 0.02, 0.01, s * 0.122, -0.055, 0.148, '#ff8f7a', 6, 4);
        g.ball(0.036, 0.045, 0.03, s * 0.2, -0.02, 0, '#ffffff', 6, 5);
      }
      g.box(0.05, 0.012, 0.012, 0, -0.082, 0.17, '#a8503c');
    });
    const cap = (g: Geo) => {
      g.ball(0.222, 0.212, 0.212, 0, 0.02, -0.022, '#ffffff', 14, 8, 0, 0.56);
      g.at(0, 0.09, 0.115, 0, () => g.ball(0.19, 0.075, 0.09, 0, 0, 0, '#ffffff', 12, 6), 1, -0.35);
    };
    add('hair0', cap);
    add('hair1', (g) => {
      cap(g);
      g.ball(0.095, 0.095, 0.095, 0, 0.235, -0.06, '#ffffff', 10, 7);
    });
    add('hair2', (g) => {
      cap(g);
      for (const s of [-1, 1]) g.ball(0.065, 0.15, 0.13, s * 0.175, -0.07, -0.045, '#ffffff', 8, 6);
      g.ball(0.2, 0.19, 0.09, 0, -0.06, -0.13, '#ffffff', 10, 7);
    });
    add('body', (g) => {
      g.lathe([[0.135, 0, '#ffffff'], [0.17, 0.03, '#ffffff'], [0.158, 0.2, '#ffffff'], [0.09, 0.32, '#ffffff'], [0, 0.34, '#ffffff']], 0, 0, 0, 12);
    });
    const arm = (g: Geo) => {
      g.at(0, 0, 0, 0, () => g.ball(0.05, 0.12, 0.052, 0, -0.095, 0, '#ffffff', 8, 7));
      g.ball(0.042, 0.042, 0.042, 0, -0.215, 0, '#ffe0c4', 7, 5);
    };
    add('armL', arm);
    add('armR', arm);
    const leg = (g: Geo) => {
      g.lathe([[0.062, -0.2, '#ffffff'], [0.074, 0, '#ffffff'], [0, 0.03, '#ffffff']], 0, 0, 0, 8);
      g.box(0.115, 0.075, 0.17, 0, -0.25, 0.022, '#4a3a34', 0.025);
    };
    add('legL', leg);
    add('legR', leg);
    add('basket', (g) => {
      g.box(0.25, 0.13, 0.17, 0, -0.42, 0.06, '#ee3f35', 0.02);
      g.box(0.21, 0.02, 0.13, 0, -0.288, 0.06, '#8f1f1a');
      g.box(0.07, 0.1, 0.06, -0.05, -0.3, 0.06, '#2f9e5b');
      g.box(0.06, 0.12, 0.05, 0.05, -0.3, 0.05, '#ffb52e');
      for (const s of [-1, 1]) g.box(0.012, 0.17, 0.02, s * 0.11, -0.3, 0.06, '#c22c24');
      g.box(0.23, 0.014, 0.022, 0, -0.135, 0.06, '#c22c24');
    });
    add('box', (g) => {
      g.box(0.4, 0.3, 0.3, 0, -0.1, 0.27, '#cf9250', 0.015);
      g.box(0.08, 0.306, 0.306, 0, -0.103, 0.27, '#f4dfb4');
    });
    add('cap', (g) => {
      g.ball(0.232, 0.17, 0.222, 0, 0.06, -0.015, '#17755a', 14, 7, 0, 0.5);
      g.box(0.26, 0.02, 0.15, 0, 0.055, 0.2, '#0f5744', 0.008);
      g.box(0.07, 0.05, 0.012, 0, 0.09, 0.2, '#ffe3a3');
      g.box(0.24, 0.3, 0.05, 0, -0.52, 0.145, '#17755a', 0.02);
    });
    add('crown', (g) => {
      g.lathe([[0.13, 0.17, '#ffc62e'], [0.14, 0.23, '#ffc62e'], [0.12, 0.23, '#e09a1a']], 0, 0, 0, 10);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g.lathe([[0.042, 0.21, '#ffc62e'], [0.006, 0.32, '#fff0a8']], Math.sin(a) * 0.125, 0, Math.cos(a) * 0.125, 5);
      }
    });
    const blob = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.62, 0.52).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, color: '#5a3c1e', opacity: 0.42 }),
      MAX_PEOPLE,
    );
    blob.frustumCulled = false;
    blob.renderOrder = 1;
    this.parts.blob = blob;
    this.group.add(blob);
  }

  private put(id: string, color?: string) {
    const mesh = this.parts[id];
    const i = this.counts[id]++;
    mesh.setMatrixAt(i, this.m);
    if (color) mesh.setColorAt(i, this.c.set(color));
  }

  private joint(x: number, y: number, z: number, rx: number, rz = 0) {
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, 0, rz)), this.s.set(1, 1, 1));
    this.m.premultiply(this.root);
  }

  update(poses: Pose[]) {
    for (const k of Object.keys(this.parts)) this.counts[k] = 0;
    for (const o of poses.slice(0, MAX_PEOPLE)) {
      const sw = o.moving ? Math.sin(o.walk * 11) * 0.62 : 0;
      const bob = (o.moving ? Math.abs(Math.sin(o.walk * 11)) * 0.035 : Math.sin(o.walk * 2.4) * 0.006) + o.hop;
      const scale = o.vip ? 1.12 : 1.04;
      this.root.compose(this.p.set(o.x, bob, o.z), this.q.setFromEuler(this.e.set(0, o.face, o.moving ? Math.sin(o.walk * 11) * 0.05 : 0)), this.s.set(scale, scale, scale));
      const shirt = o.staff ? '#f7f3e6' : o.vip ? '#ffce3a' : SHIRT[o.look.shirt % SHIRT.length];
      const pants = o.staff ? '#2f3a38' : o.vip ? '#6a3f9a' : PANTS[o.look.pants % PANTS.length];
      this.joint(0, HEAD, 0.005, 0);
      this.put('head', SKIN[o.look.skin % SKIN.length]);
      if (o.staff) this.put('cap');
      else this.put(`hair${o.look.style % 3}`, HAIR[o.look.hair % HAIR.length]);
      if (o.vip) this.put('crown');
      this.joint(0, HIP, 0, 0);
      this.put('body', shirt);
      const reach = o.box ? -1.25 : -1.5 * o.reach;
      this.joint(-0.165, SHOULDER, 0, o.box ? reach : -sw + reach, o.box ? 0 : -0.28);
      this.put('armL', shirt);
      this.joint(0.165, SHOULDER, 0, o.basket ? -0.45 : o.box ? reach : sw + reach, o.box ? 0 : 0.28);
      this.put('armR', shirt);
      if (o.box) {
        this.joint(0, SHOULDER - 0.08, 0, 0);
        this.put('box');
      }
      if (o.basket) {
        this.joint(0.215, SHOULDER + 0.02, 0.06, 0, 0);
        this.put('basket');
      }
      this.joint(-0.075, HIP, 0, sw);
      this.put('legL', pants);
      this.joint(0.075, HIP, 0, -sw);
      this.put('legR', pants);
      this.m.makeTranslation(o.x, 0.012, o.z);
      this.put('blob');
    }
    for (const [k, mesh] of Object.entries(this.parts)) {
      mesh.count = this.counts[k];
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
