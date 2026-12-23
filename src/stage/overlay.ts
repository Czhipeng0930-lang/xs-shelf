import type * as THREE from 'three';
import type { ShopView } from '../three/view';

interface Bubble {
  el: HTMLButtonElement;
  kind: string;
  at: THREE.Vector3;
}

interface Float {
  el: HTMLDivElement;
  at: THREE.Vector3;
  t: number;
  max: number;
}

/** 跟着 3D 位置走的网页元素：补货按钮、飘起来的钱数。位置每帧直接改，不走 React */
export class Overlay {
  private bubbles = new Map<string, Bubble>();
  private floats: Float[] = [];
  private pool: HTMLDivElement[] = [];

  constructor(
    private root: HTMLElement,
    private onTap: (id: string) => void,
  ) {}

  /** 同一件货架只留一个气泡；kind 变了才换内容 */
  bubble(id: string, kind: string | null, html: string, at: THREE.Vector3 | null) {
    const b = this.bubbles.get(id);
    if (!kind || !at) {
      if (b) {
        b.el.remove();
        this.bubbles.delete(id);
      }
      return;
    }
    if (b) {
      b.at.copy(at);
      if (b.kind !== kind) {
        b.kind = kind;
        b.el.className = `bub ${kind}`;
        b.el.innerHTML = html;
      }
      return;
    }
    const el = document.createElement('button');
    el.className = `bub ${kind}`;
    el.innerHTML = html;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      e.preventDefault();
      this.onTap(id);
    });
    this.root.append(el);
    this.bubbles.set(id, { el, kind, at: at.clone() });
  }

  clearBubbles() {
    for (const b of this.bubbles.values()) b.el.remove();
    this.bubbles.clear();
  }

  float(text: string, at: THREE.Vector3, cls = '', max = 1.1) {
    if (this.floats.length > 18) return;
    const el = this.pool.pop() ?? document.createElement('div');
    el.className = `flo ${cls}`;
    el.textContent = text;
    this.root.append(el);
    this.floats.push({ el, at: at.clone(), t: 0, max });
  }

  update(view: ShopView, dt: number) {
    const box = view.safe;
    for (const b of this.bubbles.values()) {
      const p = view.project(b.at);
      // 货架在画面外时，气泡贴在边上，照样能点
      const q = { x: Math.max(box.x0, Math.min(box.x1, p.x)), y: Math.max(box.y0, Math.min(box.y1, p.y)) };
      b.el.classList.toggle('edge', Math.hypot(q.x - p.x, q.y - p.y) > 14);
      p.x = q.x;
      p.y = q.y;
      b.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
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
      f.el.style.transform = `translate(${p.x.toFixed(1)}px,${(p.y - k * 46).toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(3)})`;
      f.el.style.opacity = String(k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35);
      return true;
    });
  }
}
