import type { Rush } from '../game/rush';

/**
 * 自动镜头：算“现在该看哪儿、看多近”，再用阻尼慢慢推过去。
 * 只算数，不碰画面；玩家一碰屏幕就让开。
 */
export interface Look {
  /** 店里的位置（世界坐标） */
  x: number;
  z: number;
  zoom: number;
}

export interface Interest {
  x: number;
  z: number;
  /** 越大越想看 */
  weight: number;
}

/** 玩家自己拖过、缩放过以后，隔多久再接手 */
export const MANUAL_REST = 4;
/** 点货架之后画面先稳住多久，免得第二下点空 */
export const TAP_REST = 0.7;
export const ZOOM_MIN = 1.12;
export const ZOOM_MAX = 1.85;

/** 营业中看哪儿：缺货的货架最要紧，其次是人堆 */
export function aimAt(list: Interest[], half: { x: number; z: number }): Look {
  let w = 0;
  let x = 0;
  let z = 0;
  for (const i of list) {
    w += i.weight;
    x += i.x * i.weight;
    z += i.z * i.weight;
  }
  if (w <= 0) return { x: 0, z: 0, zoom: ZOOM_MIN };
  x /= w;
  z /= w;
  // 要紧的东西散得越开，镜头拉得越远，保证都看得见
  let far = 0;
  for (const i of list) if (i.weight >= 1) far = Math.max(far, Math.abs(i.x - x) / half.x, (Math.abs(i.z - z) / half.z) * 0.9);
  const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, ZOOM_MAX - far * 0.8));
  return { x, z, zoom };
}

/** 营业中此刻最值得看哪儿。at 给出货架中心，不在店里的返回 null */
export function rushLook(r: Rush, board: { cols: number; rows: number }, at: (id: string) => { x: number; z: number } | null): Look {
  const { cols, rows } = board;
  if (r.goldLeft > 0) return { x: 0, z: 0, zoom: 1.08 };
  const list: Interest[] = [{ x: 0, z: 0, weight: 0.3 }];
  let urgent = false;
  for (const s of r.shelves) {
    const need = r.needs(s);
    const weight = s.charged ? 1.8 : need === 'empty' ? 3 : need === 'low' ? 1.2 : 0;
    const p = weight > 0 ? at(s.id) : null;
    if (!p) continue;
    urgent = true;
    list.push({ x: p.x, z: p.z, weight });
  }
  for (const p of r.people) {
    if (p.y >= rows) continue;
    list.push({ x: p.x + 0.5 - cols / 2, z: p.y + 0.5 - rows / 2, weight: p.mood === 'wait' ? 1.4 : p.vip ? 0.9 : 0.2 });
  }
  const look = aimAt(list, { x: cols / 2, z: rows / 2 });
  if (!urgent) look.zoom = Math.min(look.zoom, 1.42);
  return look;
}

/** 阻尼弹簧，带限速：不会猛地一甩 */
export function damp(cur: number, to: number, vel: number, smooth: number, max: number, dt: number): [number, number] {
  const o = 2 / smooth;
  const e = 1 / (1 + o * dt + 0.48 * (o * dt) ** 2 + 0.235 * (o * dt) ** 3);
  const lim = max * smooth;
  const d = Math.max(-lim, Math.min(lim, cur - to));
  const goal = cur - d;
  const tmp = (vel + o * d) * dt;
  let v = (vel - o * tmp) * e;
  let out = goal + (d + tmp) * e;
  if (to - cur > 0 === out > to) {
    out = to;
    v = 0;
  }
  return [out, v];
}

export class Rig {
  on = true;
  cur: Look = { x: 0, z: 0, zoom: 1 };
  private vel: Look = { x: 0, z: 0, zoom: 0 };
  private rest = 0;
  /** 玩家刚自己动过画面，这段时间连特写也不抢 */
  private hands = false;
  private shot: { look: Look; t: number } | null = null;

  /** 玩家在拖、在缩放：镜头让开 */
  manual(seconds = MANUAL_REST) {
    this.rest = Math.max(this.rest, seconds);
    this.hands = true;
    this.shot = null;
    this.vel = { x: 0, z: 0, zoom: 0 };
  }

  /** 点了一下：先稳住画面 */
  tap() {
    this.rest = Math.max(this.rest, TAP_REST);
  }

  /** 特写：升级、金光大促这类值得看一眼的时刻 */
  focus(look: Look, seconds: number) {
    if (this.on && !this.hands) this.shot = { look, t: seconds };
  }

  get busy() {
    return this.shot !== null;
  }

  reset(look: Look) {
    this.cur = { ...look };
    this.vel = { x: 0, z: 0, zoom: 0 };
    this.shot = null;
  }

  /** want 是没有特写时想看的地方；返回 null 表示这一帧别动镜头 */
  update(dt: number, want: Look | null): Look | null {
    if (!this.on) return null;
    let to = want;
    let smooth = 1.15;
    let speed = 1.8;
    if (this.shot) {
      to = this.shot.look;
      smooth = 0.32;
      speed = 14;
      this.shot.t -= dt;
      if (this.shot.t <= 0) this.shot = null;
    } else if (this.rest > 0) {
      this.rest -= dt;
      if (this.rest <= 0) this.hands = false;
      this.vel = { x: this.vel.x * 0.8, z: this.vel.z * 0.8, zoom: this.vel.zoom * 0.8 };
      return null;
    }
    if (!to) return null;
    [this.cur.x, this.vel.x] = damp(this.cur.x, to.x, this.vel.x, smooth, speed, dt);
    [this.cur.z, this.vel.z] = damp(this.cur.z, to.z, this.vel.z, smooth, speed, dt);
    [this.cur.zoom, this.vel.zoom] = damp(this.cur.zoom, to.zoom, this.vel.zoom, smooth * 1.2, speed * 0.25, dt);
    return this.cur;
  }
}
