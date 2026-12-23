import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { footprint } from '../game/catalog';
import type { GameState } from '../game/engine';
import { idx } from '../game/grid';
import type { Rush } from '../game/rush';
import { themeOf } from '../game/stages';
import type { FixtureTypeId, Level, Placement, Rot } from '../game/types';
import { makeAtlas, type Atlas, type MakeCanvas } from './atlas';
import { Fx, Halos } from './fx';
import { fixtureModel, type FixtureModel } from './fixtures';
import { Geo, shareGeometry } from './geo';
import { FloorMarks } from './marks';
import { makeEnvironment, makeMaterials, type Materials } from './materials';
import { MAX_PEOPLE, PeopleMesh, type Pose } from './people';
import { Shop, Street, blobTexture, floorTexture } from './world';

export interface GhostSpec {
  typeId: FixtureTypeId;
  level: Level;
  variant: number;
  x: number;
  y: number;
  rot: Rot;
  ok: boolean;
  /** 正在挪动的那件先藏起来 */
  movingId?: string;
}

export interface Insets {
  top: number;
  bottom: number;
}

interface Node {
  p: Placement;
  group: THREE.Group;
  model: FixtureModel;
  goods: THREE.Mesh | null;
  /** 架体、金属、发光三块，营业时并到一起画 */
  parts: (THREE.Mesh | null)[];
  fill: number;
  shown: number;
  /** 弹跳动画剩余时间 */
  pop: number;
  popFull: number;
  /** 升级动画：到一半时换模型 */
  next: Placement | null;
  wobble: number;
  dead: boolean;
}

/** 店外同时有几个路人 */
const STROLL = 5;

const ROT = (r: Rot) => -(Math.PI / 2) * r;

/** 一天里的光：早上 → 中午 → 傍晚 → 入夜 */
const SKY = [
  { sun: '#fff1dc', k: 2.9, hemi: '#f3f6ff', low: '#cfc6b6', h: 1.35, env: 0.3, glow: 0 },
  { sun: '#fffaf0', k: 3.1, hemi: '#f6f9ff', low: '#d2cabb', h: 1.4, env: 0.32, glow: 0 },
  { sun: '#ffc68c', k: 2.8, hemi: '#f4e6ee', low: '#c0a48e', h: 1.25, env: 0.28, glow: 0.04 },
  { sun: '#8398f2', k: 0.9, hemi: '#a09fe2', low: '#a5847c', h: 1.34, env: 0.22, glow: 0.42 },
];

export class ShopView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(24, 1, 1, 120);
  readonly fx: Fx;
  yaw = 0.2;
  zoom = 1;
  pan = new THREE.Vector2();
  /** 首页展示时镜头轻轻摇 */
  sway = false;
  /** 自动镜头开着时，营业中左右轻轻晃一点，立体感更强 */
  drift = false;
  drawCalls = 0;
  triangles = 0;

  private yawTo = 0.2;
  private pitch = 0.88;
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
  private street: Street;
  private shop: Shop | null = null;
  private people: PeopleMesh;
  private halos: Halos;
  private marks: FloorMarks;
  /** 营业时货架不会动，全店架体并成三次绘制 */
  private baked: THREE.Mesh[] = [];
  /** 0 全开，1 省一点，2 最省 */
  private lite = 0;
  private decor = 0;
  private nodes = new Map<string, Node>();
  private game: GameState | null = null;
  private rush: Rush | null = null;
  private ghost: THREE.Group | null = null;
  private ghostKey = '';
  private ghostSpec: GhostSpec | null = null;
  private pad: THREE.Mesh;
  private ring: THREE.Mesh;
  private heat: THREE.InstancedMesh;
  private steps: THREE.InstancedMesh;
  private selected: string | null = null;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private phase = 0;
  private phaseTo = 0;
  private t = 0;
  private walkT = new Map<number, number>();
  private boxes: { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; id: string }[] = [];
  private boxGeo: THREE.BufferGeometry;
  private shake = 0;
  private driftK = 0;
  private gold = 0;
  private twinkleT = 0;
  private thumbs = new Map<string, string>();
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private showHeat = true;

  constructor(
    canvas: HTMLCanvasElement,
    private make: MakeCanvas,
    /** 测试用的平面画法，平时不传 */
    flat?: THREE.WebGLRenderer,
  ) {
    this.renderer = flat ?? new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.shadowMap.autoUpdate = false;
    r.localClippingEnabled = true;
    this.atlas = makeAtlas(make);
    this.mats = makeMaterials(this.atlas);
    this.floorTex = floorTexture(make);
    if (!flat) this.scene.environment = this.mats.metal.envMap = makeEnvironment(r);

    this.sun = new THREE.DirectionalLight('#fff', 2.5);
    this.sun.position.set(-7, 12, 5.5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.025;
    this.sun.shadow.radius = 3;
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -13;
    c.right = c.top = 13;
    c.near = 1;
    c.far = 40;
    this.hemi = new THREE.HemisphereLight('#fff', '#d8b78c', 1);
    this.street = new Street(this.mats, make);
    this.scene.add(this.sun, this.hemi, this.street.group);

    this.people = new PeopleMesh(this.mats.body, blobTexture(make));
    this.fx = new Fx(make);
    this.halos = new Halos(make);
    this.marks = new FloorMarks(make);
    this.scene.add(this.people.group, this.fx.group, this.halos.group, this.marks.group);

    this.pad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#35d07f', transparent: true, opacity: 0.75, depthWrite: false }));
    this.pad.renderOrder = 4;
    this.pad.visible = false;
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
    this.ring.renderOrder = 3;
    this.ring.visible = false;
    this.heat = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.5, depthWrite: false }), 24 * 16);
    this.heat.renderOrder = 1;
    this.heat.frustumCulled = false;
    this.steps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.075, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff8a3d', transparent: true, opacity: 0.85, depthWrite: false }), 24 * 16 * 2);
    this.steps.renderOrder = 2;
    this.steps.frustumCulled = false;
    this.scene.add(this.pad, this.ring, this.heat, this.steps);

    const b = new Geo();
    b.box(0.46, 0.34, 0.36, 0, -0.17, 0, '#d39a5c', 0.02, undefined, '');
    b.box(0.09, 0.346, 0.366, 0, -0.173, 0, '#f0dcb0', 0, undefined, '');
    this.boxGeo = b.build();
    this.applySky(0);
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

  /** 转 90 度，顺便回到能看见全店的大小 */
  turn() {
    this.resetView();
    this.yawTo += Math.PI / 2;
  }

  get width() {
    return this.W;
  }

  /** 以 1 单位 = 多少 CSS 像素，算出来给精灵和拾取用 */
  get pxPerUnit() {
    return this.H / (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.dist);
  }

  private fit() {
    const board = this.game?.board;
    const X = (board?.cols ?? 8) / 2 + 0.35;
    const Z = (board?.rows ?? 8) / 2 + 0.35;
    const cam = this.camera;
    cam.aspect = this.W / this.H;
    const freeW = this.W - 6;
    const freeH = Math.max(120, this.H - this.insets.top - this.insets.bottom);
    const pts: THREE.Vector3[] = [];
    for (const x of [-X, X]) for (const z of [-Z, Z]) pts.push(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 1, z));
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
      const s = this.shake > 0 ? this.shake * 6 : 0;
      cam.setViewOffset(this.W, this.H, this.offset.x * this.zoom - this.pan.x + Math.sin(this.t * 71) * s, this.offset.y * this.zoom - this.pan.y + Math.cos(this.t * 83) * s, this.W, this.H);
    } else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /** 从 from 的状态缩放到 zoom，手指下的那一点（起点 a，现在在 b）保持不动 */
  zoomTo(zoom: number, from: { zoom: number; px: number; py: number }, a: { x: number; y: number }, b = a) {
    const z = Math.max(0.9, Math.min(3, zoom));
    const k = z / from.zoom;
    this.zoom = z;
    this.pan.set(b.x - this.W / 2 - (a.x - this.W / 2 - from.px) * k, b.y - this.H / 2 - (a.y - this.H / 2 - from.py) * k);
    this.clampPan();
  }

  clampPan() {
    const out = Math.max(0, this.zoom - 1);
    const lx = 40 + out * this.W * 0.55;
    const ly = 40 + out * this.H * 0.4;
    this.pan.set(Math.max(-lx, Math.min(lx, this.pan.x)), Math.max(-ly, Math.min(ly, this.pan.y)));
  }

  /** 没被面板挡住的那块画面的中心 */
  private free() {
    return { x: this.W / 2, y: (this.insets.top + this.H - this.insets.bottom) / 2 };
  }

  /** 把店里的一点放到画面中间 */
  lookAt(l: { x: number; z: number; zoom: number }) {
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

  /** 现在画面中间对着店里哪儿 */
  lookNow(): { x: number; z: number; zoom: number } {
    const f = this.free();
    this.aim(f.x, f.y);
    const hit = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.6), new THREE.Vector3());
    return { x: hit?.x ?? 0, z: hit?.z ?? 0, zoom: this.zoom };
  }

  /** 气泡别跑出这个框 */
  get safe() {
    return { x0: 40, x1: this.W - 76, y0: this.insets.top + 48, y1: this.H - this.insets.bottom - 4 };
  }

  resetView() {
    this.zoom = 1;
    this.pan.set(0, 0);
  }

  // ---------- 局面同步 ----------

  private center(p: Pick<Placement, 'typeId' | 'x' | 'y' | 'rot'>) {
    const b = this.game!.board;
    const f = footprint(p.typeId, p.rot);
    return { x: p.x + f.w / 2 - b.cols / 2, z: p.y + f.h / 2 - b.rows / 2 };
  }

  private meshes(model: FixtureModel, shareGoods: boolean) {
    const group = new THREE.Group();
    const add = (geo: THREE.BufferGeometry | null, mat: THREE.Material, shadow: boolean) => {
      if (!geo) return null;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow;
      m.receiveShadow = shadow;
      group.add(m);
      return m;
    };
    const parts = [add(model.body, this.mats.body, true), add(model.metal, this.mats.metal, true), add(model.glow, this.mats.glow, false)];
    const goods = add(model.goods && shareGoods ? shareGeometry(model.goods) : model.goods, this.mats.body, false);
    if (goods) goods.receiveShadow = true;
    return { group, goods, parts };
  }

  private build(p: Placement, pop: number): Node {
    const model = fixtureModel(this.atlas, p.typeId, p.level, p.variant);
    const { group, goods, parts } = this.meshes(model, true);
    const c = this.center(p);
    group.position.set(c.x, 0, c.z);
    group.rotation.y = ROT(p.rot);
    group.userData.flat = ['', '#dfe5e2', '#d29a5b', '#2f7a68', '#ffc62e'][p.level];
    this.scene.add(group);
    this.renderer.shadowMap.needsUpdate = true;
    return { p, group, model, goods, parts, fill: 1, shown: 1, pop, popFull: Math.max(pop, 0.001), next: null, wobble: 0, dead: false };
  }

  setGame(g: GameState) {
    const prev = this.game;
    if (prev && prev.placements !== g.placements) this.unbake();
    this.game = g;
    const boardChanged = !prev || prev.board !== g.board;
    if (boardChanged) {
      if (this.shop) {
        this.scene.remove(this.shop.group);
        this.shop.dispose();
      }
      this.shop = new Shop(g.board, this.mats, this.make, this.floorTex, themeOf(g));
      this.shop.group.userData.flat = 'floor';
      this.scene.add(this.shop.group);
      this.street.place(g.board.cols, g.board.rows);
      this.halos.clip(g.board.cols, g.board.rows);
      this.fitDirty = true;
    }
    const seen = new Set<string>();
    for (const p of g.placements) {
      seen.add(p.id);
      const n = this.nodes.get(p.id);
      if (!n) {
        this.nodes.set(p.id, this.build(p, prev ? 0.42 : 0));
        if (prev && !boardChanged) {
          const c = this.center(p);
          this.fx.burst(c.x, 0.1, c.z, 10, ['#fff6e0', '#e8d3a8'], 0.7, 'dot');
        }
        continue;
      }
      if (n.p === p && !boardChanged) continue;
      if (p.level !== n.p.level || p.variant !== n.p.variant || p.typeId !== n.p.typeId) {
        n.next = p;
        n.pop = n.popFull = 0.75;
        n.p = p;
        continue;
      }
      n.p = p;
      const c = this.center(p);
      n.group.position.set(c.x, 0, c.z);
      n.group.rotation.y = ROT(p.rot);
      n.pop = n.popFull = boardChanged ? 0 : 0.3;
      n.popFull = Math.max(n.popFull, 0.001);
    }
    for (const [id, n] of this.nodes) if (!seen.has(id)) {
      this.scene.remove(n.group);
      this.nodes.delete(id);
    }
    this.renderer.shadowMap.needsUpdate = true;
    this.shop?.setDecor(this.decor);
    this.refreshShade();
    this.refreshFloor();
  }

  /** 换一局：清空，不放动画 */
  clear() {
    this.unbake();
    for (const n of this.nodes.values()) this.scene.remove(n.group);
    this.nodes.clear();
    this.game = null;
    this.setGhost(null);
    this.selected = null;
  }

  setRush(r: Rush | null) {
    this.rush = r;
    this.walkT.clear();
    this.unbake();
    if (r) this.bake();
    else for (const n of this.nodes.values()) n.fill = 1;
    this.refreshFloor();
  }

  private bake() {
    const mats = [this.mats.body, this.mats.metal, this.mats.glow];
    const nodes = [...this.nodes.values()];
    // 刚摆下就开门：先把弹跳收住，位置才对
    for (const n of nodes) {
      if (n.next) return;
      n.pop = n.wobble = 0;
      n.group.scale.set(1, 1, 1);
      n.group.updateMatrixWorld();
    }
    mats.forEach((mat, i) => {
      const list = nodes.flatMap((n) => (n.parts[i] ? [n.parts[i].geometry.clone().applyMatrix4(n.group.matrixWorld)] : []));
      const geo = list.length > 1 ? mergeGeometries(list) : null;
      for (const g of list) g.dispose();
      if (!geo) return;
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = m.receiveShadow = i < 2;
      this.scene.add(m);
      this.baked.push(m);
      for (const n of nodes) if (n.parts[i]) n.parts[i].visible = false;
    });
    this.renderer.shadowMap.needsUpdate = true;
  }

  private unbake() {
    if (this.baked.length === 0) return;
    for (const m of this.baked) {
      this.scene.remove(m);
      m.geometry.dispose();
    }
    this.baked = [];
    for (const n of this.nodes.values()) for (const p of n.parts) if (p) p.visible = true;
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

  /** 图鉴奖励：店面装饰有几样 */
  setDecor(n: number) {
    this.decor = n;
    this.shop?.setDecor(n);
  }

  private refreshShade() {
    const list = [];
    for (const n of this.nodes.values()) {
      // 黄金货架自己发光，脚下不压暗
      if (n.p.level === 4) continue;
      const f = footprint(n.p.typeId, n.p.rot);
      const c = this.center(n.p);
      list.push({ x: c.x, z: c.z, w: f.w, d: f.h });
    }
    this.marks.setShade(list);
  }

  /** 拍一张全店照，按当前视角重新取景；ratio 是相框的高宽比，整间店都留在框里 */
  snapshot(ratio: number): HTMLCanvasElement | null {
    if (!this.game) return null;
    const keep = { insets: this.insets, zoom: this.zoom, x: this.pan.x, y: this.pan.y, night: this.phase, heat: this.heat.visible, steps: this.steps.visible, pad: this.pad.visible, ring: this.ring.visible };
    const pad = Math.max(0, (this.H - this.W * ratio) / 2) + this.H * 0.025;
    this.insets = { top: pad, bottom: pad };
    this.resetView();
    this.heat.visible = this.steps.visible = this.pad.visible = this.ring.visible = false;
    this.applySky(Math.min(this.phase, 2.2));
    this.fit();
    this.placeCamera();
    this.renderer.render(this.scene, this.camera);
    const src = this.renderer.domElement;
    const cv = this.make(src.width, src.height);
    let ok = true;
    try {
      cv.getContext('2d')!.drawImage(src, 0, 0);
    } catch {
      ok = false;
    }
    this.insets = keep.insets;
    this.zoom = keep.zoom;
    this.pan.set(keep.x, keep.y);
    this.heat.visible = keep.heat;
    this.steps.visible = keep.steps;
    this.pad.visible = keep.pad;
    this.ring.visible = keep.ring;
    this.applySky(this.phase);
    this.fitDirty = true;
    return ok ? cv : null;
  }

  setHeat(on: boolean) {
    this.showHeat = on;
    this.refreshFloor();
  }

  /** 摆货架时：人流越旺的地砖越橙，主动线画脚印 */
  private refreshFloor() {
    const g = this.game;
    const on = !!g && this.showHeat && !this.rush;
    this.heat.visible = this.steps.visible = on;
    if (!on || !g) return;
    const { cols, rows } = g.board;
    const m = new THREE.Matrix4();
    const c = new THREE.Color();
    let n = 0;
    let s = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = idx(g.board, x, y);
      if (!g.flow.empty[i]) continue;
      const wx = x + 0.5 - cols / 2;
      const wz = y + 0.5 - rows / 2;
      const dead = g.flow.dist[i] < 0;
      const h = Math.min(1, Math.max(0, (g.flow.heat[i] - 0.4) / 0.9));
      if (dead || h > 0.12) {
        m.makeTranslation(wx, 0.008, wz);
        this.heat.setMatrixAt(n, m);
        this.heat.setColorAt(n++, dead ? c.set('#e8483a') : c.set('#fff0d4').lerp(new THREE.Color('#ff9a4a'), h));
      }
      if (g.flow.mainPath[i]) for (const k of [-1, 1]) {
        m.makeScale(0.8, 1, 1.35).setPosition(wx + k * 0.11, 0.013, wz + k * 0.13);
        this.steps.setMatrixAt(s++, m);
      }
    }
    this.heat.count = n;
    this.steps.count = s;
    this.heat.instanceMatrix.needsUpdate = this.steps.instanceMatrix.needsUpdate = true;
    if (this.heat.instanceColor) this.heat.instanceColor.needsUpdate = true;
  }

  setSelected(id: string | null) {
    this.selected = id;
  }

  setGhost(s: GhostSpec | null) {
    this.ghostSpec = s;
    const key = s ? `${s.typeId}/${s.level}/${s.variant}` : '';
    if (key !== this.ghostKey) {
      if (this.ghost) this.scene.remove(this.ghost);
      this.ghost = null;
      this.ghostKey = key;
      if (s) {
        this.ghost = this.meshes(fixtureModel(this.atlas, s.typeId, s.level, s.variant), false).group;
        this.ghost.traverse((o) => (o.castShadow = false));
        const c = this.center(s);
        this.ghost.userData.flat = '#8de0b4';
        this.ghost.position.set(c.x, 0.5, c.z);
        this.ghost.rotation.y = ROT(s.rot);
        this.scene.add(this.ghost);
      }
    }
    for (const n of this.nodes.values()) n.group.visible = !(s?.movingId === n.p.id);
    this.pad.visible = !!s;
    if (s) {
      const c = this.center(s);
      const f = footprint(s.typeId, s.rot);
      this.pad.position.set(c.x, 0.02, c.z);
      this.pad.scale.set(f.w - 0.04, 1, f.h - 0.04);
      (this.pad.material as THREE.MeshBasicMaterial).color.set(s.ok ? '#2fd07a' : '#ff4a3a');
    }
    this.renderer.shadowMap.needsUpdate = true;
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
    this.street.setNight(Math.max(0, p - 1.6) / 1.4);
    this.shop?.setGlow(a.glow + (b.glow - a.glow) * f);
    this.scene.environmentIntensity = a.env + (b.env - a.env) * f;
  }

  // ---------- 动作特效 ----------

  /** 正拿在手上的那件货架头顶 */
  ghostTop(): THREE.Vector3 | null {
    return this.ghost && this.ghostSpec ? new THREE.Vector3(this.ghost.position.x, fixtureModel(this.atlas, this.ghostSpec.typeId, this.ghostSpec.level, this.ghostSpec.variant).height + 0.35, this.ghost.position.z) : null;
  }

  worldOf(id: string): THREE.Vector3 | null {
    const n = this.nodes.get(id);
    return n ? new THREE.Vector3(n.group.position.x, n.model.height, n.group.position.z) : null;
  }

  cellWorld(x: number, y: number, h = 0) {
    const b = this.game!.board;
    return new THREE.Vector3(x + 0.5 - b.cols / 2, h, y + 0.5 - b.rows / 2);
  }

  upgradeFx(id: string, level: Level) {
    const p = this.worldOf(id);
    if (!p) return;
    const colors = level === 4 ? ['#ffd23f', '#fff6c8', '#ffb300'] : level === 3 ? ['#e6bd72', '#2fa884', '#fff3d6'] : ['#e8b070', '#fff0cf'];
    this.fx.burst(p.x, 0.9, p.z, level === 4 ? 64 : 30, colors, level === 4 ? 1.5 : 1.1, level === 4 ? 'star' : 'spark');
    if (level === 4) this.shake = 0.7;
  }

  /** 画面轻轻一震 */
  bump(k: number) {
    this.shake = Math.max(this.shake, k);
  }

  goldFx() {
    this.gold = 1;
    const b = this.game!.board;
    for (let i = 0; i < 90; i++) {
      this.fx.emit({ icon: i % 3 ? 'spark' : 'star', x: (Math.random() - 0.5) * b.cols, y: 3 + Math.random() * 3, z: (Math.random() - 0.5) * b.rows, vy: -2.2 - Math.random() * 1.5, size: 0.3 + Math.random() * 0.25, color: i % 2 ? '#ffd23f' : '#fff6c8', max: 1.6, vr: 3 });
    }
  }

  /** 箱子从收银台那头飞到货架上 */
  throwBox(id: string) {
    const n = this.nodes.get(id);
    if (!n || !this.game) return;
    const from = this.staffSpot();
    const mesh = new THREE.Mesh(this.boxGeo, this.mats.body);
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.boxes.push({ mesh, from, to: new THREE.Vector3(n.group.position.x, n.model.height * 0.75, n.group.position.z), t: 0, id });
  }

  private staffSpot() {
    if (this.rush) {
      const c = this.rush.clerk;
      return this.cellWorld(c.x, c.y, 0.7);
    }
    const p = this.game!.placements.find((q) => q.typeId === 'checkout');
    if (!p) return this.cellWorld(this.game!.board.doorX, this.game!.board.rows - 1, 0.7);
    const c = this.center(p);
    const a = ROT(p.rot);
    return new THREE.Vector3(c.x - Math.sin(a) * 0.62, 0.7, c.z - Math.cos(a) * 0.62);
  }

  // ---------- 拾取 / 投影 ----------

  private aim(px: number, py: number) {
    this.ray.setFromCamera(new THREE.Vector2((px / this.W) * 2 - 1, 1 - (py / this.H) * 2), this.camera);
  }

  /** 屏幕坐标 → 地板格子；越界返回 null（clamp 时贴边） */
  pickCell(px: number, py: number, clamp = false): { x: number; y: number } | null {
    if (!this.game) return null;
    this.aim(px, py);
    const hit = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
    if (!hit) return null;
    const { cols, rows } = this.game.board;
    let x = Math.floor(hit.x + cols / 2);
    let y = Math.floor(hit.z + rows / 2);
    if (clamp) {
      x = Math.max(0, Math.min(cols - 1, x));
      y = Math.max(0, Math.min(rows - 1, y));
    }
    return x < 0 || y < 0 || x >= cols || y >= rows ? null : { x, y };
  }

  /** 点到哪件货架：用包围盒判定，手指粗一点也能点中 */
  pickFixture(px: number, py: number): string | null {
    this.aim(px, py);
    let best: string | null = null;
    let bd = Infinity;
    const box = new THREE.Box3();
    const hit = new THREE.Vector3();
    for (const [id, n] of this.nodes) {
      const f = footprint(n.p.typeId, n.p.rot);
      const c = n.group.position;
      box.min.set(c.x - f.w / 2 + 0.04, 0, c.z - f.h / 2 + 0.04);
      box.max.set(c.x + f.w / 2 - 0.04, n.model.height * 0.92, c.z + f.h / 2 - 0.04);
      if (!this.ray.ray.intersectBox(box, hit)) continue;
      const d = hit.distanceTo(this.ray.ray.origin);
      if (d < bd) {
        bd = d;
        best = id;
      }
    }
    return best;
  }

  project(v: THREE.Vector3): { x: number; y: number } {
    const p = v.clone().project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.W, y: (0.5 - p.y * 0.5) * this.H };
  }

  // ---------- 每帧 ----------

  frame(dt: number) {
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const goldOn = (this.rush?.goldLeft ?? 0) > 0;
    this.gold += ((goldOn ? 1 : 0) - this.gold) * Math.min(1, dt * (goldOn ? 8 : 2.5));
    if (this.gold < 0.01) this.gold = 0;
    this.phase += (this.phaseTo - this.phase) * Math.min(1, dt * 1.2);
    this.applySky(this.phase);
    const dy = this.yawTo - this.yaw;
    if (Math.abs(dy) > 0.001) {
      this.yaw += dy * Math.min(1, dt * 7);
      this.fitDirty = true;
    } else this.yaw = this.yawTo;
    if (this.fitDirty) this.fit();
    const keep = this.yaw;
    this.driftK += ((this.drift ? 1 : 0) - this.driftK) * Math.min(1, dt * 1.2);
    if (this.sway) this.yaw += Math.sin(this.t * 0.3) * 0.12;
    else if (this.driftK > 0.01) this.yaw += Math.sin(this.t * 0.32) * 0.13 * this.driftK;
    this.placeCamera();
    this.yaw = keep;
    this.shop?.faceCamera(this.yaw);
    this.fx.setScale(this.pxPerUnit * this.zoom * this.dpr);

    this.animateNodes(dt);
    this.animateGhost(dt);
    this.animateBoxes(dt);
    this.animatePeople(dt);
    this.animateHalos(dt);
    this.animateNeeds();
    this.shop?.animate(this.t);
    this.fx.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.drawCalls = this.renderer.info.render.calls;
    this.triangles = this.renderer.info.render.triangles;
  }

  private animateNodes(dt: number) {
    for (const [id, n] of this.nodes) {
      if (this.rush) {
        const s = this.rush.shelf(id);
        if (s) n.fill = s.stock / s.cap;
      }
      if (Math.abs(n.shown - n.fill) > 0.004) {
        n.shown += (n.fill - n.shown) * Math.min(1, dt * (n.fill > n.shown ? 8 : 14));
        if (n.goods) n.goods.geometry.setDrawRange(0, Math.floor((n.model.goodsCount * n.shown) / 3) * 3);
      }
      if (n.pop > 0) {
        n.pop = Math.max(0, n.pop - dt);
        const k = 1 - n.pop / n.popFull;
        if (n.next) {
          // 升级：先压扁，换模型，再弹起来
          if (k >= 0.35) {
            const p = n.next;
            this.scene.remove(n.group);
            const fresh = this.build(p, 0);
            n.group = fresh.group;
            n.model = fresh.model;
            n.goods = fresh.goods;
            n.parts = fresh.parts;
            n.shown = 1;
            n.next = null;
            this.upgradeFx(id, p.level);
          } else {
            const q = k / 0.35;
            n.group.scale.set(1 + q * 0.12, 1 - q * 0.45, 1 + q * 0.12);
          }
        } else {
          const e = n.popFull > 0.6 ? Math.max(0, (k - 0.35) / 0.65) : k;
          const s = Math.sin(e * Math.PI * 2.4) * (1 - e) * 0.26;
          n.group.scale.set(1 - s * 0.45, 1 + s, 1 - s * 0.45);
        }
        if (n.pop === 0) {
          n.group.scale.set(1, 1, 1);
          this.renderer.shadowMap.needsUpdate = true;
        }
      } else if (n.wobble > 0) {
        n.wobble = Math.max(0, n.wobble - dt * 2.8);
        const s = Math.sin(n.wobble * 14) * n.wobble * 0.09;
        n.group.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6);
        if (n.wobble === 0) n.group.scale.set(1, 1, 1);
      }
    }
    const sel = this.selected ? this.nodes.get(this.selected) : null;
    this.ring.visible = !!sel && !this.ghostSpec;
    if (sel) {
      const f = footprint(sel.p.typeId, sel.p.rot);
      const k = 0.14 + Math.sin(this.t * 5) * 0.05;
      this.ring.position.set(sel.group.position.x, 0.017, sel.group.position.z);
      this.ring.scale.set(f.w + k, 1, f.h + k);
      (this.ring.material as THREE.MeshBasicMaterial).color.set('#2fd07a');
    }
  }

  private animateNeeds() {
    const list = [];
    const order = this.rush?.order?.result ? null : this.rush?.order;
    if (this.rush && this.rush.phase !== 'done') for (const s of this.rush.shelves) {
      const need = this.rush.needs(s);
      const wanted = !!order && order.lines.some((l) => l.got < l.need && l.miss === 0 && this.rush!.shelves[l.shelf] === s);
      const n = need === 'ok' && !wanted ? null : this.nodes.get(s.id);
      if (!n) continue;
      const f = footprint(n.p.typeId, n.p.rot);
      list.push({ x: n.group.position.x, z: n.group.position.z, w: f.w, d: f.h, need: need === 'ok' ? ('order' as const) : need });
    }
    this.marks.setNeeds(list, this.t);
  }

  private animateGhost(dt: number) {
    if (!this.ghost || !this.ghostSpec) return;
    const c = this.center(this.ghostSpec);
    const k = Math.min(1, dt * 18);
    const g = this.ghost;
    g.position.x += (c.x - g.position.x) * k;
    g.position.z += (c.z - g.position.z) * k;
    g.position.y = 0.16 + Math.sin(this.t * 5) * 0.045;
    let dr = ROT(this.ghostSpec.rot) - g.rotation.y;
    dr = Math.atan2(Math.sin(dr), Math.cos(dr));
    g.rotation.y += dr * k;
  }

  private animateBoxes(dt: number) {
    this.boxes = this.boxes.filter((b) => {
      b.t += dt / 0.3;
      const k = Math.min(1, b.t);
      b.mesh.position.lerpVectors(b.from, b.to, k);
      b.mesh.position.y += Math.sin(k * Math.PI) * 1.5;
      b.mesh.rotation.set(k * 5, k * 7, 0);
      b.mesh.scale.setScalar(1.15 - 0.4 * k);
      if (k < 1) return true;
      this.scene.remove(b.mesh);
      const n = this.nodes.get(b.id);
      if (n) {
        n.wobble = 1;
        this.fx.burst(b.to.x, b.to.y, b.to.z, 14 + Math.min(16, (this.rush?.combo ?? 0) * 2), (this.rush?.combo ?? 0) >= 5 ? ['#ffd23f', '#fff6c8', '#ff8a3d'] : ['#ffffff', '#ffe08a', '#8dffb5'], 0.8 + Math.min(0.5, (this.rush?.combo ?? 0) * 0.05));
      }
      return false;
    });
  }

  private animatePeople(dt: number) {
    const poses: Pose[] = [];
    const g = this.game;
    this.fx.icons.begin();
    if (g) {
      const { cols, rows } = g.board;
      // 街上路过的人，让店外也有动静
      for (let i = 0; i < (this.lite > 0 ? 2 : STROLL); i++) {
        const dir = i % 2 ? 1 : -1;
        const span = 24;
        const u = ((this.t * (0.75 + (i % 3) * 0.12) + i * 7.3) % span) - span / 2;
        const z = rows / 2 + 1.5 + (i % 3) * 0.55;
        poses.push({ x: u * dir, z, face: (dir * Math.PI) / 2, walk: this.t * 0.8 + i, moving: true, look: { skin: i % 4, shirt: (i * 3 + 1) % 8, pants: i % 4, hair: (i * 2) % 5, style: i % 3 }, vip: false, basket: false, staff: false, reach: 0, hop: 0 });
      }
      if (this.rush) {
        const c = this.rush.clerk;
        const run = c.path.length > 0;
        poses.push({ x: c.x + 0.5 - cols / 2, z: c.y + 0.5 - rows / 2, face: c.face, walk: this.t * (run ? 1.5 : 1), moving: run, look: { skin: 0, shirt: 0, pants: 0, hair: 0, style: 0 }, vip: false, basket: false, staff: true, reach: !run && c.carry > 0 ? 1 : 0, hop: 0, box: run });
      }
      if (g.placements.some((p) => p.typeId === 'checkout')) {
        for (const p of g.placements) {
          if (p.typeId !== 'checkout') continue;
          const c = this.center(p);
          const a = ROT(p.rot);
          const busy = this.boxes.length > 0 ? 1 : 0;
          poses.push({ x: c.x - Math.sin(a) * 0.58, z: c.z - Math.cos(a) * 0.58, face: a, walk: this.t, moving: false, look: { skin: 1, shirt: 0, pants: 0, hair: 0, style: 0 }, vip: false, basket: false, staff: true, reach: busy, hop: busy * 0.05 });
        }
      }
      let wants = 0;
      for (const p of this.rush?.people ?? []) {
        const w = (this.walkT.get(p.id) ?? p.id) + (p.moving ? dt : dt * 0.6);
        this.walkT.set(p.id, w);
        const hop = p.mood === 'happy' ? Math.abs(Math.sin(p.timer * 9)) * 0.09 : 0;
        const x = p.x + 0.5 - cols / 2 + p.off.x;
        const z = p.y + 0.5 - rows / 2 + p.off.y;
        poses.push({ x, z, face: p.face, walk: w, moving: p.moving, look: p.look, vip: p.vip, basket: !p.cart && p.state !== 'leave' && p.y < rows, staff: false, reach: p.mood === 'happy' || p.mood === 'wait' ? 1 : 0, hop, cart: p.cart && p.state !== 'leave' ? Math.min(1, p.items / 6) : undefined });
        const top = (p.vip ? 1.62 : 1.38) + hop;
        const bob = Math.sin(this.t * 6 + p.id) * 0.03;
        if (p.mood === 'happy') this.fx.icons.add('heart', x, top + bob, z, 0.62, '#ffffff');
        else if (p.mood === 'wait') this.fx.icons.add('wait', x, top + bob * 2, z, 0.72, '#ffffff');
        else if (p.mood === 'sad') this.fx.icons.add('sad', x, top + bob, z, 0.72, '#ffffff');
        else if (p.mood === 'want' && p.target >= 0 && p.path.length <= 4 && wants < 6) {
          wants++;
          this.fx.icons.add(this.rush!.shelves[p.target].goods, x, top + bob, z, 0.58, '#ffffff');
        } else if (p.mood === 'pay') this.fx.icons.add('coin', x, top + bob, z, 0.5, '#ffffff');
      }
    }
    this.fx.icons.end();
    this.scene.userData.poses = poses;
    this.people.update(poses.slice(0, MAX_PEOPLE));
  }

  private animateHalos(dt: number) {
    const list = [];
    this.twinkleT -= dt;
    const spark = this.twinkleT <= 0;
    if (spark) this.twinkleT = 0.09;
    const golds: Node[] = [];
    for (const n of this.nodes.values()) {
      if (n.p.level < 3 || n.next || !n.group.visible) continue;
      const f = footprint(n.p.typeId, n.p.rot);
      list.push({ x: n.group.position.x, z: n.group.position.z, w: f.w, d: f.h, h: n.model.height, level: n.p.level });
      if (n.p.level === 4) golds.push(n);
    }
    if (this.ghost && this.ghostSpec && this.ghostSpec.level >= 3) {
      const f = footprint(this.ghostSpec.typeId, this.ghostSpec.rot);
      list.push({ x: this.ghost.position.x, z: this.ghost.position.z, w: f.w, d: f.h, h: 2.4, level: this.ghostSpec.level });
    }
    this.halos.set(list, this.yaw, this.t, Math.max(0, this.phase - 1) / 2, this.gold);
    if (spark && golds.length > 0) {
      const count = Math.min(3, Math.ceil(golds.length / 3));
      for (let i = 0; i < count; i++) {
        const n = golds[Math.floor(Math.random() * golds.length)];
        const f = footprint(n.p.typeId, n.p.rot);
        this.fx.twinkle(n.group.position.x, 0.2, n.group.position.z, f.w + 0.5, n.model.height, f.h + 0.5);
      }
    }
  }

  // ---------- 缩略图 ----------

  /** 借主画布一角画一张卡片图，紧接着的下一帧会把它盖掉 */
  thumb(typeId: FixtureTypeId, level: Level, variant = 0): string {
    const key = `${typeId}/${level}/${variant}`;
    const hit = this.thumbs.get(key);
    if (hit) return hit;
    const model = fixtureModel(this.atlas, typeId, level, variant);
    const scene = new THREE.Scene();
    scene.environment = this.scene.environment;
    scene.environmentIntensity = 0.25;
    const sun = new THREE.DirectionalLight('#fff4de', 2.6);
    sun.position.set(-4, 7, 6);
    scene.add(sun, new THREE.HemisphereLight('#ffffff', '#e0c49a', 1.15));
    const { group } = this.meshes(model, false);
    const f = footprint(typeId, 0);
    scene.add(group);
    if (level === 4) {
      const halos = new Halos(this.make);
      halos.set([{ x: 0, z: 0, w: f.w, d: f.h, h: model.height, level }], -0.55, 0.6, 0.4, 0);
      scene.add(halos.group);
    }
    const cam = new THREE.PerspectiveCamera(20, 1.1, 0.1, 60);
    const r = Math.max(model.height * 0.62, Math.hypot(f.w, f.h) * 0.52) * (level === 4 && f.w < 3 ? 0.94 : 1.02);
    const d = r / Math.tan((10 * Math.PI) / 180) / 0.98;
    const a = typeId === 'checkout' ? 0.5 : -0.55;
    cam.position.set(Math.sin(a) * d * 0.92, model.height * 0.46 + d * 0.38, Math.cos(a) * d * 0.92);
    cam.lookAt(0, model.height * 0.46, 0);
    const w = 264;
    const h = 240;
    const px = this.renderer.getPixelRatio();
    const R = this.renderer;
    const prevMask = R.shadowMap.enabled;
    R.shadowMap.enabled = false;
    scene.background = null;
    R.setClearColor('#fffaf0', 1);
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

  dispose() {
    this.renderer.dispose();
  }
}
