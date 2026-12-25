import type * as THREE from 'three';
import type { ShopView } from '../three/view';

interface Float {
  el: HTMLDivElement;
  at: THREE.Vector3;
  t: number;
  max: number;
  /** 半个身子多宽，用来别让字伸出屏幕；头一帧量 */
  half: number;
}

/** 跟着 3D 位置走的网页元素：飘起来的钱数、货位租金牌、新手的小手。位置每帧直接改，不走 React */
export class Overlay {
  private floats: Float[] = [];
  private pool: HTMLDivElement[] = [];
  private tags = new Map<string, { el: HTMLDivElement; at: THREE.Vector3; key: string }>();
  private hand: HTMLDivElement | null = null;
  private dial: { el: HTMLDivElement; at: THREE.Vector3 } | null = null;
  /** 一直在原地长大的数：连招、扫小费。同一个 id 只有一块 */
  private badges = new Map<string, { el: HTMLDivElement; at: THREE.Vector3 | { x: number; y: number }; x: number; y: number; t: number; hold: number }>();

  constructor(private root: HTMLElement) {}

  /** 同一个 id 只留一块牌子；html 是 null 就撤掉 */
  tag(id: string, html: string | null, at?: THREE.Vector3, cls = '') {
    const old = this.tags.get(id);
    if (!html || !at) {
      old?.el.remove();
      this.tags.delete(id);
      return;
    }
    const key = cls + html;
    if (old && old.key === key) {
      old.at = at;
      return;
    }
    const el = old?.el ?? document.createElement('div');
    el.className = `tag ${cls}`;
    el.innerHTML = html;
    if (!old) this.root.append(el);
    this.tags.set(id, { el, at, key });
  }

  clear() {
    for (const t of this.tags.values()) t.el.remove();
    this.tags.clear();
    for (const f of this.floats) f.el.remove();
    this.floats = [];
    for (const b of this.badges.values()) b.el.remove();
    this.badges.clear();
    this.timer(null);
    this.point(null);
  }

  /** 快递箱外面那圈倒计时；k 是还剩几成，null 就撤掉 */
  timer(at: THREE.Vector3 | null, k = 0) {
    if (!at) {
      this.dial?.el.remove();
      this.dial = null;
      return;
    }
    if (!this.dial) {
      const el = document.createElement('div');
      this.root.append(el);
      this.dial = { el, at };
    }
    const { el } = this.dial;
    this.dial.at = at;
    el.className = `dial${k > 0.5 ? '' : k > 0.25 ? ' mid' : ' low'}`;
    el.style.backgroundImage = `conic-gradient(currentColor ${(k * 360).toFixed(0)}deg, rgba(70, 38, 12, 0.5) 0)`;
  }

  /** 新手引导的小手：从 a 划到 b；a、b 一样就是原地点 */
  point(p: { a: { x: number; y: number }; b: { x: number; y: number } } | null, t = 0) {
    if (!p) {
      this.hand?.remove();
      this.hand = null;
      return;
    }
    if (!this.hand) {
      this.hand = document.createElement('div');
      this.hand.className = 'hand';
      this.hand.innerHTML = '<svg viewBox="0 0 48 48"><path d="M17 23V9a4 4 0 0 1 8 0v11l12 3a5 5 0 0 1 4 6l-2 9a7 7 0 0 1-7 6H22a8 8 0 0 1-6-3L7 30a4 4 0 0 1 6-5z" fill="#fffaf0" stroke="#17463c" stroke-width="3" stroke-linejoin="round"/></svg>';
      this.root.append(this.hand);
    }
    const same = Math.hypot(p.a.x - p.b.x, p.a.y - p.b.y) < 4;
    const u = (t % 1.5) / 1.5;
    const k = same ? 0 : Math.max(0, Math.min(1, (u - 0.18) / 0.56));
    const e = k * k * (3 - 2 * k);
    const x = p.a.x + (p.b.x - p.a.x) * e;
    const y = p.a.y + (p.b.y - p.a.y) * e;
    const press = same ? 1 + Math.sin(t * 7) * 0.09 : u < 0.12 ? 1.15 - u : 1;
    this.hand.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${press.toFixed(3)})`;
    this.hand.style.opacity = same ? '1' : String(u > 0.86 ? (1 - u) / 0.14 : 1);
  }

  /** at 给 3D 位置就跟着店里走，给屏幕坐标就跟着手指走 */
  badge(id: string, html: string, at: THREE.Vector3 | { x: number; y: number }, cls: string, hold: number) {
    let b = this.badges.get(id);
    if (!b) {
      const el = document.createElement('div');
      this.root.append(el);
      b = { el, at, x: NaN, y: NaN, t: 0, hold };
      this.badges.set(id, b);
    }
    b.el.className = `spark ${cls}`;
    b.el.innerHTML = html;
    b.at = at;
    b.t = 0;
    b.hold = hold;
  }

  /** 要紧的话：横在店面上三分之一的红横幅，几秒后自己收 */
  warn(text: string, hold = 2.4) {
    this.badge('warn', `<b>!</b>${text}`, { x: -1, y: -1 }, 'warn', hold);
  }

  float(text: string, at: THREE.Vector3, cls = '', max = 1.1) {
    if (this.floats.length > 16) return;
    const el = this.pool.pop() ?? document.createElement('div');
    el.className = `flo ${cls}`;
    el.textContent = text;
    this.root.append(el);
    this.floats.push({ el, at: at.clone(), t: 0, max, half: 0 });
  }

  update(view: ShopView, dt: number) {
    const box = view.safe;
    for (const t of this.tags.values()) {
      const p = view.project(t.at);
      // 里面那排货架高，牌子别钻到顶栏底下
      t.el.style.transform = `translate(${p.x.toFixed(1)}px,${Math.max(box.y0 - 8, p.y).toFixed(1)}px) translate(-50%,-50%)`;
    }
    if (this.dial) {
      const p = view.project(this.dial.at);
      this.dial.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    for (const [id, b] of this.badges) {
      b.t += dt;
      if (b.t >= b.hold) {
        b.el.remove();
        this.badges.delete(id);
        continue;
      }
      const p = 'z' in b.at ? view.project(b.at) : id === 'warn' ? { x: view.width / 2, y: box.y0 + (box.y1 - box.y0) * 0.2 } : { x: b.at.x, y: b.at.y - 58 };
      const half = b.el.offsetWidth / 2;
      const tx = Math.max(half + 6, Math.min(box.x1 + 28 - half, p.x));
      // 顶上那一行留给街坊小单，连招牌子往下让
      const ty = Math.max(box.y0 + 28, Math.min(box.y1 - 20, p.y));
      const k = Number.isNaN(b.x) ? 1 : Math.min(1, dt * 14);
      b.x = k === 1 ? tx : b.x + (tx - b.x) * k;
      b.y = k === 1 ? ty : b.y + (ty - b.y) * k;
      const left = b.hold - b.t;
      b.el.style.transform = `translate(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px) translate(-50%,-50%) scale(${(1 + 0.38 * Math.exp(-b.t * 13)).toFixed(3)})`;
      b.el.style.opacity = left < 0.3 ? (left / 0.3).toFixed(2) : '1';
    }
    this.floats = this.floats.filter((f) => {
      f.t += dt;
      const k = f.t / f.max;
      if (k >= 1) {
        f.el.remove();
        this.pool.push(f.el);
        return false;
      }
      const p = view.project(f.at);
      const pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.5 : 1.1 - Math.min(0.1, (k - 0.15) * 0.5);
      f.half ||= f.el.offsetWidth / 2 + 6;
      const x = Math.max(Math.min(f.half, view.width / 2), Math.min(view.width - f.half, p.x));
      f.el.style.transform = `translate(${x.toFixed(1)}px,${(Math.max(box.y0, p.y) - k * 46).toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(3)})`;
      f.el.style.opacity = String(k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35);
      return true;
    });
  }
}
