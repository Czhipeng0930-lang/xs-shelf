import * as THREE from 'three';
import { FONT, type MakeCanvas } from './atlas';
import { Geo } from './geo';
import { blobTexture, canvasTex } from './tex';

/** 箱子从落下到着地几秒：落地声按这个对齐 */
export const LAND = 0.36;
/** 拆开以后，箱子里那团光几秒飞到货架 */
export const FLY = 0.62;
/** 光从箱口冒出来的时刻 */
const OUT = 0.17;
const W = 0.86;
const D = 0.68;
const H = 0.5;
/** 整个放大一点，隔着人堆也看得见 */
const BIG = 1.12;

const TAPE = '#1c8a6b';

/** 厂家快递：一只我们自己的纸箱，掉下来、等人拆、拆开。全店同一时刻只有一只 */
export class Parcel {
  readonly group = new THREE.Group();
  /** 等着拆的那只箱子；没有就是 null */
  at: { x: number; z: number } | null = null;
  private box = new THREE.Group();
  private flaps: THREE.Mesh[] = [];
  private tape: THREE.Mesh;
  private shade: THREE.Mesh;
  /** 这只箱子一共留几秒、出来几秒了 */
  private life = 1;
  /** 被手指拎着：正往哪儿走。放下就自己飘回原处 */
  private hand: { x: number; z: number } | null = null;
  private high = 0;
  private age = 0;
  private state: 'none' | 'wait' | 'open' | 'gone' = 'none';
  private t = 0;

  constructor(body: THREE.Material, make: MakeCanvas) {
    const shell = new Geo();
    const side = '#d99a55';
    const dark = '#8a5526';
    for (const [w, d, x, z] of [[W, 0.04, 0, D / 2 - 0.02], [W, 0.04, 0, 0.02 - D / 2], [0.04, D, W / 2 - 0.02, 0], [0.04, D, 0.02 - W / 2, 0]]) shell.box(w, H, d, x, 0, z, side, 0.01);
    shell.box(W - 0.06, 0.03, D - 0.06, 0, 0.02, 0, dark);
    // 正面：一圈绿胶带、一张白标签、两道条码
    shell.box(0.17, H * 0.62, 0.012, 0, H * 0.38, D / 2 + 0.002, TAPE);
    shell.box(0.24, 0.16, 0.012, -0.26, 0.12, D / 2 + 0.002, '#fff8e6');
    for (let i = 0; i < 5; i++) shell.box(i % 2 ? 0.014 : 0.026, 0.07, 0.014, -0.34 + i * 0.04, 0.14, D / 2 + 0.004, '#3a2a1c');
    // 两头加个把手洞，四条底边压深一点
    for (const s of [-1, 1]) shell.box(0.012, 0.07, 0.2, s * (W / 2 + 0.002), 0.3, 0, dark);
    shell.box(W + 0.012, 0.045, D + 0.012, 0, 0, 0, '#b9793a', 0.01);
    this.box.add(new THREE.Mesh(shell.build(), body));
    for (const s of [-1, 1]) {
      // 左右两片盖子，绕外边翻开
      const g = new Geo();
      g.box(W / 2, 0.028, D, (-s * W) / 4, 0, 0, '#e6ac66', 0.008);
      g.box(0.03, 0.03, D * 0.99, -s * 0.03, 0.001, 0, '#c98a45');
      const m = new THREE.Mesh(g.build(), body);
      m.position.set((s * W) / 2, H, 0);
      this.flaps.push(m);
      this.box.add(m);
    }
    const strip = canvasTex(make, 256, 128, (c) => {
      c.fillStyle = TAPE;
      c.fillRect(100, 0, 56, 128);
      c.fillStyle = 'rgba(255,255,255,.28)';
      for (let y = 4; y < 128; y += 22) c.fillRect(106, y, 44, 5);
      c.fillStyle = '#fff8e6';
      c.beginPath();
      c.arc(128, 64, 54, 0, 7);
      c.fill();
      c.fillStyle = '#e8432a';
      c.beginPath();
      c.arc(128, 64, 47, 0, 7);
      c.fill();
      c.fillStyle = '#ffffff';
      c.font = `900 64px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('拆', 128, 68);
    });
    this.tape = new THREE.Mesh(new THREE.PlaneGeometry(D * 2, D).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: strip, transparent: true, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
    this.box.add(this.tape);
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTexture(make), color: '#4a2c12', transparent: true, depthWrite: false }));
    this.shade.renderOrder = 6;
    this.shade.position.y = 0.045;
    this.tape.renderOrder = 9;
    this.group.add(this.shade, this.box);
    this.group.visible = false;
  }

  /** left 是还能留几秒 */
  show(x: number, z: number, left: number) {
    const same = this.at && Math.hypot(this.at.x - x, this.at.z - z) < 0.01;
    if (!same) {
      this.at = { x, z };
      this.state = 'wait';
      this.age = 0;
      this.life = Math.max(1, left);
      this.group.position.set(x, 0, z);
      this.group.visible = true;
      for (const f of this.flaps) f.rotation.z = 0;
    }
    this.t = Math.max(0, left);
  }

  /** 拎起来跟着手指走；null 是放回去 */
  carry(to: { x: number; z: number } | null) {
    this.hand = to && this.state === 'wait' ? { x: to.x, z: to.z } : null;
  }

  /** 还剩几成时间，给旁边那圈倒计时用；没落地、没箱子是 null */
  get left(): number | null {
    return this.state === 'wait' && this.age > LAND ? Math.min(1, this.t / this.life) : null;
  }

  /** 到时间没拆，店员收走 */
  take() {
    if (this.state === 'wait') this.state = 'gone';
    this.at = null;
    if (this.state === 'gone') this.age = 0;
  }

  open() {
    this.at = null;
    this.state = 'open';
    this.age = 0;
    this.hand = null;
  }

  clear() {
    this.at = null;
    this.hand = null;
    this.high = 0;
    this.state = 'none';
    this.group.visible = false;
  }

  update(dt: number, clock: number, calm: boolean) {
    if (this.state === 'none') return;
    this.age += dt;
    const a = this.age;
    const to = this.hand ?? this.at;
    if (to) {
      const k = Math.min(1, dt * (this.hand ? 24 : 13));
      this.group.position.x += (to.x - this.group.position.x) * k;
      this.group.position.z += (to.z - this.group.position.z) * k;
    }
    // 拎着悬在货架上头；放手就落回去
    this.high += ((this.hand ? 1.35 : 0) - this.high) * Math.min(1, dt * (this.state === 'open' ? 5 : 16));
    let y = 0;
    let sy = 1;
    let size = 1;
    let turn = 0.16;
    if (this.state === 'wait') {
      if (a < LAND) {
        y = 5.2 * (1 - (a / LAND) ** 2);
        turn += (1 - a / LAND) * 0.5;
      } else {
        // 着地压扁，再弹两下
        const u = a - LAND;
        const hop = Math.abs(Math.sin(u * 9)) * Math.exp(-u * 5.5);
        y = hop * 0.55;
        sy = 1 - 0.32 * Math.exp(-u * 11) * Math.cos(u * 26);
        // 每隔一会儿自己拱一下，像里面有东西要出来；快没了就拱得急
        const hurry = this.t < 3 ? 2 : 1;
        const p = (clock * 0.85 * hurry) % 1;
        if (u > 0.8 && !calm) {
          const k = Math.max(0, Math.sin(p * Math.PI * 3)) * (p < 0.67 ? 1 : 0);
          sy += k * 0.09;
          y += k * 0.05;
          turn += Math.sin(p * Math.PI * 6) * (p < 0.67 ? 0.05 : 0);
        }
      }
    } else if (this.state === 'open') {
      // 先一沉，胶带撕掉，盖子弹开，箱子跳一下，缩没
      const u = Math.max(0, a - 0.1);
      sy = a < 0.1 ? 1 - a * 2.6 : 1 + 0.28 * Math.exp(-u * 7) * Math.cos(u * 20);
      y = a < 0.1 ? 0 : Math.max(0, Math.sin(Math.min(1, u / 0.26) * Math.PI)) * 0.2;
      const lid = Math.min(1, Math.max(0, a - 0.08) / 0.16);
      const swing = lid <= 0 ? 0 : 2.25 * lid + 0.35 * Math.sin(u * 16) * Math.exp(-u * 6);
      this.flaps.forEach((f, i) => (f.rotation.z = (i ? -1 : 1) * swing));
      size = a < 0.62 ? 1 : Math.max(0, 1 - (a - 0.62) / 0.22);
    } else {
      size = Math.max(0, 1 - a / 0.25);
      y = a * 1.2;
    }
    if (this.hand) {
      sy = 1;
      y = calm ? 0 : Math.sin(clock * 6) * 0.04;
      turn = calm ? 0.1 : 0.1 + Math.sin(clock * 5) * 0.06;
    }
    this.box.position.y = y + this.high;
    this.box.rotation.y = turn;
    const wide = 1 + (1 - sy) * 0.55;
    this.box.scale.set(BIG * size * wide, BIG * size * sy, BIG * size * wide);
    const rip = this.state === 'open' ? Math.min(1, a / 0.24) : 0;
    this.tape.visible = rip < 1;
    this.tape.position.set(rip * 0.5, H + 0.045 + rip * 1.1, -rip * 0.35);
    this.tape.rotation.set(0, 0, rip * 2.4);
    this.shade.scale.setScalar(Math.max(0.01, size * (this.state === 'wait' && a < LAND ? 0.4 + (0.6 * a) / LAND : 1)));
    if (this.state !== 'wait' && size <= 0) this.clear();
  }

  /** 光团从箱口冒出来的时间 */
  static readonly out = OUT;
}
