import * as THREE from 'three';
import type { ShopMap } from '../game/maps';
import { along, pathLength } from '../game/maps';

/** 地上的东西：通道箭头、货位底板、射程圈、门口的红光 */
export class Lane {
  group = new THREE.Group();
  private arrows: THREE.InstancedMesh;
  private pads: THREE.InstancedMesh;
  private plus: THREE.InstancedMesh;
  private ring: THREE.Mesh;
  private disc: THREE.Mesh;
  private exit: THREE.Mesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private c = new THREE.Color();
  private map: ShopMap | null = null;
  private len = 0;

  constructor() {
    const flat = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o });
    const v = new THREE.Shape();
    // 朝 +z 的人字箭头
    v.moveTo(0, -0.17);
    v.lineTo(0.2, 0.07);
    v.lineTo(0.2, 0.19);
    v.lineTo(0, -0.03);
    v.lineTo(-0.2, 0.19);
    v.lineTo(-0.2, 0.07);
    v.closePath();
    this.arrows = new THREE.InstancedMesh(new THREE.ShapeGeometry(v).rotateX(-Math.PI / 2), flat({ color: '#ff9a4a', opacity: 0.75 }), 90);
    const rr = new THREE.Shape();
    const [w, h, r] = [0.94, 0.45, 0.12];
    rr.moveTo(-w + r, -h);
    rr.lineTo(w - r, -h);
    rr.quadraticCurveTo(w, -h, w, -h + r);
    rr.lineTo(w, h - r);
    rr.quadraticCurveTo(w, h, w - r, h);
    rr.lineTo(-w + r, h);
    rr.quadraticCurveTo(-w, h, -w, h - r);
    rr.lineTo(-w, -h + r);
    rr.quadraticCurveTo(-w, -h, -w + r, -h);
    this.pads = new THREE.InstancedMesh(new THREE.ShapeGeometry(rr, 5).rotateX(-Math.PI / 2), flat({ opacity: 0.85 }), 24);
    const x = new THREE.Shape();
    const [a, b] = [0.2, 0.05];
    x.moveTo(-b, -a);
    for (const [px, py] of [[b, -a], [b, -b], [a, -b], [a, b], [b, b], [b, a], [-b, a], [-b, b], [-a, b], [-a, -b], [-b, -b]]) x.lineTo(px, py);
    x.closePath();
    this.plus = new THREE.InstancedMesh(new THREE.ShapeGeometry(x).rotateX(-Math.PI / 2), flat({ opacity: 0.9 }), 24);
    for (const [i, m] of [this.arrows, this.pads, this.plus].entries()) {
      m.frustumCulled = false;
      m.count = 0;
      m.setColorAt(0, this.c.set('#fff'));
      m.renderOrder = 1 + i;
      this.group.add(m);
    }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 56).rotateX(-Math.PI / 2), flat({ color: '#1fb573', opacity: 0.95 }));
    this.disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), flat({ color: '#5fe0a5', opacity: 0.2 }));
    this.exit = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.9).rotateX(-Math.PI / 2), flat({ color: '#ff4a2e', opacity: 0 }));
    for (const m of [this.ring, this.disc, this.exit]) {
      m.renderOrder = 4;
      this.group.add(m);
    }
    this.ring.visible = this.disc.visible = false;
  }

  setMap(map: ShopMap) {
    this.map = map;
    this.len = pathLength(map.path);
    const { cols, rows, doorX, doorW } = map.board;
    this.exit.position.set(doorX + doorW / 2 - cols / 2, 0.02, rows / 2 - 0.45);
  }

  /** pads：空货位 / 没租的 / 能放的；arrows 是地上箭头多浓 */
  update(t: number, arrows: number, pads: { bay: number; look: 'empty' | 'locked' | 'ok' | 'hot' }[], danger: number) {
    const map = this.map;
    if (!map) return;
    const { cols, rows } = map.board;
    let n = 0;
    const at = { x: 0, y: 0, face: 0 };
    const gap = 1.15;
    for (let d = 1.6 + ((t * 0.55) % gap); d < this.len - 1 && n < 90; d += gap) {
      along(map.path, d, at);
      this.q.setFromAxisAngle(this.up, at.face + Math.PI);
      const edge = Math.min(1, (d - 1.6) / 0.6, (this.len - 1 - d) / 0.6);
      this.m.compose(new THREE.Vector3(at.x - cols / 2, 0.012, at.y - rows / 2), this.q, new THREE.Vector3(edge, 1, edge));
      this.arrows.setMatrixAt(n, this.m);
      // 越靠近正门越红
      this.arrows.setColorAt(n++, this.c.set('#ffc27a').lerp(new THREE.Color('#ff5a36'), Math.max(0, d / this.len - 0.45) * 1.8));
    }
    this.arrows.count = n;
    const ink = this.arrows.material as THREE.MeshBasicMaterial;
    ink.color.set('#ffffff');
    ink.opacity = arrows;
    this.arrows.visible = arrows > 0.02;
    let k = 0;
    for (const p of pads) {
      const b = map.bays[p.bay];
      const x = b.x + 1 - cols / 2;
      const z = b.y + 0.5 - rows / 2;
      const beat = p.look === 'hot' ? 1.03 + Math.sin(t * 9) * 0.04 : 1;
      this.m.makeScale(beat, 1, beat).setPosition(x, 0.015, z);
      this.pads.setMatrixAt(k, this.m);
      this.pads.setColorAt(k, this.c.set({ empty: '#f3dcb2', locked: '#b9a888', ok: '#a9f0cb', hot: '#ffd34d' }[p.look]));
      this.m.makeScale(p.look === 'locked' ? 0.001 : beat, 1, p.look === 'locked' ? 0.001 : beat).setPosition(x, 0.02, z);
      this.plus.setMatrixAt(k, this.m);
      this.plus.setColorAt(k++, this.c.set({ empty: '#d9b06c', locked: '#8a7a5c', ok: '#1a9c63', hot: '#c97a08' }[p.look]));
    }
    this.pads.count = this.plus.count = k;
    for (const m of [this.arrows, this.pads, this.plus]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    (this.exit.material as THREE.MeshBasicMaterial).opacity = danger * (0.35 + 0.3 * Math.sin(t * 9));
  }

  range(at: { x: number; z: number; r: number } | null) {
    this.ring.visible = this.disc.visible = !!at;
    if (!at) return;
    for (const m of [this.ring, this.disc]) {
      m.position.set(at.x, 0.03, at.z);
      m.scale.set(at.r, 1, at.r);
    }
  }
}
