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

/** 要写在后墙上的一句大字 */
export interface Line {
  text: string;
  /** 第二行小字 */
  sub?: string;
  cls?: string;
  hold?: number;
  /** 0 可有可无，1 平常，2 要紧，3 非说不可（老板、大考、变身） */
  prio?: 0 | 1 | 2 | 3;
}
/** 一句话至少亮这么久，才肯让给更要紧的 */
const LEAST = 0.7;
/** 排队超过这么久的就不说了，过时的话不如不说 */
const STALE = 2.6;

/**
 * 大字排队：同一时刻只说一句。更要紧的可以顶掉正在说的；同样要紧的排队，最多排两句；可有可无的有别的在说就不说。
 */
export class Caller {
  now: { line: Line; t: number; hold: number } | null = null;
  private queue: { line: Line; age: number }[] = [];

  say(line: Line) {
    const prio = line.prio ?? 1;
    if (!this.now) return this.start(line);
    const cur = this.now.line.prio ?? 1;
    if (prio > cur && this.now.t >= LEAST) return this.start(line);
    if (prio === 0) return;
    this.queue.push({ line, age: 0 });
    this.queue.sort((a, b) => (b.line.prio ?? 1) - (a.line.prio ?? 1));
    this.queue.length = Math.min(2, this.queue.length);
  }

  private start(line: Line) {
    this.now = { line, t: 0, hold: line.hold ?? 1.5 };
  }

  clear() {
    this.now = null;
    this.queue = [];
  }

  update(dt: number) {
    for (const q of this.queue) q.age += dt;
    this.queue = this.queue.filter((q) => q.age < STALE);
    const n = this.now;
    if (!n) return;
    n.t += dt;
    const next = this.queue[0];
    // 有人排着：说够了就换；更要紧的等到最短时间就顶上
    const over = n.t >= n.hold || (!!next && n.t >= ((next.line.prio ?? 1) > (n.line.prio ?? 1) ? LEAST : Math.min(n.hold, 1.1)));
    if (!over) return;
    this.now = null;
    if (next) this.start(this.queue.shift()!.line);
  }
}

/** 跟着 3D 位置走的网页元素：飘起来的钱数、货位租金牌、新手的小手。位置每帧直接改，不走 React */
export class Overlay {
  private floats: Float[] = [];
  private pool: HTMLDivElement[] = [];
  private tags = new Map<string, { el: HTMLDivElement; at: THREE.Vector3; key: string; half: number }>();
  private hand: HTMLDivElement | null = null;
  private dial: { el: HTMLDivElement; at: THREE.Vector3 } | null = null;
  /** 一直在原地长大的数：连招、扫小费。同一个 id 只有一块 */
  private badges = new Map<string, { el: HTMLDivElement; at: THREE.Vector3 | { x: number; y: number }; x: number; y: number; t: number; hold: number }>();

  readonly caller = new Caller();
  /** 大字底下从哪儿开始能放别的牌子 */
  private floor = 0;
  private banner: { el: HTMLDivElement; line: Line } | null = null;

  constructor(private root: HTMLElement) {}

  /** 大字：写在后墙上，一次一句 */
  say(line: Line) {
    this.caller.say(line);
  }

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
    // 老板脚边的字会跟着他走到屏幕边上：量一次多宽，别让它被切掉
    this.tags.set(id, { el, at, key, half: cls === 'boss' ? el.offsetWidth / 2 + 5 : 0 });
  }

  clear() {
    for (const t of this.tags.values()) t.el.remove();
    this.tags.clear();
    for (const f of this.floats) f.el.remove();
    this.floats = [];
    for (const b of this.badges.values()) b.el.remove();
    this.badges.clear();
    this.caller.clear();
    this.banner?.el.remove();
    this.banner = null;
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

  float(text: string, at: THREE.Vector3, cls = '', max = 1.1) {
    if (this.floats.length > 16) return;
    const el = this.pool.pop() ?? document.createElement('div');
    el.className = `flo ${cls}`;
    el.textContent = text;
    this.root.append(el);
    this.floats.push({ el, at: at.clone(), t: 0, max, half: 0 });
  }

  private speak(view: ShopView, dt: number) {
    this.caller.update(dt);
    const { now } = this.caller;
    if (this.banner && this.banner.line !== now?.line) {
      this.banner.el.remove();
      this.banner = null;
    }
    this.floor = 0;
    if (!now) return;
    if (!this.banner) {
      const el = document.createElement('div');
      el.className = `shoutline ${now.line.cls ?? ''}`;
      el.setAttribute?.('role', 'status');
      const b = document.createElement('b');
      b.textContent = now.line.text;
      el.append(b);
      if (now.line.sub) {
        const i = document.createElement('i');
        i.textContent = now.line.sub;
        el.append(i);
      }
      this.root.append(el);
      this.banner = { el, line: now.line };
    }
    const { el } = this.banner;
    const w = view.wall;
    const wide = el.offsetWidth || 1;
    // 太长就缩一点；还放不下就往门那边借
    const fit = Math.max(0.8, Math.min(1, w.w / wide));
    const half = (wide * fit) / 2 + 6;
    let want = w.x;
    // 老板正走在最里头那条通道上：字让到他另一边去，不压他的帽子和血条
    const far = view.lordAt;
    if (far !== null && Math.abs(want - far) < half + 40) want = far > view.width / 2 ? far - half - 40 : far + half + 40;
    const x = Math.max(half, Math.min(view.width - half, want));
    const pop = 1 + 0.3 * Math.exp(-now.t * 14);
    const left = now.hold - now.t;
    // 贴着墙根往上长：顶上最多顶到街坊小单底下
    const y = Math.max(view.safe.y0 + 12 + (el.offsetHeight || 30), w.y + 6);
    this.floor = y + 20;
    el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%) scale(${(fit * pop).toFixed(3)})`;
    el.style.opacity = left < 0.25 ? Math.max(0, left / 0.25).toFixed(2) : '1';
  }

  update(view: ShopView, dt: number) {
    const box = view.safe;
    this.speak(view, dt);
    for (const t of this.tags.values()) {
      const p = view.project(t.at);
      // 里面那排货架高，牌子别钻到顶栏底下
      t.el.style.transform = `translate(${(t.half ? Math.max(t.half, Math.min(view.width - t.half, p.x)) : p.x).toFixed(1)}px,${Math.max(box.y0 - 8, p.y).toFixed(1)}px) translate(-50%,-50%)`;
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
      const p = 'z' in b.at ? view.project(b.at) : { x: b.at.x, y: b.at.y - 58 };
      const half = b.el.offsetWidth / 2;
      const tx = Math.max(half + 6, Math.min(box.x1 + 28 - half, p.x));
      // 顶上那一行留给街坊小单，墙上在说大字的时候也别压上去：连招牌子往下让
      const ty = Math.max(box.y0 + 28, this.floor, Math.min(box.y1 - 20, p.y));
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
      f.el.style.transform = `translate(${x.toFixed(1)}px,${(Math.max(box.y0, p.y) - k * 30).toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(3)})`;
      f.el.style.opacity = String(k < 0.65 ? 1 : 1 - (k - 0.65) / 0.35);
      return true;
    });
  }
}
