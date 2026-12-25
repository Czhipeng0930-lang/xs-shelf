import * as THREE from 'three';
import type { MakeCanvas } from './atlas';

export interface Spot {
  x: number;
  z: number;
  w: number;
  d: number;
}

/** 贴着地面的记号：货架脚下的柔影，还有框住货架的四个角 */
export class FloorMarks {
  group = new THREE.Group();
  private shade: THREE.InstancedMesh;
  private corners: THREE.InstancedMesh;
  private pads: THREE.InstancedMesh;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private up = new THREE.Vector3(0, 1, 0);
  private c = new THREE.Color();

  constructor(make: MakeCanvas) {
    const S = 128;
    const cv = make(S, S);
    const c = cv.getContext('2d')!;
    const img = c.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      // 圆角方块往外渐隐，铺在货架底下就是一圈接触阴影
      const dx = Math.max(0, Math.abs(x / (S - 1) - 0.5) * 2 - 0.5) / 0.5;
      const dy = Math.max(0, Math.abs(y / (S - 1) - 0.5) * 2 - 0.5) / 0.5;
      const k = Math.max(0, 1 - Math.hypot(dx, dy));
      img.data.set([255, 255, 255, Math.round(k * k * (3 - 2 * k) * 255)], (y * S + x) * 4);
    }
    c.putImageData(img, 0, 0);
    const flat = (geo: THREE.BufferGeometry, mat: THREE.MeshBasicMaterialParameters, n: number, order: number) => {
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...mat }), n);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.renderOrder = order;
      this.group.add(mesh);
      return mesh;
    };
    this.shade = flat(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), { map: new THREE.CanvasTexture(cv), color: '#4a2c12', opacity: 0.62 }, 90, 1);
    this.pads = flat(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), { opacity: 0.3, toneMapped: false }, 48, 3);
    const s = new THREE.Shape();
    const A = 0.44;
    const T = 0.1;
    s.moveTo(0, 0);
    s.lineTo(A, 0);
    s.lineTo(A, T);
    s.lineTo(T, T);
    s.lineTo(T, A);
    s.lineTo(0, A);
    s.closePath();
    this.corners = flat(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), { toneMapped: false }, 192, 4);
    this.corners.setColorAt(0, this.c.set('#fff'));
    this.pads.setColorAt(0, this.c.set('#fff'));
  }

  setShade(list: Spot[]) {
    list.slice(0, 90).forEach((f, i) => {
      this.m.makeScale(f.w + 0.7, 1, f.d + 0.7).setPosition(f.x + 0.05, 0.006 + i * 0.00002, f.z + 0.04);
      this.shade.setMatrixAt(i, this.m);
    });
    this.shade.count = Math.min(90, list.length);
    this.shade.instanceMatrix.needsUpdate = true;
  }

  /** need：mess 被弄乱了，pair 最该合的一对，also 别的也能合（只画淡淡的角） */
  setNeeds(list: (Spot & { need: 'mess' | 'pair' | 'also' })[], t: number) {
    let n = 0;
    let k = 0;
    for (const f of list) {
      if (k >= 48) break;
      const hot = f.need === 'mess';
      const beat = hot ? Math.abs(Math.sin(t * 5)) : 0.5 + 0.5 * Math.sin(t * 3);
      const grow = 0.1 + beat * (hot ? 0.13 : 0.05);
      const color = hot ? '#ff5a26' : f.need === 'also' ? '#a9d8b4' : '#12b06a';
      for (const [sx, sz, a] of [[-1, 1, 0], [1, 1, Math.PI / 2], [1, -1, Math.PI], [-1, -1, -Math.PI / 2]]) {
        this.q.setFromAxisAngle(this.up, a);
        this.m.compose(new THREE.Vector3(f.x + sx * (f.w / 2 + grow), 0.03, f.z + sz * (f.d / 2 + grow)), this.q, new THREE.Vector3(1, 1, 1));
        this.corners.setMatrixAt(n, this.m);
        this.corners.setColorAt(n++, this.c.set(color));
      }
      if (f.need === 'also') continue;
      this.m.makeScale(f.w + grow * 1.6, 1, f.d + grow * 1.6).setPosition(f.x, 0.024, f.z);
      this.pads.setMatrixAt(k, this.m);
      this.pads.setColorAt(k++, this.c.set(color));
    }
    this.corners.count = n;
    this.pads.count = k;
    for (const m of [this.corners, this.pads]) {
      m.visible = m.count > 0;
      if (!m.visible) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
