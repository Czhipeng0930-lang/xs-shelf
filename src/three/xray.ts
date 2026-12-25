import * as THREE from 'three';
import { Geo } from './geo';

/** 描边里认人用的部件：身子和头人人都有，别的看打扮 */
export const WEAR = ['base', 'bun', 'bob', 'hat', 'tail', 'cart', 'corner', 'fresh', 'bulk', 'flagship'] as const;
export type Wear = (typeof WEAR)[number];

export interface Limb {
  wear: Wear;
  build: (g: Geo) => void;
  /** 离地多高 */
  y: number;
}

const FLAG = Object.fromEntries(WEAR.map((w, i) => [w, 2 ** i])) as Record<Wear, number>;

/**
 * 货架后面的人：一人一圈细亮边，里面淡淡一层影子，头、帽子、推车都在。
 * 先把所有人的编号和远近画进一张小图（人挡人按远近算），再给每人贴一块方片，沿着自己编号的边描一圈。
 * 方片带着人的远近去比：只画在被货架挡住的地方，露在外面的人一笔都不会沾到。一共多两次绘制。
 */
export class Xray {
  /** 方片，放进主场景 */
  readonly mesh: THREE.InstancedMesh;
  private scene = new THREE.Scene();
  private crowd: THREE.InstancedMesh;
  private target = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, stencilBuffer: false });
  private info: THREE.InstancedBufferAttribute;
  private rim: THREE.InstancedBufferAttribute;
  private box: THREE.InstancedBufferAttribute;
  private size = { value: new THREE.Vector2(1, 1) };
  private pen = { value: 3 };
  private c = new THREE.Color();
  private n = 0;

  constructor(limbs: Limb[], private max: number) {
    const all = new Geo();
    const part: number[] = [];
    for (const l of limbs) {
      const from = all.pos.length / 3;
      all.at(0, l.y, 0, 0, () => l.build(all));
      for (let i = from; i < all.pos.length / 3; i++) part.push(WEAR.indexOf(l.wear));
    }
    const g = all.build();
    for (const k of ['normal', 'uv', 'color']) g.deleteAttribute(k);
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
    const inst = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(max * n), n).setUsage(THREE.DynamicDrawUsage);
    // 编号、穿戴
    this.info = inst(2);
    g.setAttribute('aInfo', this.info);
    this.crowd = new THREE.InstancedMesh(
      g,
      new THREE.ShaderMaterial({
        vertexShader: `attribute float aPart; attribute vec2 aInfo; varying float vId;
          void main(){ vId = aInfo.x; vec3 p = mod(floor(aInfo.y / exp2(aPart) + 0.01), 2.0) < 0.5 ? vec3(0.0, 0.5, 0.0) : position;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }`,
        // 红是编号，剩下三格装远近
        fragmentShader: `varying float vId; void main(){ float d = min(gl_FragCoord.z, 0.99999) * 255.0; float a = floor(d); d = fract(d) * 255.0; float b = floor(d);
          gl_FragColor = vec4(vId, a, b, floor(fract(d) * 255.0)) / 255.0; }`,
      }),
      max,
    );
    this.crowd.frustumCulled = false;
    this.crowd.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.crowd);

    const q = new THREE.PlaneGeometry(1, 1);
    this.rim = inst(4);
    this.box = inst(4);
    q.setAttribute('aRim', this.rim);
    q.setAttribute('aBox', this.box);
    this.mesh = new THREE.InstancedMesh(
      q,
      new THREE.ShaderMaterial({
        uniforms: { map: { value: this.target.texture }, size: this.size, pen: this.pen },
        // 自己定混色：这样它还算不透明的一批，排在真人前面画
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        depthFunc: THREE.GreaterDepth,
        depthWrite: false,
        vertexShader: `attribute vec4 aRim; attribute vec4 aBox; varying vec4 vRim; varying float vId;
          void main(){ vRim = aRim; vId = float(gl_InstanceID + 1); vec4 c = modelViewMatrix * vec4(aBox.x, aBox.w * 0.5, aBox.y, 1.0); c.xy += position.xy * aBox.zw * vec2(1.0, 1.25); gl_Position = projectionMatrix * c; }`,
        fragmentShader: `uniform sampler2D map; uniform vec2 size; uniform float pen; varying vec4 vRim; varying float vId;
          vec4 at(vec2 o){ return texture2D(map, (gl_FragCoord.xy + o) / size) * 255.0; }
          float me(vec2 o){ return step(abs(at(o).r - vId), 0.5); }
          float ring(float r){ float d = r * 0.7071; return me(vec2(r, 0.0)) + me(vec2(-r, 0.0)) + me(vec2(0.0, r)) + me(vec2(0.0, -r)) + me(vec2(d, d)) + me(vec2(-d, d)) + me(vec2(d, -d)) + me(vec2(-d, -d)); }
          void main(){
            float on = (me(vec2(0.6, 0.2)) + me(vec2(-0.6, -0.2)) + me(vec2(-0.2, 0.6)) + me(vec2(0.2, -0.6))) * 0.25;
            if (on < 0.1) discard;
            vec4 q = at(vec2(0.0)); if (abs(q.r - vId) > 0.5) q = at(vec2(0.6, 0.2)); if (abs(q.r - vId) > 0.5) q = at(vec2(-0.6, -0.2)); if (abs(q.r - vId) > 0.5) q = at(vec2(-0.2, 0.6)); if (abs(q.r - vId) > 0.5) q = at(vec2(0.2, -0.6));
            gl_FragDepth = (q.g + (q.b + (q.a + 0.5) / 255.0) / 255.0) / 255.0 - 0.0001;
            float w = pen * (1.0 + 0.7 * step(1.5, vRim.a));
            float line = clamp((8.0 - ring(w)) * 0.55, 0.0, 1.0);
            // 亮边里面再压一道细暗边，浅色货架上也看得清
            float dark = clamp((8.0 - ring(w * 2.0)) * 0.3, 0.0, 1.0);
            vec3 ink = vRim.rgb * 0.3;
            gl_FragColor = vec4(mix(ink, vRim.rgb, line), on * mix(0.2 + 0.26 * dark, 0.96, line));
            #include <colorspace_fragment>
          }`,
      }),
      max,
    );
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.renderOrder = 2;
  }

  /** 跟着画布走；px 是一个 CSS 像素等于几个真像素 */
  resize(w: number, h: number, px: number) {
    this.target.setSize(w, h);
    this.size.value.set(w, h);
    this.pen.value = 1.5 * px;
  }

  begin() {
    this.n = 0;
  }

  /** high 是连帽子多高；warn 是快走掉的人，描得粗一点 */
  add(root: THREE.Matrix4, wear: Wear[], x: number, z: number, wide: number, high: number, color: string, warn: boolean) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.crowd.setMatrixAt(i, root);
    this.info.setXY(i, i + 1, wear.reduce((n, w) => n + FLAG[w], FLAG.base));
    this.box.setXYZW(i, x, z, wide, high);
    this.c.set(color);
    this.rim.setXYZW(i, this.c.r, this.c.g, this.c.b, warn ? 2 : 1);
  }

  end() {
    this.crowd.count = this.mesh.count = this.n;
    this.mesh.visible = this.n > 0;
    if (!this.n) return;
    this.crowd.instanceMatrix.needsUpdate = this.info.needsUpdate = this.box.needsUpdate = this.rim.needsUpdate = true;
  }

  /** 每帧画主画面之前先画这张小图 */
  render(r: THREE.WebGLRenderer, cam: THREE.Camera) {
    if (!this.n) return;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.scene, cam);
    r.setRenderTarget(null);
  }

  /** 开机时先编好 */
  warm(r: THREE.WebGLRenderer, cam: THREE.Camera) {
    r.setRenderTarget(this.target);
    r.compile(this.scene, cam);
    r.setRenderTarget(null);
  }

  dispose() {
    this.target.dispose();
  }
}
