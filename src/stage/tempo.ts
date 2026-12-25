/** 规则每次只走这么一步，快机慢机结果一样 */
export const STEP = 1 / 60;

/** 把每帧的零碎时间攒起来，够一步走一步。speed 2 就是走两倍的步数 */
export class Stepper {
  private acc = 0;

  take(dt: number, speed = 1): number {
    this.acc += dt * speed;
    const n = Math.floor(this.acc / STEP + 1e-6);
    this.acc = Math.max(0, this.acc - n * STEP);
    // 卡了一大下就别追了，追起来更卡
    return Math.min(n, 8 * speed);
  }

  /** 还没走的零头，画面拿去往前补一点 */
  get lead() {
    return this.acc;
  }
}

/** 时间快慢：合成顿一下、大场面慢半拍。同一时刻只有一个大场面 */
export class Tempo {
  /** 系统开了“减少动态效果”：时间一直照常走 */
  calm = false;
  private stop = 0;
  private slowT = 0;
  private len = 1;
  private depth = 1;
  private bigT = 0;
  private waitT = 0;

  /** 生意停几拍、画面照走：变身的时候用 */
  wait(seconds: number) {
    if (!this.calm) this.waitT = seconds;
  }

  get held() {
    return this.waitT > 0;
  }

  /** 顿一下 */
  hit(seconds: number) {
    if (!this.calm) this.stop = Math.max(this.stop, seconds);
  }

  /** 慢动作：先慢到 depth 倍，最后三分之一慢慢回到平常 */
  slow(seconds: number, depth: number) {
    if (this.calm) return;
    this.slowT = this.len = seconds;
    this.depth = depth;
  }

  /** 要放大场面先来排队：有别的正在放就不给，force 是一定要放的（变身） */
  grab(seconds: number, force = false): boolean {
    if (this.bigT > 0 && !force) return false;
    this.bigT = seconds;
    return true;
  }

  reset() {
    this.stop = this.slowT = this.bigT = this.waitT = 0;
  }

  /** 真实过了 real 秒，这一帧时间走几倍 */
  rate(real: number): number {
    this.bigT = Math.max(0, this.bigT - real);
    this.waitT = Math.max(0, this.waitT - real);
    if (this.stop > 0) {
      this.stop -= real;
      return 0.02;
    }
    if (this.slowT <= 0) return 1;
    const left = this.slowT / this.len;
    this.slowT -= real;
    return left > 0.34 ? this.depth : this.depth + (1 - this.depth) * (1 - left / 0.34);
  }
}

/**
 * 跑不动时一档一档省画质。降了没用（锁帧的手机、省电模式）就退回去，以后不再降。
 * feed 每秒喂一次帧率，返回现在该用第几档。
 */
export class Governor {
  level = 0;
  locked = false;
  private bad = 0;
  private wait = 0;
  private seen: number[] = [];
  private before = 0;

  constructor(private readonly max: number) {}

  feed(fps: number): number {
    if (this.locked) return this.level;
    if (this.wait > 0) {
      // 刚降完，看三秒到底有没有变快；头一秒在重建画面，不算
      this.wait--;
      if (this.wait < 3) this.seen.push(fps);
      if (this.wait === 0 && this.seen.reduce((a, b) => a + b, 0) / this.seen.length < this.before * 1.1) {
        this.level--;
        this.locked = true;
      }
      return this.level;
    }
    const slow = fps < 28 ? 2 : fps < 48 ? 1 : 0;
    this.bad = slow ? this.bad + slow : 0;
    if (this.bad < 3 || this.level >= this.max) return this.level;
    this.bad = 0;
    this.before = fps;
    this.seen = [];
    this.wait = 4;
    this.level++;
    return this.level;
  }

  /** 切到后台时的帧率不算数 */
  skip() {
    this.bad = 0;
  }
}
