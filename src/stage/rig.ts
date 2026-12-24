/** 自动镜头：平时看全店，要紧的时候凑近看一眼，再自己退回来。只算数，不碰画面 */
export interface Look {
  x: number;
  z: number;
  zoom: number;
}

export const HOME: Look = { x: 0, z: 0, zoom: 1 };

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

/** 战况往哪边挤，镜头就往哪边靠一点；整间店始终在画面里 */
export function lean(guests: { x: number; z: number; k: number }[]): Look {
  let w = 0.6;
  let x = 0;
  let z = 0;
  for (const g of guests) {
    // k 是走完了几成：越靠近门口越要紧
    const v = 0.15 + g.k * g.k * 1.6;
    w += v;
    x += g.x * v;
    z += g.z * v;
  }
  return { x: (x / w) * 0.45, z: (z / w) * 0.45, zoom: 1.03 };
}

export class Rig {
  cur: Look = { ...HOME };
  private vel: Look = { x: 0, z: 0, zoom: 0 };
  private shot: { look: Look; t: number } | null = null;
  /** 手指按着的时候画面不许动，不然放不准 */
  still = false;

  focus(look: Look, seconds: number) {
    if (!this.still) this.shot = { look, t: seconds };
  }

  get busy() {
    return this.shot !== null;
  }

  reset() {
    this.cur = { ...HOME };
    this.vel = { x: 0, z: 0, zoom: 0 };
    this.shot = null;
  }

  update(dt: number, want: Look): Look {
    if (this.still) {
      this.shot = null;
      this.vel = { x: 0, z: 0, zoom: 0 };
      return this.cur;
    }
    let to = want;
    let smooth = 1.5;
    let speed = 1.2;
    if (this.shot) {
      to = this.shot.look;
      smooth = 0.32;
      speed = 14;
      this.shot.t -= dt;
      if (this.shot.t <= 0) this.shot = null;
    } else if (this.cur.zoom > 1.15) {
      smooth = 0.45;
      speed = 9;
    }
    [this.cur.x, this.vel.x] = damp(this.cur.x, to.x, this.vel.x, smooth, speed, dt);
    [this.cur.z, this.vel.z] = damp(this.cur.z, to.z, this.vel.z, smooth, speed, dt);
    [this.cur.zoom, this.vel.zoom] = damp(this.cur.zoom, to.zoom, this.vel.zoom, smooth, speed * 0.4, dt);
    return this.cur;
  }
}
