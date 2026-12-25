import * as THREE from 'three';
import { FONT, type MakeCanvas } from './atlas';

const MAX = 420;

const ICONS = ['spark', 'heart', 'sad', 'wait', 'coin', 'want', 'star', 'dot', 'snack', 'drink', 'daily', 'cold', 'fresh', 'save', 'corn'] as const;
export type IconId = (typeof ICONS)[number];

function iconSheet(make: MakeCanvas) {
  const S = 128;
  const cv = make(S * 4, S * 4);
  const c = cv.getContext('2d')!;
  const cell = (id: IconId, fn: () => void) => {
    const i = ICONS.indexOf(id);
    c.save();
    c.translate((i % 4) * S + S / 2, Math.floor(i / 4) * S + S / 2);
    fn();
    c.restore();
  };
  const bubble = (fill: string) => {
    c.fillStyle = 'rgba(70,45,20,.22)';
    c.beginPath();
    c.arc(0, -3, 49, 0, 7);
    c.fill();
    c.fillStyle = fill;
    c.beginPath();
    c.moveTo(-13, 34);
    c.lineTo(0, 58);
    c.lineTo(13, 34);
    c.fill();
    c.beginPath();
    c.arc(0, -6, 45, 0, 7);
    c.fill();
  };
  const star = (R: number, r: number, n: number) => {
    c.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2;
      const q = i % 2 ? r : R;
      c.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    }
    c.closePath();
    c.fill();
  };
  cell('spark', () => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 34);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(-60, -60, 120, 120);
    c.fillStyle = '#fff';
    star(60, 9, 4);
  });
  cell('heart', () => {
    bubble('#ffffff');
    c.fillStyle = '#ff4f7b';
    c.beginPath();
    c.moveTo(0, 22);
    c.bezierCurveTo(-44, -8, -26, -38, 0, -18);
    c.bezierCurveTo(26, -38, 44, -8, 0, 22);
    c.fill();
  });
  cell('sad', () => {
    bubble('#4b5a78');
    c.fillStyle = '#fff';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * 15, -14, 6, 0, 7);
      c.fill();
    }
    c.strokeStyle = '#fff';
    c.lineWidth = 7;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(0, 24, 17, Math.PI * 1.15, Math.PI * 1.85);
    c.stroke();
  });
  cell('wait', () => {
    bubble('#ff5a3c');
    c.fillStyle = '#fff';
    c.fillRect(-7, -36, 14, 36);
    c.beginPath();
    c.arc(0, 14, 8, 0, 7);
    c.fill();
  });
  cell('coin', () => {
    c.fillStyle = '#c97a08';
    c.beginPath();
    c.arc(0, 3, 50, 0, 7);
    c.fill();
    c.fillStyle = '#ffc62e';
    c.beginPath();
    c.arc(0, -2, 49, 0, 7);
    c.fill();
    c.strokeStyle = '#ffe58a';
    c.lineWidth = 7;
    c.beginPath();
    c.arc(0, -2, 38, 0, 7);
    c.stroke();
    c.fillStyle = '#a85b00';
    c.font = `900 58px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('¥', 0, 0);
  });
  cell('want', () => {
    bubble('#ffffff');
    c.fillStyle = '#17554a';
    for (const x of [-18, 0, 18]) {
      c.beginPath();
      c.arc(x, -6, 6.5, 0, 7);
      c.fill();
    }
  });
  cell('star', () => {
    c.fillStyle = '#fff';
    star(56, 25, 5);
  });
  cell('dot', () => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.arc(0, 0, 34, 0, 7);
    c.fill();
  });
  // 顾客想买什么：一眼认得出的五种小图
  const rr = (x: number, y: number, w: number, h: number, r: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  };
  cell('snack', () => {
    bubble('#ffffff');
    rr(-22, -36, 44, 56, 5, '#f5a623');
    rr(-22, -36, 44, 9, 3, '#d9480f');
    c.fillStyle = '#ffe9a8';
    c.beginPath();
    c.ellipse(0, -1, 14, 10, -0.4, 0, 7);
    c.fill();
  });
  cell('drink', () => {
    bubble('#ffffff');
    rr(-7, -43, 14, 12, 3, '#e8590c');
    rr(-15, -30, 30, 50, 9, '#ff922b');
    rr(-15, -16, 30, 19, 0, '#fff4e0');
    rr(-6, -13, 12, 12, 6, '#2b8a3e');
  });
  cell('daily', () => {
    bubble('#ffffff');
    rr(-9, -42, 18, 12, 3, '#1c7ed6');
    rr(-20, -30, 40, 50, 8, '#4dabf7');
    rr(-13, -18, 26, 24, 4, '#ffffff');
    c.fillStyle = '#1c7ed6';
    c.beginPath();
    c.arc(0, -6, 7, 0, 7);
    c.fill();
  });
  cell('cold', () => {
    bubble('#ffffff');
    rr(-17, -26, 34, 46, 3, '#e7f5ff');
    rr(-17, -8, 34, 20, 0, '#339af0');
    c.fillStyle = '#74c0fc';
    c.beginPath();
    c.moveTo(-17, -26);
    c.lineTo(-8, -41);
    c.lineTo(8, -41);
    c.lineTo(17, -26);
    c.fill();
  });
  cell('fresh', () => {
    bubble('#ffffff');
    c.fillStyle = '#e03131';
    c.beginPath();
    c.arc(-8, -4, 19, 0, 7);
    c.arc(8, -4, 19, 0, 7);
    c.fill();
    rr(-3, -38, 6, 17, 3, '#7a4a21');
    c.fillStyle = '#40a02b';
    c.beginPath();
    c.ellipse(11, -30, 12, 6, -0.5, 0, 7);
    c.fill();
  });
  cell('save', () => {
    bubble('#ffd43b');
    c.fillStyle = '#c92a2a';
    star(34, 15, 5);
  });
  // 一朵爆米花
  cell('corn', () => {
    c.fillStyle = 'rgba(150,95,20,.55)';
    for (const [x, y, r] of [[-20, 10, 29], [20, 12, 28], [0, -20, 31]]) {
      c.beginPath();
      c.arc(x, y + 3, r, 0, 7);
      c.fill();
    }
    c.fillStyle = '#fff';
    for (const [x, y, r] of [[-20, 10, 25], [20, 12, 24], [0, -20, 27], [0, 2, 20]]) {
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
  });
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  return t;
}

/** 一批贴图点精灵：星星、金币、小人头上的气泡都走这里，一次绘制 */
class Sprites {
  readonly points: THREE.Points;
  readonly mat: THREE.ShaderMaterial;
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  private info: THREE.BufferAttribute;
  n = 0;
  private c = new THREE.Color();

  constructor(tex: THREE.Texture, max: number, depthTest: boolean) {
    const g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.info = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos);
    g.setAttribute('aColor', this.col);
    g.setAttribute('aInfo', this.info);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, px: { value: 40 } },
      transparent: true,
      depthWrite: false,
      depthTest,
      vertexShader: `
        attribute vec4 aColor; attribute vec3 aInfo; uniform float px; varying vec4 vC; varying vec2 vI; varying float vR;
        void main(){ vC=aColor; vI=vec2(mod(aInfo.y,4.0), floor(aInfo.y/4.0)); vR=aInfo.z;
          vec4 p=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*p; gl_PointSize=aInfo.x*px; }`,
      fragmentShader: `
        uniform sampler2D map; varying vec4 vC; varying vec2 vI; varying float vR;
        void main(){ vec2 q=gl_PointCoord-0.5; float s=sin(vR), c=cos(vR); q=vec2(c*q.x-s*q.y, s*q.x+c*q.y);
          if(abs(q.x)>0.5||abs(q.y)>0.5) discard; q+=0.5;
          vec4 t=texture2D(map, vec2((vI.x+q.x)/4.0, 1.0-(vI.y+q.y)/4.0)); gl_FragColor=vec4(t.rgb*vC.rgb,t.a*vC.a);
          if(gl_FragColor.a<0.01) discard;
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 20;
  }

  begin() {
    this.n = 0;
  }

  add(icon: IconId, x: number, y: number, z: number, size: number, color: string, alpha = 1, rot = 0) {
    if (this.n * 3 >= this.pos.array.length) return;
    const i = this.n++;
    this.pos.setXYZ(i, x, y, z);
    this.c.set(color);
    this.col.setXYZW(i, this.c.r, this.c.g, this.c.b, alpha);
    this.info.setXYZ(i, size, ICONS.indexOf(icon), rot);
  }

  end() {
    this.points.geometry.setDrawRange(0, this.n);
    this.points.visible = this.n > 0;
    this.pos.needsUpdate = this.col.needsUpdate = this.info.needsUpdate = true;
  }
}

interface Particle {
  icon: IconId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  size: number;
  color: string;
  life: number;
  max: number;
  rot: number;
  vr: number;
  twinkle: boolean;
  /** 最浓的时候有多浓 */
  alpha: number;
  /** 给了就往这儿飞，越飞越快 */
  home: { x: number; y: number; z: number } | null;
}

export class Fx {
  group = new THREE.Group();
  icons: Sprites;
  private sparks: Sprites;
  private list: Particle[] = [];

  constructor(make: MakeCanvas) {
    const tex = iconSheet(make);
    this.sparks = new Sprites(tex, MAX, false);
    this.icons = new Sprites(tex, 64, false);
    this.icons.points.renderOrder = 21;
    this.group.add(this.sparks.points, this.icons.points);
  }

  /** 每单位世界长度对应多少像素（含像素比） */
  setScale(px: number) {
    this.sparks.mat.uniforms.px.value = px;
    this.icons.mat.uniforms.px.value = px;
  }

  emit(p: Partial<Particle> & { x: number; y: number; z: number }) {
    if (this.list.length >= MAX) return;
    const max = p.max ?? 0.9;
    this.list.push({ icon: 'spark', vx: 0, vy: 0, vz: 0, g: 0, size: 0.3, color: '#ffe27a', rot: 0, vr: 0, twinkle: false, alpha: 1, home: null, ...p, life: max, max });
  }

  /** 金货架周围一闪一闪 */
  twinkle(x: number, y: number, z: number, w: number, h: number, d: number, five = false) {
    this.emit({
      x: x + (Math.random() - 0.5) * w,
      y: y + Math.random() * h,
      z: z + (Math.random() - 0.5) * d,
      vy: 0.25 + Math.random() * 0.2,
      size: 0.24 + Math.random() * 0.26,
      color: Math.random() < 0.4 ? '#ffffff' : five ? ['#ff9bd6', '#7fe0ff', '#c3a8ff'][Math.floor(Math.random() * 3)] : '#ffd23f',
      max: 0.8 + Math.random() * 0.6,
      vr: 1.2,
      twinkle: true,
    });
  }

  burst(x: number, y: number, z: number, n: number, colors: string[], power = 1, icon: IconId = 'spark') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (1.1 + Math.random() * 1.9) * power;
      this.emit({
        icon,
        x, y, z,
        vx: Math.cos(a) * v,
        vz: Math.sin(a) * v,
        vy: 1.6 + Math.random() * 2.4 * power,
        g: 5,
        size: 0.2 + Math.random() * 0.26,
        color: colors[i % colors.length],
        max: 0.7 + Math.random() * 0.5,
        vr: (Math.random() - 0.5) * 8,
      });
    }
  }

  coins(x: number, y: number, z: number, n: number) {
    for (let i = 0; i < n; i++) {
      this.emit({ icon: 'coin', x, y, z, vx: (Math.random() - 0.5) * 1.5, vz: (Math.random() - 0.5) * 1.5, vy: 2.6 + Math.random() * 1.2, g: 6.5, size: 0.25, color: '#ffffff', max: 0.75, vr: 3 });
    }
  }

  update(dt: number) {
    this.sparks.begin();
    let w = 0;
    for (const p of this.list) {
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= p.g * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.05, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.rot += p.vr * dt;
      const k = p.life / p.max;
      if (p.home) {
        // 剩下的路按剩下的时间分：先慢后快，正好到点
        const f = Math.min(1, (dt / Math.max(dt, p.life)) * (1.6 - k));
        p.x += (p.home.x - p.x) * f;
        p.y += (p.home.y - p.y) * f;
        p.z += (p.home.z - p.z) * f;
      }
      const a = p.twinkle ? Math.sin(k * Math.PI) : Math.min(1, k * 2.4);
      this.sparks.add(p.icon, p.x, p.y, p.z, p.size * (p.twinkle ? 0.5 + 0.5 * Math.sin(k * Math.PI) : 0.6 + 0.4 * k), p.color, a * p.alpha, p.rot);
      this.list[w++] = p;
    }
    this.list.length = w;
    this.sparks.end();
  }
}

/** 旗舰、黄金货架脚下的光。全店共用两次绘制 */
export class Halos {
  /** 省电模式不画光柱 */
  lite = false;
  group = new THREE.Group();
  private halo: THREE.InstancedMesh;
  private beam: THREE.InstancedMesh;
  private haloMat: THREE.MeshBasicMaterial;
  private beamMat: THREE.MeshBasicMaterial;
  private m = new THREE.Matrix4();
  private c = new THREE.Color();

  constructor(make: MakeCanvas) {
    const S = 256;
    const cv = make(S, S);
    const c = cv.getContext('2d')!;
    const g = c.createRadialGradient(S / 2, S / 2, 20, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.5, 'rgba(255,255,255,.82)');
    g.addColorStop(0.72, 'rgba(255,255,255,.34)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, S, S);
    const ht = new THREE.CanvasTexture(cv);
    this.haloMat = new THREE.MeshBasicMaterial({ map: ht, transparent: true, depthWrite: false, toneMapped: false });
    this.halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.haloMat, 64);

    const bv = make(64, 128);
    const b = bv.getContext('2d')!;
    const img = b.createImageData(64, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) {
      const u = 1 - Math.abs(x / 63 - 0.5) * 2;
      const v = y / 127;
      const a = Math.min(1, u * 1.7) * v * v;
      img.data.set([255, 255, 255, Math.round(a * 255)], (y * 64 + x) * 4);
    }
    b.putImageData(img, 0, 0);
    this.beamMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bv), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, opacity: 0.5 });
    this.beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), this.beamMat, 32);
    for (const m of [this.halo, this.beam]) {
      m.frustumCulled = false;
      m.count = 0;
      m.setColorAt(0, this.c.set('#fff'));
      this.group.add(m);
    }
    this.halo.renderOrder = 2;
    this.beam.renderOrder = 10;
  }

  /** 光只铺在店里，不漏到墙外 */
  clip(cols: number, rows: number) {
    this.haloMat.clippingPlanes = [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), cols / 2),
      new THREE.Plane(new THREE.Vector3(-1, 0, 0), cols / 2),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), rows / 2),
      new THREE.Plane(new THREE.Vector3(0, 0, -1), rows / 2),
    ];
  }

  set(list: { x: number; z: number; w: number; d: number; h: number; level: number; five?: boolean }[], yaw: number, t: number, night: number, gold: number) {
    let n = 0;
    let k = 0;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    // 黄金货架多了，每件的光就淡一点，别把箭头、硬币和人淹掉
    let golds = 0;
    for (const f of list) if (f.level === 4) golds++;
    const thin = 1 / Math.sqrt(Math.max(1, golds));
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
    for (const f of list) {
      if (n >= 62 || f.level < 3) continue;
      const big = f.level === 4;
      const grow = f.five ? 0.8 + pulse * 0.15 + gold * 0.4 : big ? 1 + pulse * 0.15 + gold * 0.5 : 0.7;
      this.m.makeScale(f.w + grow, 1, f.d + grow).setPosition(f.x, 0.014 + n * 0.0002, f.z);
      this.halo.setMatrixAt(n, this.m);
      this.halo.setColorAt(n++, this.c.set(f.five ? '#c9a6ff' : big ? '#ffb700' : '#ffdf9a'));
      if (big && k < 31 && !this.lite) {
        this.m.compose(new THREE.Vector3(f.x, 0.05, f.z), q, new THREE.Vector3(f.w + 0.9 + gold * 0.5, f.h * (0.42 + pulse * 0.08) + gold * 0.5, 1));
        this.beam.setMatrixAt(k, this.m);
        this.beam.setColorAt(k++, this.c.set(f.five ? '#d5c2ff' : '#ffd23f'));
      }
    }
    this.halo.count = n;
    this.beam.count = k;
    this.haloMat.opacity = Math.min(0.42, (0.5 + 0.12 * night) * thin + 0.08);
    this.beamMat.opacity = (0.3 + pulse * 0.08 + 0.12 * night) * thin + 0.16 * gold;
    for (const m of [this.halo, this.beam]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}

/** 变身、出黄金时脚下升起来的一圈光：只画背后那半圈，不糊招牌也不糊人。同一时刻只有一处 */
export class Column {
  readonly mesh: THREE.Mesh;
  private mat: THREE.MeshBasicMaterial;
  private t = 0;
  private max = 1;
  private size = 1;

  constructor(make: MakeCanvas) {
    const cv = make(4, 128);
    const c = cv.getContext('2d')!;
    const g = c.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, 'rgba(255,255,255,.22)');
    g.addColorStop(0.86, 'rgba(255,255,255,.7)');
    g.addColorStop(1, 'rgba(255,255,255,1)');
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 128);
    const outer = new THREE.CylinderGeometry(1.08, 1, 1, 32, 1, true).translate(0, 0.5, 0);
    this.mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false, side: THREE.BackSide, blending: THREE.AdditiveBlending });
    this.mesh = new THREE.Mesh(outer, this.mat);
    this.mesh.renderOrder = 11;
    this.mesh.visible = false;
  }

  fire(x: number, z: number, color: string, size: number, seconds: number) {
    this.mesh.position.set(x, 0.02, z);
    this.mat.color.set(color);
    this.t = this.max = seconds;
    this.size = size;
  }

  update(dt: number) {
    this.t = Math.max(0, this.t - dt);
    this.mesh.visible = this.t > 0;
    if (!this.mesh.visible) return;
    const k = 1 - this.t / this.max;
    const up = 1 - (1 - Math.min(1, k * 3.2)) ** 3;
    const w = this.size * (0.8 + 0.35 * up);
    this.mesh.scale.set(w, 1.7 * up * (1 - 0.5 * k), w * 0.62);
    this.mat.opacity = k < 0.45 ? 1 : 1 - (k - 0.45) / 0.55;
  }
}
