import * as THREE from 'three';
import type { MakeCanvas } from './atlas';

const MAX = 48;
const S = 128;

/** 四格小图：篮子、篮子里能装的地方、长条、长条里能装的地方 */
function sheet(make: MakeCanvas) {
  const cv = make(S * 2, S * 2);
  const c = cv.getContext('2d')!;
  const at = (x: number, y: number, fn: () => void) => {
    c.save();
    c.translate(x * S, y * S);
    fn();
    c.restore();
  };
  const body = (x0: number, x1: number, y0: number, y1: number, r: number) => {
    // 上宽下窄的提篮
    c.beginPath();
    c.moveTo(x0 + r, y0);
    c.lineTo(x1 - r, y0);
    c.quadraticCurveTo(x1, y0, x1 - 1, y0 + r);
    c.lineTo(x1 - 11, y1 - r);
    c.quadraticCurveTo(x1 - 13, y1, x1 - 13 - r, y1);
    c.lineTo(x0 + 13 + r, y1);
    c.quadraticCurveTo(x0 + 13, y1, x0 + 11, y1 - r);
    c.lineTo(x0 + 1, y0 + r);
    c.quadraticCurveTo(x0, y0, x0 + r, y0);
    c.closePath();
    c.fill();
  };
  at(0, 0, () => {
    // 提手
    for (const [w, col] of [[20, '#ffffff'], [9, '#7a4316']] as const) {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      c.arc(64, 54, 32, Math.PI * 1.02, Math.PI * 1.98);
      c.stroke();
    }
    c.fillStyle = '#ffffff';
    body(6, 122, 40, 122, 14);
    c.fillStyle = '#7a4316';
    body(13, 115, 47, 115, 10);
    c.fillStyle = '#fff6e2';
    body(20, 108, 54, 108, 6);
  });
  at(1, 0, () => {
    c.fillStyle = '#ffffff';
    body(20, 108, 54, 108, 6);
  });
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  at(0, 1, () => {
    c.fillStyle = '#ffffff';
    rr(1, 1, 126, 126, 12);
    c.fillStyle = '#7a4316';
    rr(3.5, 14, 121, 100, 9);
    c.fillStyle = '#fff6e2';
    rr(6, 28, 116, 72, 6);
  });
  at(1, 1, () => {
    c.fillStyle = '#ffffff';
    rr(6, 28, 116, 72, 6);
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 顾客头顶的小提篮：买得越多，篮子装得越满；大老板是一条长的。全店一次绘制 */
export class Bars {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private m = new THREE.Matrix4();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();
  private side = new THREE.Vector3();
  private up = new THREE.Vector3();
  private c = new THREE.Color();
  private q = new THREE.Quaternion();
  private info: THREE.InstancedBufferAttribute;
  private col: THREE.InstancedBufferAttribute;
  /** 这一帧已经放下的，后来的不许压在上面 */
  private taken: { u: number; v: number; w: number; h: number }[] = [];

  constructor(make: MakeCanvas) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.info = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aInfo', this.info);
    g.setAttribute('aColor', this.col);
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: sheet(make) } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `attribute vec2 aInfo; attribute vec3 aColor; varying vec2 vI; varying vec3 vC; varying vec2 vU;
        void main(){ vI = aInfo; vC = aColor; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; varying vec2 vI; varying vec3 vC; varying vec2 vU;
        void main(){ float row = 0.5 - vI.y * 0.5; vec2 q = vec2(vU.x * 0.5, row + vU.y * 0.5);
          vec4 t = texture2D(map, q); float room = texture2D(map, q + vec2(0.5, 0.0)).a;
          float k = vI.y > 0.5 ? (vU.x - 0.05) / 0.9 : (vU.y - 0.155) / 0.42;
          float on = room * step(k, vI.y > 0.5 ? vI.x : 0.14 + 0.86 * vI.x);
          vec3 fill = vC * (vI.y > 0.5 ? 0.88 + 0.3 * smoothstep(0.45, 0.6, vU.y) : 1.0);
          gl_FragColor = vec4(mix(t.rgb, fill, on), t.a); if (gl_FragColor.a < 0.02) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(g, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 19;
  }

  begin(cam: THREE.Camera) {
    this.n = 0;
    this.taken.length = 0;
    this.q.copy(cam.quaternion);
    this.side.set(1, 0, 0).applyQuaternion(this.q);
    this.up.set(0, 1, 0).applyQuaternion(this.q);
  }

  private put(x: number, y: number, z: number, w: number, h: number, k: number, color: string, bar: number) {
    const i = this.n++;
    this.mesh.setMatrixAt(i, this.m.compose(this.p.set(x, y, z), this.q, this.s.set(w, h, 1)));
    this.info.setXY(i, Math.max(0, Math.min(1, k)), bar);
    this.c.set(color);
    this.col.setXYZ(i, this.c.r, this.c.g, this.c.b);
  }

  /** 要紧的先放。和已经放下的叠在一起就往旁边挪一点，挪不开就不放；返回放到了哪儿 */
  basket(x: number, y: number, z: number, size: number, k: number, color: string): THREE.Vector3 | null {
    if (this.n >= MAX) return null;
    this.p.set(x, y, z);
    let u = this.p.dot(this.side);
    const v = this.p.dot(this.up);
    const u0 = u;
    const hit = () => this.taken.find((o) => Math.abs(o.u - u) < (o.w + size) * 0.46 && Math.abs(o.v - v) < (o.h + size) * 0.46);
    const a = hit();
    if (a) {
      const room = (a.w + size) * 0.47;
      u = u >= a.u ? a.u + room : a.u - room;
      if (Math.abs(u - u0) > size * 0.75 || hit()) return null;
    }
    this.taken.push({ u, v, w: size, h: size });
    this.p.addScaledVector(this.side, u - u0);
    const at = this.p.clone();
    this.put(at.x, at.y, at.z, size, size, k, color, 0);
    return at;
  }

  /** 大老板那条：又长又显眼，谁都压不住它 */
  bar(x: number, y: number, z: number, w: number, h: number, k: number, color: string) {
    if (this.n >= MAX) return;
    this.p.set(x, y, z);
    this.taken.push({ u: this.p.dot(this.side), v: this.p.dot(this.up), w, h });
    this.put(x, y, z, w, h, k, color, 1);
  }

  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.mesh.instanceMatrix.needsUpdate = this.info.needsUpdate = this.col.needsUpdate = true;
  }
}
