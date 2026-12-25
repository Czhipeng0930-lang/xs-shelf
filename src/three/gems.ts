import * as THREE from 'three';
import { Geo } from './geo';

const MAX = 16;

/** 一颗圆钻：台面、冠部、亭部，每个切面一个颜色，边上描一圈亮边 */
export function gemGeometry(): THREE.BufferGeometry {
  const g = new Geo();
  const N = 8;
  const crown = ['#ffffff', '#6fdcff', '#ffb3e2', '#e9fcff', '#ffe58a', '#a9c0ff', '#ffffff', '#ff9fd4'];
  const base = ['#7ddcff', '#c5f3ff', '#ff9bd6', '#e7dcff', '#ffe07a', '#9db4ff', '#a8fff0', '#ffc2e4'];
  const at = (r: number, y: number, k: number): [number, number, number] => [Math.sin((k / N) * Math.PI * 2) * r, y, Math.cos((k / N) * Math.PI * 2) * r];
  for (let i = 0; i < N; i++) {
    g.quad(at(0.3, 0, i), at(0.3, 0, i + 1), at(0.19, 0.13, i + 1), at(0.19, 0.13, i), crown[i]);
    g.quad([0, 0.131, 0], at(0.19, 0.13, i), at(0.19, 0.13, i + 1), [0, 0.131, 0], i % 2 ? '#ffffff' : '#bdf1ff');
    g.quad(at(0.02, -0.33, i), at(0.02, -0.33, i + 1), at(0.3, 0, i + 1), at(0.3, 0, i), base[i]);
  }
  return g.build();
}

/** 第五级货架头顶的钻石：全店共用一次绘制，慢慢转、轻轻浮 */
export class Gems {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(geo: THREE.BufferGeometry, mat: THREE.Material) {
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
  }

  begin() {
    this.n = 0;
  }

  add(x: number, y: number, z: number, s: number, t: number) {
    if (this.n >= MAX) return;
    this.q.setFromAxisAngle(this.up, t * 1.4 + x);
    const beat = s * (1 + Math.sin(t * 3 + x) * 0.05);
    this.m.compose(this.p.set(x, y + Math.sin(t * 2.2 + z) * 0.04, z), this.q, this.s.set(beat, beat, beat));
    this.mesh.setMatrixAt(this.n++, this.m);
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (this.n) this.mesh.instanceMatrix.needsUpdate = true;
  }
}
