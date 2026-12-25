import * as THREE from 'three';
import { Geo } from './geo';

const MAX = 6;

/** 房东太太的封条：两条红白胶带打个叉，贴在货架正面。一共一次绘制，没贴就不画 */
export class Seals {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(body: THREE.Material) {
    const g = new Geo();
    for (const s of [-1, 1]) g.at(0, 0, s * 0.012, 0, () => {
      for (let i = 0; i < 11; i++) g.box(0.2, 0.17, 0.02, (i - 5) * 0.2, -0.085, 0, i % 2 ? '#fffdf6' : '#e8262f');
    }, 1, 0, s * 0.42);
    // 中间一块圆封印
    g.at(0, 0, 0.03, 0, () => g.at(0, 0, 0, 0, () => g.lathe([[0.2, 0, '#8f1220'], [0.2, 0.04, '#c9182a'], [0, 0.045, '#e8262f']], 0, 0, 0, 16), 1, Math.PI / 2));
    g.at(0, 0, 0.085, 0, () => g.star(0.12, 0.055, 0.02, '#ffe27a'));
    this.mesh = new THREE.InstancedMesh(g.build(), body, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
  }

  begin() {
    this.n = 0;
  }

  /** k 是贴上去了几成：啪一下从大到小 */
  add(x: number, y: number, z: number, wide: number, k: number) {
    if (this.n >= MAX) return;
    const s = (wide / 2) * (1 + 0.9 * (1 - k) ** 2);
    this.mesh.setMatrixAt(this.n++, this.m.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(-0.75, 0, 0)), this.s.set(s, s, s)));
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
