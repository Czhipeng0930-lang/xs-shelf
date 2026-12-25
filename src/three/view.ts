import * as THREE from 'three';
import type { Battle, Guest } from '../game/battle';
import { GUESTS, KINDS, type KindId, type Tier } from '../game/kinds';
import type { LevelDef } from '../game/levels';
import { along, bayCenter } from '../game/maps';
import type { FixtureTypeId } from '../game/types';
import { makeAtlas, type Atlas, type MakeCanvas } from './atlas';
import { Bars } from './bars';
import { Column, Fx, Halos } from './fx';
import { fixtureModel, type FixtureModel } from './fixtures';
import { Gems, gemGeometry } from './gems';
import { Geo } from './geo';
import { GOODS, type GoodId } from './goods';
import { Rings, Tips, type RingLook } from './ground';
import { Lane } from './lane';
import { Life } from './life';
import { FloorMarks } from './marks';
import { makeEnvironment, makeMaterials, shine, type Materials } from './materials';
import { MAX_PEOPLE, PeopleMesh, SHIRT, type Pose } from './people';
import { sigModel } from './sigs';
import { Shop, Street, blobTexture, floorTexture, frontOf } from './world';

export interface Insets {
  top: number;
  bottom: number;
}

interface Node {
  /** 货架编号 + 等级：变了就是换了一件 */
  id: number;
  bay: number;
  kind: KindId;
  tier: Tier;
  sig: boolean;
  ripe: boolean;
  fit: [number, number, number];
  group: THREE.Group;
  model: FixtureModel;
  pop: number;
  popFull: number;
  kick: number;
  x: number;
  z: number;
}

/** 模型占地，算光晕和小图取景用 */
const SIZE: Record<FixtureTypeId, { w: number; h: number }> = {
  'double-gondola': { w: 2, h: 1 }, 'single-wall': { w: 2, h: 1 }, endcap: { w: 1, h: 1 }, 'promo-display': { w: 1, h: 1 }, 'warehouse-rack': { w: 3, h: 1 },
  'upright-chiller': { w: 2, h: 1 }, 'island-freezer': { w: 2, h: 1 }, 'wood-display': { w: 2, h: 2 }, checkout: { w: 2, h: 1 },
};
/** 都塞进 2×1 的货位里 */
const FIT: Partial<Record<FixtureTypeId, [number, number, number]>> = { 'warehouse-rack': [0.66, 0.78, 0.95], 'wood-display': [0.68, 0.72, 0.6], endcap: [1.18, 0.94, 1.12], 'promo-display': [1.12, 0.95, 1.02], 'double-gondola': [1, 0.88, 1], 'single-wall': [1.12, 0.92, 1.05], 'upright-chiller': [1, 0.84, 1] };
/** 每种货架往外递什么 */
const THROW: Record<KindId, { good: GoodId; size: number }> = {
  snack: { good: 'chips1', size: 1.5 }, drink: { good: 'soda', size: 1.2 }, promo: { good: 'can1', size: 1.5 }, chill: { good: 'milk1', size: 1.2 },
  bulk: { good: 'rice', size: 1.7 }, daily: { good: 'tis1', size: 1.4 }, fresh: { good: 'jam', size: 1.7 }, ice: { good: 'ice1', size: 1.5 },
};
/** 走过这么多路还没买够，就算快走掉了 */
const LATE = 0.72;
/** 店外同时有几个路人 */
const STROLL = 3;
/** 璀璨货架脚下的光轮换这几种颜色 */
const PRISM = ['#ff9bd6', '#8fe3ff', '#ffe27a', '#b9a4ff', '#9df5d0'];

/** 一天里的光：早上 → 中午 → 傍晚 → 入夜 */
const SKY = [
  { sun: '#fff1dc', k: 2.9, hemi: '#f3f6ff', low: '#cfc6b6', h: 1.35, env: 0.3, glow: 0 },
  { sun: '#fffaf0', k: 3.1, hemi: '#f6f9ff', low: '#d2cabb', h: 1.4, env: 0.32, glow: 0 },
  { sun: '#ffc68c', k: 2.8, hemi: '#f4e6ee', low: '#c0a48e', h: 1.25, env: 0.28, glow: 0.04 },
  { sun: '#8398f2', k: 0.9, hemi: '#a09fe2', low: '#a5847c', h: 1.34, env: 0.22, glow: 0.42 },
];

export interface Hold {
  /** 从哪个货位拿起来的；从卡片拖出来的是 -1 */
  from: number;
  kind: KindId;
  tier: Tier;
  sig?: boolean;
  /** 手指底下的货位 */
  over: number | null;
  /** 世界坐标 */
  x: number;
  z: number;
}

/** 一间店的 3D 画面。只读 Battle，不改它 */
export class ShopView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1, 1, 120);
  readonly fx: Fx;
  yaw = 0.045;
  zoom = 1;
  pan = new THREE.Vector2();
  /** 首页展示时镜头轻轻摇 */
  sway = false;
  drawCalls = 0;
  triangles = 0;
  /** 正拖着的那件 */
  hold: Hold | null = null;

  /** 系统开了“减少动态效果”：不震屏 */
  calm = false;
  /** 画面比规则多走了不到一步的零头，补上才顺滑 */
  lead = 0;
  /** 手指正在扫的这一圈（格子坐标） */
  broom: { x: number; y: number; r: number } | null = null;
  /** 大老板进门前压一压光，0~1 */
  hush = 0;

  /** 俯得够低，货架才不会把后面那条通道的人整个挡住 */
  private pitch = 1.12;
  private W = 1;
  private H = 1;
  private dpr = 1;
  private insets: Insets = { top: 0, bottom: 0 };
  private fitDirty = true;
  private dist = 26;
  private offset = new THREE.Vector2();
  private atlas: Atlas;
  private mats: Materials;
  private floorTex: THREE.Texture;
  private street: Street | null = null;
  private shop: Shop | null = null;
  private people: PeopleMesh;
  private halos: Halos;
  private marks: FloorMarks;
  private bars: Bars;
  private lane = new Lane();
  private throwers: Record<string, THREE.InstancedMesh> = {};
  private nodes = new Map<number, Node>();
  private battle: Battle | null = null;
  private def: LevelDef | null = null;
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private lite = 0;
  private decor = 0;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private phase = 0;
  private phaseTo = 0;
  private t = 0;
  private shake = 0;
  private gold = 0;
  private twinkleT = 0;
  private thumbs = new Map<string, string>();
  private rings: Rings;
  private tips: Tips;
  private gems: Gems;
  private gemGeo = gemGeometry();
  private column: Column;
  private life: Life;
  private waves: { look: RingLook; x: number; z: number; r: number; color: string; t: number; max: number; who?: Guest }[] = [];
  private breathT = 0;
  private tmp = { m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), a: new THREE.Vector3(), z: new THREE.Vector3(), v: new THREE.Vector3() };
  private dark = 0;
  private ahead = { x: 0, y: 0, face: 0 };
  private behind = { x: 0, y: 0, face: 0 };
  private isFlat: boolean;
  private box = new THREE.Box3();
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** 店员正在哪件货架旁边吆喝 */
  private clerk = { x: 0, z: 0, bay: -1, t: 0 };

  constructor(
    canvas: HTMLCanvasElement,
    private make: MakeCanvas,
    /** 测试用的平面画法，平时不传 */
    flat?: THREE.WebGLRenderer,
  ) {
    this.isFlat = !!flat;
    this.renderer = flat ?? new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    // 自己清零，阴影那几十次绘制才算得进去
    if (!flat) r.info.autoReset = false;
    r.localClippingEnabled = true;
    this.atlas = makeAtlas(make);
    this.mats = makeMaterials(this.atlas);
    this.floorTex = floorTexture(make);

    this.sun = new THREE.DirectionalLight('#fff', 2.5);
    this.sun.position.set(-7, 12, 5.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -12;
    c.right = c.top = 12;
    c.near = 1;
    c.far = 40;
    this.hemi = new THREE.HemisphereLight('#fff', '#d8b78c', 1);
    this.scene.add(this.sun, this.hemi);

    this.people = new PeopleMesh(this.mats.body, blobTexture(make));
    this.fx = new Fx(make);
    this.bars = new Bars(make);
    this.halos = new Halos(make);
    this.marks = new FloorMarks(make);
    this.rings = new Rings(make);
    this.tips = new Tips(this.mats.body);
    this.gems = new Gems(this.gemGeo, this.mats.gem);
    this.column = new Column(make);
    this.life = new Life(this.mats.body);
    this.scene.add(this.rings.mesh, this.tips.group, this.gems.mesh, this.column.mesh, this.life.group);
    this.scene.add(this.people.group, this.fx.group, this.halos.group, this.marks.group, this.bars.mesh, this.lane.group);
    for (const [k, o] of Object.entries(THROW)) {
      const g = new Geo();
      const good = GOODS[o.good];
      if (k === 'fresh') g.at(0, 0, 0, 0, () => {
        g.ball(0.088, 0.083, 0.088, 0, 0, 0, '#e2342f', 9, 6);
        g.box(0.016, 0.04, 0.016, 0, 0.075, 0, '#6b4423');
      }, o.size);
      else g.at(0, (-good.h * o.size) / 2, 0, 0, () => good.draw(g, this.atlas, 0, 0, 0), o.size);
      const m = new THREE.InstancedMesh(g.build(), this.mats.body, 48);
      m.count = 0;
      m.frustumCulled = false;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.throwers[k] = m;
      this.scene.add(m);
    }
    this.applySky(0);
  }

  /** 金属反光用的影棚图。这一步最费时，开机时单独排一格做 */
  light() {
    if (this.isFlat) return;
    this.scene.environment = this.mats.metal.envMap = this.mats.pearl.envMap = makeEnvironment(this.renderer);
  }

  /** 显卡把画面收走又还回来：反光图和阴影要重做，不然金属发暗 */
  restore() {
    this.light();
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** 着色器先编好，头一帧才不会顿一大下。能并行编的机器上不占主线程 */
  async warm() {
    if (this.isFlat) return;
    if (this.fitDirty) this.fit();
    this.placeCamera();
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  // ---------- 布局 ----------

  resize(w: number, h: number, dpr: number) {
    this.W = Math.max(1, w);
    this.H = Math.max(1, h);
    this.dpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.W, this.H, false);
    this.fitDirty = true;
  }

  setInsets(i: Insets) {
    if (i.top === this.insets.top && i.bottom === this.insets.bottom) return;
    this.insets = i;
    this.fitDirty = true;
  }

  get width() {
    return this.W;
  }

  /** 以 1 单位 = 多少 CSS 像素，算出来给精灵和拾取用 */
  get pxPerUnit() {
    return this.H / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.dist);
  }

  private fit() {
    const board = this.def?.map.board;
    const X = (board?.cols ?? 8) / 2 + 0.24;
    const Z = (board?.rows ?? 8) / 2 + 0.24;
    const cam = this.camera;
    cam.aspect = this.W / this.H;
    const freeW = this.W - 8;
    const freeH = Math.max(120, this.H - this.insets.top - this.insets.bottom);
    const pts: THREE.Vector3[] = [];
    for (const x of [-X, X]) for (const z of [-Z, Z]) pts.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, z < 0 ? 1.7 : 0.3, z));
    pts.push(new THREE.Vector3(0, 0, Z + 0.8));
    let lo = 8;
    let hi = 90;
    let box = { x0: 0, x1: 0, y0: 0, y1: 0 };
    const v = new THREE.Vector3();
    const measure = (d: number) => {
      this.dist = d;
      this.placeCamera(false);
      box = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 };
      for (const p of pts) {
        v.copy(p).project(cam);
        const px = (v.x * 0.5 + 0.5) * this.W;
        const py = (0.5 - v.y * 0.5) * this.H;
        box.x0 = Math.min(box.x0, px);
        box.x1 = Math.max(box.x1, px);
        box.y0 = Math.min(box.y0, py);
        box.y1 = Math.max(box.y1, py);
      }
      return box.x1 - box.x0 <= freeW && box.y1 - box.y0 <= freeH;
    };
    for (let i = 0; i < 18; i++) {
      const mid = (lo + hi) / 2;
      if (measure(mid)) hi = mid;
      else lo = mid;
    }
    measure(hi);
    this.offset.set((box.x0 + box.x1) / 2 - this.W / 2, (box.y0 + box.y1) / 2 - (this.insets.top + freeH / 2));
    this.fitDirty = false;
  }

  private placeCamera(withView = true) {
    const cam = this.camera;
    const d = this.dist;
    cam.zoom = withView ? this.zoom : 1;
    const cp = Math.cos(this.pitch);
    cam.position.set(Math.sin(this.yaw) * cp * d, Math.sin(this.pitch) * d, Math.cos(this.yaw) * cp * d);
    cam.lookAt(0, 0, 0);
    if (withView) {
      const s = this.shake > 0 && !this.calm ? this.shake * 6 : 0;
      cam.setViewOffset(this.W, this.H, this.offset.x * this.zoom - this.pan.x + Math.sin(this.t * 71) * s, this.offset.y * this.zoom - this.pan.y + Math.cos(this.t * 83) * s, this.W, this.H);
    } else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /** 没被面板挡住的那块画面的中心 */
  private free() {
    return { x: this.W / 2, y: (this.insets.top + this.H - this.insets.bottom) / 2 };
  }

  /** 把店里的一点放到画面中间 */
  lookAt(l: { x: number; z: number; zoom: number }) {
    // 第一帧镜头还没摆好，这时投影出来不是数，会一直黑屏
    if (this.fitDirty) this.fit();
    if (!Number.isFinite(this.pan.x + this.pan.y + this.zoom)) this.resetView();
    this.placeCamera();
    const f = this.free();
    const p = this.project(new THREE.Vector3(l.x, 0.6, l.z));
    // 先换算回 1 倍、没平移时的位置，再按新的倍率放
    const qx = (p.x - this.W / 2 - this.pan.x) / this.zoom;
    const qy = (p.y - this.H / 2 - this.pan.y) / this.zoom;
    const z = l.zoom;
    const cx = (f.x - this.W / 2) * (1 - z);
    const cy = (f.y - this.H / 2) * (1 - z);
    const lx = Math.max(0, z - 1) * this.W * 0.5;
    const ly = Math.max(0, z - 1) * (this.H - this.insets.top - this.insets.bottom) * 0.5;
    this.zoom = z;
    this.pan.set(
      Math.max(cx - lx, Math.min(cx + lx, f.x - this.W / 2 - z * qx)),
      Math.max(cy - ly, Math.min(cy + ly, f.y - this.H / 2 - z * qy)),
    );
  }

  /** 浮字、说明牌别跑出这个框 */
  get safe() {
    return { x0: 34, x1: this.W - 34, y0: this.insets.top + 30, y1: this.H - this.insets.bottom - 4 };
  }

  resetView() {
    this.zoom = 1;
    this.pan.set(0, 0);
  }

  // ---------- 局面同步 ----------

  setBattle(b: Battle | null) {
    if (this.battle === b) return;
    this.battle = b;
    for (const n of this.nodes.values()) this.scene.remove(n.group);
    this.nodes.clear();
    this.clerk.bay = -1;
    this.hold = null;
    if (!b) return;
    const same = this.def && this.def.map === b.def.map && this.def.theme === b.def.theme;
    this.def = b.def;
    if (!same) {
      if (this.shop) {
        this.scene.remove(this.shop.group);
        this.shop.dispose();
      }
      const { board } = b.def.map;
      this.shop = new Shop(board, this.mats, this.make, this.floorTex, b.def.theme);
      this.shop.group.userData.flat = 'floor';
      this.shop.setDecor(this.decor);
      this.scene.add(this.shop.group);
      if (this.street) {
        this.scene.remove(this.street.group);
        this.street.dispose();
      }
      this.street = new Street(this.mats, this.make, board, b.def.theme);
      this.scene.add(this.street.group);
      this.life.place(board, b.def.theme);
      this.rings.clip(board.cols, board.rows);
      this.halos.clip(board.cols, board.rows);
      this.lane.setMap(b.def.map);
      this.fitDirty = true;
    }
    this.syncBays(false);
    this.renderer.shadowMap.needsUpdate = true;
  }

  bayWorld(bay: number, h = 0): THREE.Vector3 {
    const { map } = this.def!;
    const c = bayCenter(map.bays[bay]);
    return new THREE.Vector3(c.x - map.board.cols / 2, h, c.y - map.board.rows / 2);
  }

  cellWorld(x: number, y: number, h = 0) {
    const { board } = this.def!.map;
    return new THREE.Vector3(x - board.cols / 2, h, y - board.rows / 2);
  }

  topOf(bay: number): THREE.Vector3 {
    const n = this.nodes.get(bay);
    return this.bayWorld(bay, n ? n.model.height * n.fit[1] : 0.4);
  }

  private fitOf(kind: KindId, sig = false): [number, number, number] {
    return (sig ? undefined : FIT[KINDS[kind].model]) ?? [1, 1, 1];
  }

  private meshes(model: FixtureModel) {
    const group = new THREE.Group();
    const add = (geo: THREE.BufferGeometry | null, mat: THREE.Material, shadow: boolean) => {
      if (!geo) return null;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      group.add(m);
      return m;
    };
    add(model.body, this.mats.body, true);
    add(model.metal, model.pearl ? this.mats.pearl : this.mats.metal, true);
    add(model.glow, this.mats.glow, false);
    const goods = add(model.goods, this.mats.body, false);
    if (goods) goods.receiveShadow = true;
    return group;
  }


  private modelOf(kind: KindId, tier: Tier, sig = false) {
    const k = KINDS[kind];
    return sig ? sigModel(this.atlas, kind, tier) : fixtureModel(this.atlas, k.model, tier, k.variant);
  }

  private syncBays(pop: boolean) {
    const b = this.battle!;
    b.bays.forEach((s, i) => {
      const n = this.nodes.get(i);
      if (n && s && n.id === s.id && n.tier === s.tier && n.sig === s.sig) return;
      if (n) {
        this.scene.remove(n.group);
        this.nodes.delete(i);
        this.renderer.shadowMap.needsUpdate = true;
      }
      if (!s) return;
      const model = this.modelOf(s.kind, s.tier, s.sig);
      const group = this.meshes(model);
      const at = this.bayWorld(i);
      group.position.copy(at);
      group.userData.flat = ['', '#dfe5e2', '#d29a5b', '#2f7a68', '#ffc62e', '#a99bff'][s.tier];
      group.userData.tag = KINDS[s.kind].name.slice(0, 2) + s.tier + (s.sig ? '★' : '');
      this.scene.add(group);
      this.nodes.set(i, { id: s.id, bay: i, kind: s.kind, tier: s.tier, sig: s.sig, ripe: false, fit: this.fitOf(s.kind, s.sig), group, model, pop: pop ? 0.42 : 0, popFull: 0.42, kick: 0, x: at.x, z: at.z });
      this.renderer.shadowMap.needsUpdate = true;
    });
  }

  /** 卡片拖出来、货架拎起来：跟着手指走的那一件 */
  setHold(h: Hold | null) {
    this.hold = h;
    const key = h ? `${h.kind}/${h.tier}/${h.sig ? 1 : 0}` : '';
    if (key === this.ghostKey) return;
    if (this.ghost) this.scene.remove(this.ghost);
    this.ghost = null;
    this.ghostKey = key;
    if (!h) {
      this.renderer.shadowMap.needsUpdate = true;
      return;
    }
    this.ghost = this.meshes(this.modelOf(h.kind, h.tier, h.sig));
    this.ghost.traverse((o) => (o.castShadow = false));
    this.ghost.userData.flat = '#8de0b4';
    this.ghost.position.set(h.x, 0.5, h.z);
    this.ghost.scale.set(...this.fitOf(h.kind, h.sig));
    this.scene.add(this.ghost);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** 手机跑不动时一档一档省：先减路人和光柱，再把阴影贴图减半 */
  setLite(k: number) {
    if (k === this.lite) return;
    this.lite = k;
    this.halos.lite = k > 0;
    const size = k > 1 ? 1024 : 2048;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
      this.renderer.shadowMap.needsUpdate = true;
    }
  }

  /** 攒的星星越多，店面装饰越多 */
  setDecor(n: number) {
    this.decor = n;
    this.shop?.setDecor(n);
  }

  /** 0 早上 1 中午 2 傍晚 3 入夜 */
  setTime(p: number, instant = false) {
    this.phaseTo = p;
    if (instant) this.phase = p;
  }

  private applySky(p: number) {
    const i = Math.min(SKY.length - 2, Math.floor(p));
    const f = p - i;
    const a = SKY[i];
    const b = SKY[i + 1];
    const mix = (x: string, y: string, out: THREE.Color) => out.set(x).lerp(new THREE.Color(y), f);
    mix(a.sun, b.sun, this.sun.color);
    this.sun.intensity = a.k + (b.k - a.k) * f;
    mix(a.hemi, b.hemi, this.hemi.color);
    mix(a.low, b.low, this.hemi.groundColor);
    this.hemi.intensity = a.h + (b.h - a.h) * f;
    if (this.gold > 0) {
      this.sun.color.lerp(new THREE.Color('#ffc94a'), this.gold * 0.7);
      this.hemi.color.lerp(new THREE.Color('#ffd98a'), this.gold * 0.6);
    }
    if (this.dark > 0) {
      this.sun.intensity *= 1 - this.dark * 0.6;
      this.hemi.intensity *= 1 - this.dark * 0.4;
    }
    this.street?.setNight(Math.max(0, p - 1.6) / 1.4, this.sun.color, this.hemi.color);
    this.shop?.setGlow(a.glow + (b.glow - a.glow) * f);
    this.scene.environmentIntensity = a.env + (b.env - a.env) * f;
  }

  // ---------- 动作特效 ----------

  /** big：这一刻没有别的大场面，才放整套 */
  mergeFx(bay: number, tier: Tier, big = true) {
    const p = this.bayWorld(bay);
    const colors = [[], [], ['#e8b070', '#fff0cf'], ['#e6bd72', '#2fa884', '#fff3d6'], ['#ffd23f', '#fff6c8', '#ffb300'], ['#ffffff', '#9deaff', '#ffa8dc', '#ffe27a', '#b9a4ff']][tier];
    this.fx.burst(p.x, 0.8, p.z, big ? [0, 0, 22, 34, 58, 84][tier] : 16, colors, tier >= 4 ? 1.5 : 1.1, tier >= 4 ? 'star' : 'spark');
    this.ringWave(tier >= 4 ? 'rays' : 'zone', p.x, p.z, [0, 0, 2.6, 3.2, 4.6, 5.6][tier], colors[0], tier >= 4 ? 0.7 : 0.4);
    if (tier >= 4 && big) {
      this.shake = 0.7;
      this.column.fire(p.x, p.z, tier === 5 ? '#c9b4ff' : '#ffc83a', 0.95, 0.6);
    }
  }

  /** 变身：脚下升起一圈光，彩纸往四面炸。招牌和后面的顾客一直看得见 */
  evolveFx(bay: number, color: string) {
    const p = this.bayWorld(bay);
    this.column.fire(p.x, p.z, '#ffd25a', 1.2, 0.7);
    this.ringWave('rays', p.x, p.z, 6, '#ffc21a', 0.8);
    this.ringWave('zone', p.x, p.z, 4.4, '#ffffff', 0.45);
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const k = 2 + (i % 4) * 0.8;
      this.fx.emit({ icon: 'star', x: p.x + Math.cos(a) * 1.05, y: 0.35, z: p.z + Math.sin(a) * 0.6, vx: Math.cos(a) * k, vz: Math.sin(a) * k, vy: 2.2 + (i % 5) * 0.5, g: 6.5, size: 0.2 + (i % 3) * 0.08, color: ['#ffffff', '#ffe27a', color, '#ffd23f'][i % 4], max: 0.75, vr: 6 });
    }
    this.shake = 0.5;
    const n = this.nodes.get(bay);
    if (n) n.pop = n.popFull = 0.6;
  }

  /** 冰雪屋：冰圈一下子铺开 */
  freezeFx(bay: number, range: number) {
    const p = this.bayWorld(bay);
    this.ringWave('ice', p.x, p.z, range * 2, '#9fe6ff', 0.8);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      this.fx.emit({ x: p.x + Math.cos(a) * range * 0.8, y: 0.2, z: p.z + Math.sin(a) * range * 0.8, vy: 0.9, size: 0.34, color: i % 2 ? '#c9f3ff' : '#ffffff', max: 0.7, vr: 2, twinkle: true });
    }
  }

  /** 爆米花四溅 */
  popFx(x: number, y: number, r: number) {
    const p = this.cellWorld(x, y);
    this.fx.burst(p.x, 0.9, p.z, 14, ['#fff6d8', '#ffe08a', '#fffdf2'], 0.75 + r * 0.25, 'corn');
  }

  /** 一枚硬币飞去收钱的地方 */
  coinTo(from: THREE.Vector3, px: number, py: number, late = 0, size = 0.36) {
    this.aim(px, py);
    const to = this.ray.ray.at(this.dist * 0.8, new THREE.Vector3());
    this.fx.emit({ icon: 'coin', x: from.x, y: from.y, z: from.z, size, color: '#ffffff', max: 0.5 + late, vr: 4, home: to });
  }

  /** 一个圈从中间往外撑开再淡掉；给了 who 就一直跟着他走 */
  ringWave(look: RingLook, x: number, z: number, r: number, color: string, max: number, who?: Guest) {
    if (this.waves.length > 10) this.waves.shift();
    this.waves.push({ look, x, z, r, color, t: 0, max, who });
  }

  /** 货架出货时往前一顶 */
  kick(bay: number) {
    const n = this.nodes.get(bay);
    if (n) n.kick = 1;
  }

  /** 画面轻轻一震 */
  bump(k: number) {
    this.shake = Math.max(this.shake, k);
  }

  /** 大老板进门：金光从他脚下铺开，跟着他走 */
  bossFx(g: Guest) {
    const p = this.cellWorld(g.x, g.y);
    this.ringWave('rays', p.x, p.z, 5, '#ffb300', 1.3, g);
    this.ringWave('zone', p.x, p.z, 3.4, '#ff5a3c', 0.6, g);
    // 星星往两边溅，不糊他的脸
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const k = 1.8 + (i % 3) * 0.7;
      this.fx.emit({ icon: 'star', x: p.x + Math.cos(a) * 0.5, y: 0.3, z: p.z + Math.sin(a) * 0.4, vx: Math.cos(a) * k, vz: Math.sin(a) * k, vy: 1.6 + (i % 4) * 0.5, g: 5, size: 0.24 + (i % 3) * 0.08, color: ['#ffd23f', '#ffffff', '#ff8a3d'][i % 3], max: 0.9, vr: 4 });
    }
    this.shake = 0.8;
    this.life.startle();
  }

  goldFx(n = 80) {
    this.gold = 1;
    const b = this.def!.map.board;
    for (let i = 0; i < n; i++) {
      this.fx.emit({ icon: i % 3 ? 'spark' : 'star', x: (Math.random() - 0.5) * b.cols, y: 3 + Math.random() * 3, z: (Math.random() - 0.5) * b.rows, vy: -2.2 - Math.random() * 1.5, size: 0.3 + Math.random() * 0.25, color: i % 2 ? '#ffd23f' : '#fff6c8', max: 1.6, vr: 3 });
    }
  }

  shoutAt(bay: number) {
    this.clerk.bay = bay;
    this.clerk.t = 3.5;
  }

  // ---------- 拾取 / 投影 ----------

  private aim(px: number, py: number) {
    this.ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.camera);
  }

  /** 屏幕坐标落在地板上的世界坐标 */
  floorAt(px: number, py: number, h = 0): THREE.Vector3 {
    this.aim(px, py);
    this.plane.constant = -h;
    return this.ray.ray.intersectPlane(this.plane, new THREE.Vector3()) ?? new THREE.Vector3();
  }

  /** 手指点到哪个货位：先看有没有点中货架，再看地板 */
  pickBay(px: number, py: number): number | null {
    if (!this.def) return null;
    this.aim(px, py);
    let best: number | null = null;
    let bd = Infinity;
    const box = this.box;
    const hit = new THREE.Vector3();
    for (const n of this.nodes.values()) {
      box.min.set(n.x - 0.98, 0, n.z - 0.5);
      box.max.set(n.x + 0.98, n.model.height * n.fit[1] * 0.9, n.z + 0.5);
      if (!this.ray.ray.intersectBox(box, hit)) continue;
      const d = hit.distanceTo(this.ray.ray.origin);
      if (d < bd) {
        bd = d;
        best = n.bay;
      }
    }
    return best ?? this.nearBay(this.floorAt(px, py), 0.55);
  }

  /** 离这个地板位置最近的货位，太远算没有 */
  nearBay(p: { x: number; z: number }, reach = 0.95): number | null {
    let best: number | null = null;
    let bd = 1;
    this.def?.map.bays.forEach((_, i) => {
      const c = this.bayWorld(i);
      const d = Math.max(Math.abs(p.x - c.x) / (1 + reach * 0.35), Math.abs(p.z - c.z) / reach);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    return best;
  }

  /** 手指离最近一份小费多少像素；地上没有就是无穷大 */
  tipGap(px: number, py: number): number {
    let d = Infinity;
    for (const t of this.battle?.tips ?? []) {
      const p = this.project(this.cellWorld(t.x, t.y, 0.2));
      d = Math.min(d, Math.hypot(p.x - px, p.y - py));
    }
    return d;
  }

  /** 屏幕上一点落在店里哪一格 */
  cellAt(px: number, py: number): { x: number; y: number } {
    const p = this.floorAt(px, py);
    const { cols, rows } = this.def!.map.board;
    return { x: p.x + cols / 2, y: p.z + rows / 2 };
  }

  project(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.W, y: (0.5 - p.y * 0.5) * this.H };
  }

  // ---------- 每帧 ----------

  /** dt 会被慢动作压慢；real 是真实时间，震屏和镜头按它走 */
  frame(dt: number, real = dt) {
    this.t += dt;
    shine.value = this.t;
    this.shake = Math.max(0, this.shake - real * 1.6);
    this.dark += (this.hush - this.dark) * Math.min(1, real * 9);
    if (this.dark < 0.01) this.dark = 0;
    const goldOn = (this.battle?.feverT ?? 0) > 0;
    this.gold += ((goldOn ? 1 : 0) - this.gold) * Math.min(1, dt * (goldOn ? 8 : 2.5));
    if (this.gold < 0.01) this.gold = 0;
    this.phase += (this.phaseTo - this.phase) * Math.min(1, dt * 1.2);
    this.applySky(this.phase);
    if (this.fitDirty) this.fit();
    const keep = this.yaw;
    if (this.sway) this.yaw += Math.sin(this.t * 0.3) * 0.12;
    this.placeCamera();
    this.yaw = keep;
    this.fx.setScale(this.pxPerUnit * this.zoom * this.dpr);
    if (this.battle) {
      this.syncBays(true);
      this.animateNodes(dt);
      this.animateHold(dt);
      this.animatePeople(dt);
      this.animateShots();
      this.animateFloor();
    }
    this.animateHalos(dt);
    this.shop?.animate(this.t);
    this.life.update(this.t, dt, this.lite);
    this.breathe(dt);
    this.fx.update(dt);
    this.column.update(real);
    if (!this.isFlat) this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }

  private animateNodes(dt: number) {
    const b = this.battle!;
    for (const n of this.nodes.values()) {
      const s = b.bays[n.bay]!;
      const [fx, fy, fz] = n.fit;
      const big = n.tier === 5 ? 1.05 : 1;
      n.ripe = b.ripe(n.bay);
      let sx = 1;
      let sy = 1;
      if (n.pop > 0) {
        n.pop = Math.max(0, n.pop - dt);
        const e = 1 - n.pop / n.popFull;
        const w = Math.sin(e * Math.PI * 2.4) * (1 - e) * 0.42;
        sy += w;
        sx -= w * 0.45;
        if (n.pop === 0) this.renderer.shadowMap.needsUpdate = true;
      }
      if (n.kick > 0) {
        n.kick = Math.max(0, n.kick - dt * 6);
        const k = Math.sin(n.kick * Math.PI);
        sy += k * 0.05;
        sx += k * 0.015;
      }
      if (s.hot > 0) sy += Math.abs(Math.sin(this.t * 13)) * 0.06;
      // 能变身的一直在憋着劲儿往上蹦
      if (n.ripe) sy += Math.max(0, Math.sin(this.t * 6)) * 0.07;
      n.group.scale.set(fx * sx * big, fy * sy * big, fz * sx * big);
      n.group.rotation.z = s.stun > 0 ? Math.sin(this.t * 22) * 0.045 : 0;
      n.group.visible = !(this.hold && this.hold.from === n.bay);
    }
  }

  private animateHold(dt: number) {
    const h = this.hold;
    if (!h || !this.ghost) {
      this.lane.range(null);
      return;
    }
    const over = h.over !== null ? this.bayWorld(h.over) : null;
    const k = Math.min(1, dt * 22);
    const g = this.ghost.position;
    g.x += ((over ? over.x : h.x) - g.x) * k;
    g.z += ((over ? over.z : h.z) - g.z) * k;
    g.y = 0.34 + Math.sin(this.t * 6) * 0.04;
    this.lane.range(over ? { x: over.x, z: over.z, r: this.battle!.rangeOf(h.kind, h.tier) } : null);
  }

  private animateFloor() {
    const b = this.battle!;
    const h = this.hold;
    const pads: Parameters<Lane['update']>[1] = [];
    b.bays.forEach((s, i) => {
      const twin = !!h && !!s && i !== h.from && s.kind === h.kind && s.tier === h.tier && s.tier < 5;
      if (!b.rented[i]) pads.push({ bay: i, look: 'locked' });
      else if (twin) pads.push({ bay: i, look: 'hot' });
      else if (!s || h?.from === i) pads.push({ bay: i, look: h ? 'ok' : 'empty' });
    });
    let danger = 0;
    for (const g of b.guests) danger = Math.max(danger, (g.dist / b.length - 0.72) / 0.28);
    this.lane.update(this.t, pads, Math.max(0, danger));
    const shade: { x: number; z: number; w: number; d: number }[] = [];
    const needs: Parameters<FloorMarks['setNeeds']>[0] = [];
    // 没拿东西的时候，把能合成的两件框出来
    for (const n of this.nodes.values()) {
      if (h?.from === n.bay) continue;
      if (n.tier < 4) shade.push({ x: n.x, z: n.z, w: n.kind === 'drink' || n.kind === 'promo' || n.kind === 'fresh' ? 1.15 : 1.9, d: 0.9 });
      const s = b.bays[n.bay]!;
      const twin = h ? s.kind === h.kind && s.tier === h.tier && s.tier < 5 : b.phase === 'gift' ? s.tier < 5 : b.twins(n.bay).length > 0;
      if (s.stun > 0) needs.push({ x: n.x, z: n.z, w: 1.9, d: 0.9, need: 'empty' });
      else if (twin) needs.push({ x: n.x, z: n.z, w: 1.9, d: 0.9, need: 'order' });
    }
    this.tips.update(b.tips, this.def!.map.board.cols, this.def!.map.board.rows, this.t);
    this.animateRings(b);
    this.marks.setShade(shade);
    this.marks.setNeeds(needs, this.t);
  }

  private animateRings(b: Battle) {
    const g = this.rings;
    const { cols, rows } = this.def!.map.board;
    g.begin();
    // 璀璨的多了，每件的光轮就淡一点，别把地上的人盖住
    let fives = 0;
    for (const n of this.nodes.values()) if (n.tier === 5) fives++;
    const aura = 0.62 / Math.sqrt(Math.max(1, fives));
    for (const n of this.nodes.values()) {
      if (!n.group.visible) continue;
      if (n.tier === 5) g.add('rays', n.x, n.z, 3.5, 3.5, PRISM[Math.floor(this.t * 1.5 + n.bay) % PRISM.length], aura, this.t * 0.45 + n.bay);
      if (n.ripe) {
        const beat = 0.5 + 0.5 * Math.sin(this.t * 6);
        g.add('rays', n.x, n.z, 3.3 + beat * 0.5, 3.3 + beat * 0.5, '#ffb300', 0.75, -this.t * 0.8);
        g.add('frame', n.x, n.z, 2.3 + beat * 0.28, 1.35 + beat * 0.28, '#ff9d00', 0.95);
      }
    }
    for (const z of b.zones) {
      const k = Math.min(1, z.t / 0.5);
      const d = z.r * 2.25 * (1 + 0.04 * Math.sin(this.t * 14 + z.id));
      g.add('zone', z.x - cols / 2, z.y - rows / 2, d, d, '#ff3b2e', 0.8 * k, this.t * 1.6);
    }
    // 大老板脚下一直有一圈光，隔着人堆也找得到
    for (const q of b.guests) if (q.kind === 'boss' && q.dist > 1.7) g.add('rays', q.x - cols / 2, q.y - rows / 2, 2.1, 2.1, '#ffb300', 0.7, this.t * 0.6);
    for (const q of b.guests) if (q.stop > 0) g.add('ice', q.x - cols / 2, q.y - rows / 2, 0.95, 0.95, '#6fd3ff', 0.9);
    if (this.broom) g.add('zone', this.broom.x - cols / 2, this.broom.y - rows / 2, this.broom.r * 2, this.broom.r * 2, '#ffc62e', 0.55, this.t * 3);
    for (const w of this.waves) {
      const k = w.t / w.max;
      const d = w.r * (0.25 + 0.75 * (1 - (1 - k) ** 3));
      if (w.who) {
        w.x = w.who.x - cols / 2;
        w.z = w.who.y - rows / 2;
      }
      g.add(w.look, w.x, w.z, d, d, w.color, (1 - k) * 1.1, w.look === 'rays' ? k * 1.2 : 0);
    }
    g.end();
    if (!this.isFlat) return;
    this.scene.userData.tips = b.tips.map((t) => ({ x: t.x - cols / 2, z: t.y - rows / 2, big: t.coins >= 5 }));
    this.scene.userData.zones = b.zones.map((z) => ({ x: z.x - cols / 2, z: z.y - rows / 2, r: z.r }));
    this.scene.userData.ripe = [...this.nodes.values()].filter((n) => n.ripe).map((n) => ({ x: n.x, z: n.z }));
  }

  /** 货架自己的小动静：冷柜冒冷气，招牌货架各有各的 */
  private breathe(dt: number) {
    this.breathT -= dt;
    this.waves = this.waves.filter((w) => (w.t += dt) < w.max);
    if (this.breathT > 0) return;
    this.breathT = this.lite ? 0.5 : 0.22;
    // 地上的硬币时不时闪一下
    const tips = this.battle?.tips ?? [];
    if (tips.length) {
      const t = tips[Math.floor(Math.random() * tips.length)];
      const p = this.cellWorld(t.x, t.y, 0.42);
      this.fx.emit({ x: p.x + 0.08, y: p.y, z: p.z, size: 0.42, color: '#ffffff', max: 0.45, vr: 3, twinkle: true });
    }
    if (!this.nodes.size) return;
    const all = [...this.nodes.values()];
    const n = all[Math.floor(Math.random() * all.length)];
    if (!n.group.visible) return;
    const r = () => Math.random() - 0.5;
    const top = n.model.height * n.fit[1];
    if (n.kind === 'chill' || n.kind === 'ice') this.fx.emit({ icon: 'dot', x: n.x + r() * 1.6, y: 0.25, z: n.z + 0.55, vx: r() * 0.3, vy: 0.12, vz: 0.3, size: 0.5, color: '#e9fbff', max: 1.5, twinkle: true, alpha: 0.4 });
    if (!n.sig) return;
    if (n.kind === 'snack') for (let i = 0; i < 3; i++) this.fx.emit({ icon: 'corn', x: n.x + r() * 0.3, y: top - 0.2, z: n.z - 0.1, vx: r() * 1.4, vz: r() * 1.4, vy: 2 + Math.random(), g: 6, size: 0.24, color: i % 2 ? '#fff6d8' : '#ffe08a', max: 0.8, vr: 6 });
    else if (n.kind === 'drink') for (let i = 0; i < 3; i++) this.fx.emit({ icon: 'dot', x: n.x + r() * 0.2, y: top - 0.25, z: n.z, vx: r() * 1.3, vz: r() * 1.3, vy: 1.9, g: 6, size: 0.14, color: i % 2 ? '#8fe6ff' : '#ffffff', max: 0.75 });
    else if (n.kind === 'promo') this.fx.emit({ icon: 'dot', x: n.x + 0.3, y: 1.1, z: n.z + 0.4, vx: r() * 2, vz: 1.4, vy: 1.6, g: 3.5, size: 0.16, color: ['#ff4d3d', '#ffd23f', '#3cc9a0', '#4fb0ff'][Math.floor(Math.random() * 4)], max: 1 });
    else if (n.kind === 'bulk') this.fx.emit({ icon: 'dot', x: n.x - 0.95, y: 0.2, z: n.z + 0.2, vx: -0.4, vy: 0.4, size: 0.3, color: '#d9d2c6', max: 0.9, twinkle: true, alpha: 0.5 });
    else this.fx.emit({ icon: n.kind === 'ice' ? 'heart' : 'star', x: n.x + r() * 1.5, y: top * 0.7 + r() * 0.5, z: n.z + 0.4, vy: 0.5, size: n.kind === 'ice' ? 0.3 : 0.22, color: n.kind === 'daily' ? '#ffd23f' : n.kind === 'fresh' ? '#aef07a' : '#ffffff', max: 0.9, vr: n.kind === 'ice' ? 0 : 2, twinkle: true });
  }

  private animateShots() {
    const b = this.battle!;
    const count: Record<string, number> = {};
    const { m, q, e, a, z, v } = this.tmp;
    const { cols, rows } = this.def!.map.board;
    for (const s of b.shots) {
      const mesh = this.throwers[s.kind];
      const i = count[s.kind] ?? 0;
      if (i >= 48) continue;
      count[s.kind] = i + 1;
      const k = Math.min(1, (s.t + this.lead) / s.time);
      const p = a.set(s.from.x - cols / 2, 0.95, s.from.y - rows / 2).lerp(z.set(s.to.x - cols / 2, 0.6, s.to.y - rows / 2), k);
      p.y += Math.sin(k * Math.PI) * (s.kind === 'bulk' || s.kind === 'promo' ? 1.1 : 0.45);
      const size = (0.95 + s.tier * 0.1) * (s.crit ? 1.7 : 1);
      m.compose(p, q.setFromEuler(e.set(k * 6, k * 7 + s.id, 0)), v.set(size, size, size));
      mesh.setMatrixAt(i, m);
    }
    for (const [k, mesh] of Object.entries(this.throwers)) {
      mesh.count = count[k] ?? 0;
      mesh.visible = mesh.count > 0;
      if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  private pose(g: Guest): Pose {
    const { board, path } = this.def!.map;
    const { cols, rows } = board;
    const step = g.stop > 0 ? 0 : GUESTS[g.kind].speed * (1 - g.slow) * this.lead;
    const cart = g.kind === 'cart';
    // 拐弯走小圆弧，不是原地一扭。推车的量出车头和人两个点，转角时车头才不会捅进墙里
    const d = g.dist + step;
    const p = along(path, Math.max(0, d + (cart ? 0 : 0.24)), this.ahead);
    const q = along(path, Math.max(0, d - (cart ? 0.76 : 0.24)), this.behind);
    const face = Math.hypot(p.x - q.x, p.y - q.y) > 0.05 ? Math.atan2(p.x - q.x, p.y - q.y) : p.face;
    const at = cart ? { x: q.x - cols / 2, z: q.y - rows / 2 } : { x: (p.x + q.x) / 2 - cols / 2, z: (p.y + q.y) / 2 - rows / 2 };
    const h = Math.imul(g.id, 2654435761) >>> 0;
    // 一条通道里左右错开一点，不排成一条线
    const gate = Math.max(0, Math.min(1, (g.dist - 2) / 0.8));
    const side = g.kind === 'boss' || cart ? 0 : (((h >>> 3) % 100) / 100 - 0.5) * 0.42 * gate;
    const look = { skin: h % 4, shirt: (h >>> 4) % 8, pants: (h >>> 7) % 4, hair: (h >>> 9) % 5, style: (h >>> 12) % 3 };
    const pose: Pose = {
      x: at.x + Math.cos(face) * side, z: at.z - Math.sin(face) * side, face, walk: g.dist * 0.62, moving: g.stop <= 0, ice: g.stop > 0 ? 1 : g.slowT > 0 ? 0.35 : 0, look,
      vip: g.kind === 'boss', basket: g.kind === 'normal' || g.kind === 'picky', staff: false, reach: 0, hop: g.bump * 0.07,
    };
    if (g.kind === 'fast') pose.wear = { shirt: '#ff4d3d', hat: false };
    else if (g.kind === 'kid') pose.wear = { kid: true, hat: (h >>> 5) % 2 === 0, shirt: '#ffc62e', tail: (h >>> 5) % 2 === 1 };
    else if (g.kind === 'cart') {
      pose.wear = { big: 1.08 };
      pose.cart = 0.25 + 0.75 * (1 - Math.max(0, g.want) / g.full);
    } else if (g.kind === 'picky') pose.wear = { glasses: true, shirt: '#7a4fc0', skirt: true };
    else if (g.kind === 'naughty') pose.wear = { hat: true, shirt: '#2f9e5b' };
    else if (g.kind === 'star') pose.wear = { tail: true, skirt: true, shirt: '#ff5fa2', glasses: true, big: 1.1 };
    else if (g.kind === 'boss') pose.wear = { big: 1.62 };
    if (g.dist > 1.75) {
      const late = g.dist / this.battle!.length > LATE;
      const shirt = pose.wear?.shirt ?? (g.kind === 'boss' ? '#ffc21a' : SHIRT[look.shirt]);
      pose.ghost = late ? (Math.sin(this.t * 9) > 0 ? '#ff4326' : '#ff7a3c') : shirt;
    }
    return pose;
  }

  private animatePeople(dt: number) {
    const b = this.battle!;
    const { rows } = this.def!.map.board;
    const poses: Pose[] = [];
    this.fx.icons.begin();
    this.bars.begin(this.camera);
    for (let i = 0; i < (this.lite > 0 ? 1 : STROLL); i++) {
      const dir = i % 2 ? 1 : -1;
      const u = ((this.t * (0.75 + (i % 3) * 0.12) + i * 7.3) % 24) - 12;
      poses.push({ x: u * dir, z: rows / 2 + 1.75 + (i % 3) * 0.2, face: (dir * Math.PI) / 2, walk: this.t * 0.8 + i, moving: true, look: { skin: i % 4, shirt: (i * 3 + 1) % 8, pants: i % 4, hair: (i * 2) % 5, style: i % 3 }, vip: false, basket: false, staff: false, reach: 0, hop: 0 });
    }
    // 店员平时在门边站着，一吆喝就闪到那件货架跟前
    const c = this.clerk;
    c.t = Math.max(0, c.t - dt);
    const f = frontOf(this.def!.map.board);
    const home = { x: f.door - f.side * 1.3, z: rows / 2 + 0.85 };
    const spot = c.t > 0 && c.bay >= 0 ? this.bayWorld(c.bay) : null;
    const goal = spot ? { x: spot.x + 0.95, z: spot.z + 0.55 } : home;
    const far = Math.hypot(goal.x - c.x, goal.z - c.z);
    const k = Math.min(1, dt * 9);
    const face = far > 0.2 ? Math.atan2(goal.x - c.x, goal.z - c.z) : 0;
    c.x += (goal.x - c.x) * k;
    c.z += (goal.z - c.z) * k;
    poses.push({ x: c.x, z: c.z, face, walk: this.t * (far > 0.2 ? 1.5 : 1), moving: far > 0.2, look: { skin: 1, shirt: 0, pants: 0, hair: 0, style: 0 }, vip: false, basket: false, staff: true, reach: spot ? 0.9 + Math.sin(this.t * 14) * 0.3 : 0, hop: spot ? Math.abs(Math.sin(this.t * 10)) * 0.12 : 0 });
    if (spot) this.fx.icons.add('save', c.x, 1.55, c.z, 0.6, '#ffffff');

    // 走在前面的先画
    const list = [...b.guests].sort((p, q) => q.dist - p.dist);
    const right = this.tmp.a.set(1, 0, 0).applyQuaternion(this.camera.quaternion).clone();
    const over = this.tmp.z.set(0, 1, 0).applyQuaternion(this.camera.quaternion).clone();
    const marks: { p: Pose; g: Guest; top: number; done: number; late: boolean; rank: number }[] = [];
    for (const g of list) {
      const p = this.pose(g);
      poses.push(p);
      const done = 1 - Math.max(0, g.want) / g.full;
      const way = g.dist / b.length;
      const late = way > LATE;
      if (g.dist < 1.2) continue;
      if (g.kind === 'boss') {
        // 大老板：头顶一条长的，左边挂着钱
        const y = 2.42;
        const lim = this.def!.map.board.cols / 2 - 0.55;
        const bx = Math.max(-lim, Math.min(lim, p.x));
        this.bars.bar(bx, y, p.z, 1.75, 0.36, done, late ? '#ff5a2e' : '#ffb300');
        this.fx.icons.add('coin', bx - right.x * 0.98, y - right.y * 0.98, p.z - right.z * 0.98, 0.56, '#ffffff');
        continue;
      }
      // 没开始买的不挂东西；挂着篮子的就是正在买，越满越快成
      if (done < 0.01 && !late) continue;
      const top = (g.kind === 'kid' ? 1.0 : 1.2) + (p.wear?.big ? (p.wear.big - 1) * 0.9 : 0);
      marks.push({ p, g, top, done, late, rank: late ? 2 + way : done });
    }
    // 要紧的先挂，挤在一起挂不下的就不挂了：快走掉的 > 快买够的 > 刚开始买的
    marks.sort((x, y) => y.rank - x.rank);
    const room = 20;
    for (const k of marks.slice(0, room)) {
      const big = k.late ? 0.54 + Math.max(0, Math.sin(this.t * 9)) * 0.05 : k.g.kind === 'kid' ? 0.36 : 0.44;
      const at = this.bars.basket(k.p.x + over.x * big * 0.5, k.top + over.y * big * 0.5, k.p.z + over.z * big * 0.5, big, k.done, k.late ? '#ff6a2e' : '#22b36b');
      if (!at) continue;
      if (k.late && k.done < 0.8) this.fx.icons.add('wait', at.x + right.x * 0.27 + over.x * 0.2, at.y + right.y * 0.27 + over.y * 0.2, at.z + right.z * 0.27 + over.z * 0.2, 0.34, '#ffffff');
      else if (k.g.kind === 'star') this.fx.icons.add('heart', at.x + right.x * 0.27 + over.x * 0.2, at.y + right.y * 0.27 + over.y * 0.2, at.z + right.z * 0.27 + over.z * 0.2, 0.34, '#ffffff');
    }
    for (const n of this.nodes.values()) {
      const s = b.bays[n.bay]!;
      if (s.stun > 0) this.fx.icons.add('sad', n.x, 1.9, n.z, 0.7, '#ffffff');
    }
    this.fx.icons.end();
    this.bars.end();
    this.scene.userData.poses = poses;
    this.people.update(poses.slice(0, MAX_PEOPLE));
  }

  private animateHalos(dt: number) {
    const list = [];
    this.twinkleT -= dt;
    const spark = this.twinkleT <= 0;
    if (spark) this.twinkleT = 0.09;
    const golds: Node[] = [];
    this.gems.begin();
    for (const n of this.nodes.values()) {
      if (n.tier < 3 || !n.group.visible) continue;
      list.push({ x: n.x, z: n.z, w: n.tier === 5 ? 2.2 : 1.9, d: n.tier === 5 ? 1.3 : 0.95, h: n.model.height * n.fit[1], level: Math.min(4, n.tier), five: n.tier === 5 });
      if (n.tier >= 4) golds.push(n);
      const j = n.model.gem;
      if (j) this.gems.add(n.x + j.x * n.group.scale.x, j.y * n.group.scale.y, n.z + j.z * n.group.scale.z, j.s * 0.95, this.t);
    }
    this.gems.end();
    this.halos.set(list, this.yaw, this.t, Math.max(0, this.phase - 1) / 2, this.gold);
    if (spark && golds.length > 0) {
      const count = Math.min(3, Math.ceil(golds.length / 3));
      for (let i = 0; i < count; i++) {
        const n = golds[Math.floor(Math.random() * golds.length)];
        for (let k = 0; k < (n.tier === 5 ? 3 : 1); k++) this.fx.twinkle(n.x, 0.2, n.z, 2.2, n.model.height * n.fit[1], 1.2, n.tier === 5);
      }
    }
  }

  // ---------- 缩略图 ----------

  /** 借主画布一角画一张卡片图，紧接着的下一帧会把它盖掉 */
  thumb(typeId: FixtureTypeId, level: Tier, variant = 0, sig: KindId | null = null): string {
    const key = `${sig ?? typeId}/${level}/${variant}`;
    const hit = this.thumbs.get(key);
    if (hit) return hit;
    const model = sig ? sigModel(this.atlas, sig, level) : fixtureModel(this.atlas, typeId, level, variant);
    const scene = new THREE.Scene();
    scene.environment = this.scene.environment;
    scene.environmentIntensity = 0.25;
    const sun = new THREE.DirectionalLight('#fff4de', 2.6);
    sun.position.set(-4, 7, 6);
    scene.add(sun, new THREE.HemisphereLight('#ffffff', '#e0c49a', 1.15));
    const group = this.meshes(model);
    const f = sig ? { w: 2, h: 1 } : SIZE[typeId];
    if (model.gem) {
      const j = new THREE.Mesh(this.gemGeo, this.mats.gem);
      j.position.set(model.gem.x, model.gem.y, model.gem.z);
      j.scale.setScalar(model.gem.s);
      group.add(j);
    }
    scene.add(group);
    if (level >= 4) {
      const halos = new Halos(this.make);
      halos.set([{ x: 0, z: 0, w: f.w, d: f.h, h: model.height, level: Math.min(4, level), five: level === 5 }], -0.55, 0.6, 0.4, 0);
      scene.add(halos.group);
    }
    const cam = new THREE.PerspectiveCamera(20, 1.1, 0.1, 60);
    const tall = Math.max(model.height, model.gem ? model.gem.y + model.gem.s * 0.5 : 0);
    const r = Math.max(tall * 0.62, Math.hypot(f.w, f.h) * 0.52) * (level >= 4 && f.w < 3 ? 0.94 : 1.02);
    const d = r / Math.tan((10 * Math.PI) / 180) / 0.98;
    const a = typeId === 'checkout' ? 0.5 : -0.55;
    cam.position.set(Math.sin(a) * d * 0.92, tall * 0.46 + d * 0.38, Math.cos(a) * d * 0.92);
    cam.lookAt(0, tall * 0.46, 0);
    const w = 264;
    const h = 240;
    const px = this.renderer.getPixelRatio();
    const R = this.renderer;
    const prevMask = R.shadowMap.enabled;
    R.shadowMap.enabled = false;
    scene.background = null;
    R.setClearColor(level === 5 ? '#ece3ff' : '#fffaf0', 1);
    const vw = Math.min(w / px, this.W);
    const vh = Math.min(h / px, this.H);
    R.setViewport(0, 0, vw, vh);
    R.setScissor(0, 0, vw, vh);
    R.setScissorTest(true);
    R.render(scene, cam);
    const cv = this.make(w, h);
    const src = R.domElement;
    let url = '';
    try {
      cv.getContext('2d')!.drawImage(src, 0, src.height - vh * px, vw * px, vh * px, 0, 0, w, h);
      url = cv.toDataURL('image/webp', 0.9);
    } catch {
      url = '';
    }
    R.setScissorTest(false);
    R.setViewport(0, 0, this.W, this.H);
    R.shadowMap.enabled = prevMask;
    R.shadowMap.needsUpdate = true;
    this.thumbs.set(key, url);
    return url;
  }

  /** 卡片和图鉴上的小图 */
  thumbOf(kind: KindId, tier: Tier, sig = false): string {
    const k = KINDS[kind];
    return this.thumb(k.model, tier, k.variant, sig ? kind : null);
  }

  dispose() {
    this.renderer.dispose();
  }
}
