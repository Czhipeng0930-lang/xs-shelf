import * as THREE from 'three';

const MAX = 80;

/** 顾客头顶的进度条：买了多少一眼看到。底和条各一次绘制 */
export class Bars {
  group = new THREE.Group();
  private back: THREE.InstancedMesh;
  private fill: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private side = new THREE.Vector3();
  private c = new THREE.Color();
  private q = new THREE.Quaternion();

  constructor() {
    const make = (order: number) => {
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false }), MAX);
      mesh.setColorAt(0, this.c.set('#fff'));
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    this.back = make(18);
    this.fill = make(19);
  }

  begin(cam: THREE.Camera) {
    this.n = 0;
    this.q.copy(cam.quaternion);
    this.side.set(1, 0, 0).applyQuaternion(this.q);
  }

  /** k = 已经买够了几成 */
  add(x: number, y: number, z: number, w: number, k: number, color: string, h = 0.13) {
    if (this.n >= MAX) return;
    const i = this.n++;
    this.m.compose(this.p.set(x, y, z), this.q, this.s.set(w + 0.07, h + 0.07, 1));
    this.back.setMatrixAt(i, this.m);
    this.back.setColorAt(i, this.c.set('#3a2412'));
    const f = Math.max(0.001, Math.min(1, k));
    this.p.set(x, y, z).addScaledVector(this.side, (-w * (1 - f)) / 2);
    this.m.compose(this.p, this.q, this.s.set(w * f, h, 1));
    this.fill.setMatrixAt(i, this.m);
    this.fill.setColorAt(i, this.c.set(color));
  }

  end() {
    for (const m of [this.back, this.fill]) {
      m.count = this.n;
      m.visible = this.n > 0;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
