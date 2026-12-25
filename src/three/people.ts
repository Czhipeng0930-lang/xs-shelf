import * as THREE from 'three';
import type { Theme } from '../game/levels';
import { BOSS_LOOKS } from './bosses';
import { Geo } from './geo';
import { Xray, type Limb, type Wear } from './xray';

export const MAX_PEOPLE = 72;
const MAX_BOSS = 16;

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
  /** 是哪家店的老板；vip 才看 */
  boss?: Theme;
  basket: boolean;
  staff: boolean;
  /** 伸手拿货 0~1 */
  reach: number;
  hop: number;
  /** 被货架挡住时隔着货架描的那圈边：什么颜色；不给就不描 */
  ghost?: string;
  /** 快走掉了：那圈边描粗一点 */
  late?: boolean;
  /** 冻住 1，走慢 0.35：身上泛冰蓝 */
  ice?: number;
  /** 抱着一箱货 */
  box?: boolean;
  /** 推着购物车，装了几成 0~1 */
  cart?: number;
  /** 指定打扮；不给就按长相算 */
  wear?: { tail?: boolean; hat?: boolean; glasses?: boolean; skirt?: boolean; kid?: boolean; shirt?: string; big?: number; helmet?: boolean };
}

const HIP = 0.25;
const SHOULDER = 0.52;
const HEAD = 0.76;

/** 画的先后：货架先画，再描被挡住的人，最后才画真人 */
export const BEHIND = 3;

/** 店里的小人：按部位做实例化，四十来个人一共十来次绘制 */
export class PeopleMesh {
  group = new THREE.Group();
  private parts: Record<string, THREE.InstancedMesh> = {};
  private counts: Record<string, number> = {};
  private m = new THREE.Matrix4();
  private root = new THREE.Matrix4();
  private hand = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3(1, 1, 1);
  private c = new THREE.Color();
  private frost = new THREE.Color('#8fdcff');
  private ice = 0;
  readonly xray: Xray;

  constructor(mat: THREE.Material, blobTex: THREE.Texture) {
    const shapes: Record<string, (g: Geo) => void> = {};
    const add = (id: string, fn: (g: Geo) => void, material: THREE.Material = mat, max = MAX_PEOPLE) => {
      shapes[id] = fn;
      const g = new Geo();
      fn(g);
      const mesh = new THREE.InstancedMesh(g.build(), material, max);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, this.c.set('#fff'));
      mesh.receiveShadow = false;
      mesh.renderOrder = BEHIND;
      this.parts[id] = mesh;
      this.group.add(mesh);
    };
    add('head', (g) => {
      g.ball(0.205, 0.195, 0.19, 0, 0, 0, '#ffffff', 10, 7);
      for (const s of [-1, 1]) {
        g.ball(0.024, 0.032, 0.014, s * 0.075, -0.005, 0.176, '#1b1714', 5, 3);
        g.ball(0.03, 0.02, 0.01, s * 0.122, -0.055, 0.148, '#ff8f7a', 5, 3);
        g.ball(0.036, 0.045, 0.03, s * 0.2, -0.02, 0, '#ffffff', 5, 3);
      }
      g.box(0.05, 0.012, 0.012, 0, -0.082, 0.17, '#a8503c');
    });
    const cap = (g: Geo) => {
      g.ball(0.222, 0.212, 0.212, 0, 0.02, -0.022, '#ffffff', 10, 5, 0, 0.56);
      g.at(0, 0.09, 0.115, 0, () => g.ball(0.19, 0.075, 0.09, 0, 0, 0, '#ffffff', 8, 4), 1, -0.35);
    };
    add('hair0', cap);
    add('hair1', (g) => {
      cap(g);
      g.ball(0.095, 0.095, 0.095, 0, 0.235, -0.06, '#ffffff', 7, 5);
    });
    add('hair2', (g) => {
      cap(g);
      for (const s of [-1, 1]) g.ball(0.065, 0.15, 0.13, s * 0.175, -0.07, -0.045, '#ffffff', 6, 4);
      g.ball(0.2, 0.19, 0.09, 0, -0.06, -0.13, '#ffffff', 8, 5);
    });
    add('body', (g) => {
      g.lathe([[0.135, 0, '#ffffff'], [0.17, 0.03, '#ffffff'], [0.158, 0.2, '#ffffff'], [0.09, 0.32, '#ffffff'], [0, 0.34, '#ffffff']], 0, 0, 0, 9);
    });
    const arm = (g: Geo) => {
      g.at(0, 0, 0, 0, () => g.ball(0.05, 0.12, 0.052, 0, -0.095, 0, '#ffffff', 6, 4));
      g.ball(0.042, 0.042, 0.042, 0, -0.215, 0, '#ffe0c4', 5, 3);
    };
    add('armL', arm);
    add('armR', arm);
    const leg = (g: Geo) => {
      g.lathe([[0.062, -0.2, '#ffffff'], [0.074, 0, '#ffffff'], [0, 0.03, '#ffffff']], 0, 0, 0, 6);
      g.box(0.115, 0.075, 0.17, 0, -0.25, 0.022, '#4a3a34');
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
    add('tail', (g) => {
      g.ball(0.05, 0.05, 0.04, 0, 0.06, -0.2, '#ff6a5c', 6, 5);
      g.at(0, -0.03, -0.265, 0, () => g.ball(0.068, 0.15, 0.07, 0, 0, 0, '#ffffff', 8, 7), 1, 0.35);
    });
    add('glasses', (g) => {
      for (const s of [-1, 1]) g.at(s * 0.077, -0.005, 0.194, 0, () => g.lathe([[0.052, -0.008, '#3a2a22'], [0.066, -0.008, '#3a2a22'], [0.066, 0.008, '#3a2a22'], [0.052, 0.008, '#3a2a22'], [0.052, -0.008, '#3a2a22']], 0, 0, 0, 12), 1, Math.PI / 2);
      g.box(0.04, 0.012, 0.012, 0, -0.008, 0.196, '#3a2a22');
    });
    add('hat', (g) => {
      g.lathe([[0.29, 0.07, '#ffffff'], [0.29, 0.09, '#ffffff'], [0.2, 0.1, '#ffffff'], [0.18, 0.2, '#ffffff'], [0, 0.24, '#ffffff']], 0, 0, -0.01, 14);
      g.lathe([[0.206, 0.095, '#e8604c'], [0.2, 0.135, '#e8604c']], 0, 0, -0.01, 14);
    });
    add('skirt', (g) => g.lathe([[0.215, -0.09, '#ffffff'], [0.15, 0.06, '#ffffff'], [0.14, 0.1, '#ffffff']], 0, 0, 0, 12));
    add('cart', (g) => {
      // 超市推车：红框、银网、四个轮子，推在身前
      const z = 0.56;
      const bar = '#c9d2d6';
      for (const s of [-1, 1]) {
        g.box(0.022, 0.24, 0.6, s * 0.225, 0.3, z, '#dfe6e8');
        g.box(0.034, 0.034, 0.66, s * 0.225, 0.53, z, '#ee3f35');
        g.box(0.026, 0.34, 0.03, s * 0.2, 0.04, z - 0.24, bar);
        g.box(0.026, 0.34, 0.03, s * 0.2, 0.04, z + 0.2, bar);
        for (const w of [-0.24, 0.2]) g.ball(0.022, 0.05, 0.05, s * 0.2, 0.05, z + w, '#2b2f33', 6, 6);
        g.box(0.024, 0.1, 0.1, s * 0.2, 0.54, z - 0.34, bar);
      }
      g.box(0.45, 0.24, 0.022, 0, 0.3, z + 0.3, '#dfe6e8');
      g.box(0.45, 0.2, 0.022, 0, 0.3, z - 0.3, '#cfd8db');
      g.box(0.45, 0.02, 0.6, 0, 0.29, z, '#aeb9bd');
      g.box(0.48, 0.034, 0.034, 0, 0.53, z + 0.32, '#ee3f35');
      g.box(0.46, 0.045, 0.045, 0, 0.62, z - 0.38, '#ee3f35', 0.01);
    });
    add('load', (g) => {
      const z = 0.56;
      [['#ffb52e', -0.12, -0.17, 0.24], ['#2f9e5b', 0.04, -0.19, 0.3], ['#ff93ab', 0.14, -0.02, 0.22], ['#4a90e2', -0.1, 0.03, 0.32], ['#f4f1e6', 0.05, 0.14, 0.26], ['#e4402f', -0.13, 0.2, 0.2]].forEach(([c, x, dz, h]) =>
        g.box(0.13, h as number, 0.14, x as number, 0, z + (dz as number), c as string, 0.015),
      );
    });
    // 四位老板的行头：帽子、身上、手里各一块，只有在场的那位会画
    const themes = Object.keys(BOSS_LOOKS) as Theme[];
    for (const t of themes) {
      add(`hat-${t}`, BOSS_LOOKS[t].hat, mat, MAX_BOSS);
      add(`robe-${t}`, BOSS_LOOKS[t].robe, mat, MAX_BOSS);
      add(`prop-${t}`, BOSS_LOOKS[t].prop, mat, MAX_BOSS);
    }
    // 描边用的整个人：头和帽子跟真人一样，身子收成一个圆墩墩的棋子，线条才干净
    const pawn = (g: Geo) => g.lathe([[0, 0.02, '#fff'], [0.13, 0.03, '#fff'], [0.17, 0.12, '#fff'], [0.205, 0.3, '#fff'], [0.2, 0.44, '#fff'], [0.13, 0.56, '#fff'], [0, 0.62, '#fff']], 0, 0, 0, 14);
    const limb = (wear: Wear, id: string, y: number): Limb => ({ wear, build: shapes[id], y });
    this.xray = new Xray(
      [
        { wear: 'base', build: pawn, y: 0 }, { wear: 'base', build: (g) => g.ball(0.224, 0.214, 0.212, 0, 0.012, -0.01, '#fff', 14, 9), y: HEAD },
        limb('bun', 'hair1', HEAD), limb('bob', 'hair2', HEAD), limb('hat', 'hat', HEAD), limb('tail', 'tail', HEAD),
        ...themes.flatMap((t): Limb[] => [{ wear: t, build: BOSS_LOOKS[t].hatLine, y: HEAD }, { wear: t, build: BOSS_LOOKS[t].robeLine, y: HIP }]),
        { wear: 'cart', build: (g) => {
          g.box(0.48, 0.28, 0.66, 0, 0.29, 0.56, '#fff', 0.03);
          g.box(0.4, 0.3, 0.42, 0, 0, 0.56, '#fff');
          g.box(0.46, 0.05, 0.05, 0, 0.62, 0.18, '#fff');
        }, y: 0 },
      ],
      MAX_PEOPLE,
    );
    this.group.add(this.xray.mesh);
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
    const i = this.counts[id];
    if (i >= mesh.instanceMatrix.count) return;
    this.counts[id]++;
    mesh.setMatrixAt(i, this.m);
    if (color) mesh.setColorAt(i, this.ice > 0 ? this.c.set(color).lerp(this.frost, this.ice * 0.6) : this.c.set(color));
  }

  private joint(x: number, y: number, z: number, rx: number, rz = 0) {
    this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(rx, 0, rz)), this.s.set(1, 1, 1));
    this.m.premultiply(this.root);
  }

  /** 每人的小打扮由长相算出来，同一位顾客始终一个样 */
  private dress(l: Pose['look']) {
    const k = l.skin * 5 + l.shirt * 11 + l.pants * 3 + l.hair * 7 + l.style;
    return { tail: k % 5 === 1, hat: k % 7 === 3, glasses: k % 4 === 2, skirt: k % 3 === 1, kid: k % 9 === 4 };
  }

  update(poses: Pose[]) {
    for (const k of Object.keys(this.parts)) this.counts[k] = 0;
    this.xray.begin();
    for (const o of poses) {
      if (this.counts.blob >= MAX_PEOPLE) break;
      this.ice = o.ice ?? 0;
      const sw = o.moving ? Math.sin(o.walk * 11) * 0.62 : 0;
      const bob = (o.moving ? Math.abs(Math.sin(o.walk * 11)) * 0.035 : Math.sin(o.walk * 2.4) * 0.006) + o.hop;
      const d = o.wear ? { tail: false, hat: false, glasses: false, skirt: false, kid: false, ...o.wear } : this.dress(o.look);
      const plain = !o.staff && !o.vip;
      const lord = o.vip ? BOSS_LOOKS[o.boss ?? 'flagship'] : null;
      const who = o.boss ?? 'flagship';
      const helmet = plain && !!o.wear?.helmet;
      const hat = plain && d.hat;
      const scale = o.vip ? 1.12 : plain && d.kid && o.cart === undefined ? 0.8 : 1.04;
      const grow = scale * (o.wear?.big ?? 1);
      this.root.compose(this.p.set(o.x, bob, o.z), this.q.setFromEuler(this.e.set(0, o.face, o.moving ? Math.sin(o.walk * 11) * 0.05 : 0)), this.s.set(grow, grow, grow));
      const shirt = o.staff ? '#f7f3e6' : lord?.shirt ?? o.wear?.shirt ?? SHIRT[o.look.shirt % SHIRT.length];
      const pants = o.staff ? '#2f3a38' : lord ? lord.pants : PANTS[o.look.pants % PANTS.length];
      if (o.ghost) {
        const on: Wear[] = [];
        if (o.vip) on.push(who);
        else if (helmet) on.push('bun');
        else if (hat) on.push('hat');
        else {
          if (o.look.style % 3) on.push(o.look.style % 3 === 1 ? 'bun' : 'bob');
          if (d.tail) on.push('tail');
        }
        if (o.cart !== undefined) on.push('cart');
        this.xray.add(this.root, on, o.x, o.z, (o.cart !== undefined ? 2.4 : lord ? 1.4 : 1.1) * grow, (lord ? 1.4 : 1.25) * grow, o.ghost, !!o.late);
      }
      this.joint(0, HEAD, 0.005, 0);
      this.put('head', lord?.skin ?? SKIN[o.look.skin % SKIN.length]);
      if (o.staff) this.put('cap');
      else if (lord || helmet) this.put(`hat-${lord ? who : 'bulk'}`, '#ffffff');
      // 戴帽子的不扎丸子头，不然会从帽顶戳出来
      else this.put(`hair${hat ? 0 : o.look.style % 3}`, HAIR[o.look.hair % HAIR.length]);
      if (plain) {
        if (hat) this.put('hat', d.skirt ? '#ffe9b8' : SHIRT[(o.look.shirt + 3) % SHIRT.length]);
        else if (d.tail) this.put('tail', HAIR[o.look.hair % HAIR.length]);
        if (d.glasses) this.put('glasses');
      }
      this.joint(0, HIP, 0, 0);
      this.put('body', shirt);
      if (lord) this.put(`robe-${who}`, '#ffffff');
      if (plain && d.skirt) this.put('skirt', shirt);
      const push = o.cart !== undefined;
      const reach = o.box ? -1.25 : push ? -0.75 : -1.5 * o.reach;
      // 老板拿东西的那只手：朝着镜头的那边，转身也看得见
      const near = lord ? (Math.sin(o.face) > 0.2 ? -1 : 1) : 0;
      this.joint(-0.165, SHOULDER, 0, near < 0 ? -0.45 + reach : o.box || push ? reach : -sw + reach, o.box ? 0 : near < 0 ? -0.5 : -0.28);
      if (near < 0) this.hand.copy(this.m);
      this.put('armL', shirt);
      this.joint(0.165, SHOULDER, 0, o.basket || near > 0 ? -0.45 + reach : o.box || push ? reach : sw + reach, o.box ? 0 : near > 0 ? 0.5 : 0.28);
      if (near > 0) this.hand.copy(this.m);
      this.put('armR', shirt);
      if (lord) {
        // 手里的东西跟着手走，但总是微微往外、往前甩，不扎进肚子里
        this.m.compose(this.p.set(0, -0.215, 0), this.q.setFromEuler(this.e.set(-reach * 0.35 - 0.35 + (o.moving ? Math.sin(o.walk * 11) * 0.16 : 0), 0, 0.22 * near)), this.s.set(1.15, 1.15, 1.15)).premultiply(this.hand);
        this.put(`prop-${who}`, '#ffffff');
      }
      if (o.box) {
        this.joint(0, SHOULDER - 0.08, 0, 0);
        this.put('box');
      }
      if (o.basket) {
        this.joint(0.215, SHOULDER + 0.02, 0.06, 0, 0);
        this.put('basket');
      }
      if (o.cart !== undefined) {
        this.joint(0, 0, 0, 0);
        this.put('cart');
        if (o.cart > 0) {
          this.m.compose(this.p.set(0, 0.31, 0), this.q.identity(), this.s.set(1, 0.25 + 0.95 * o.cart, 1)).premultiply(this.root);
          this.put('load');
        }
      }
      this.joint(-0.075, HIP, 0, sw);
      this.put('legL', pants);
      this.joint(0.075, HIP, 0, -sw);
      this.put('legR', pants);
      this.m.makeTranslation(o.x, 0.012, o.z);
      this.put('blob');
    }
    this.xray.end();
    for (const [k, mesh] of Object.entries(this.parts)) {
      mesh.count = this.counts[k];
      mesh.visible = mesh.count > 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }
}
