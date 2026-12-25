/** 按键、收钱、补货这些短音效，全部现场合成 */
class Sfx {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  on = true;

  /** 必须在点击事件里调用一次，手机浏览器才放行 */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = 0.32;
        this.out.connect(this.ctx.destination);
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  private tone(freq: number, at: number, len: number, type: OscillatorType = 'triangle', vol = 0.5, slide = 1) {
    const { ctx, out } = this;
    if (!ctx || !out || !this.on || ctx.state !== 'running') return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  }

  tap() {
    this.tone(520, 0, 0.07, 'triangle', 0.3, 1.25);
  }
  place() {
    this.tone(180, 0, 0.14, 'sine', 0.8, 0.55);
    this.tone(660, 0.03, 0.1, 'triangle', 0.3);
  }
  no() {
    this.tone(210, 0, 0.12, 'square', 0.16, 0.7);
  }
  coin(big = false) {
    this.tone(988, 0, 0.07, 'square', 0.12);
    this.tone(1319, 0.06, big ? 0.3 : 0.16, 'square', 0.13);
  }
  private lastHit = 0;
  /** 货递到手上：很轻的一声，密了就少响几下 */
  hit(heavy: boolean) {
    const now = this.ctx?.currentTime ?? 0;
    if (now - this.lastHit < (heavy ? 0.05 : 0.07)) return;
    this.lastHit = now;
    if (heavy) this.tone(150, 0, 0.12, 'sine', 0.42, 0.6);
    else this.tone(620 + Math.random() * 240, 0, 0.05, 'triangle', 0.13, 1.3);
  }
  shout() {
    this.tone(440, 0, 0.09, 'square', 0.16, 1.4);
    this.tone(660, 0.1, 0.16, 'square', 0.16, 1.15);
  }
  /** 大老板进门 */
  alarm() {
    [196, 196, 147].forEach((f, i) => this.tone(f, i * 0.22, 0.3, 'sawtooth', 0.22, 0.92));
  }
  over() {
    [392, 330, 262, 196].forEach((f, i) => this.tone(f, i * 0.17, 0.34, 'triangle', 0.42, 0.95));
  }
  lost() {
    this.tone(330, 0, 0.16, 'triangle', 0.35, 0.8);
    this.tone(247, 0.13, 0.26, 'triangle', 0.35, 0.75);
  }
  upgrade(level: number) {
    const notes = level === 4 ? [523, 659, 784, 1047, 1319, 1568, 2093] : level === 3 ? [523, 659, 784, 1047] : [523, 659, 784];
    notes.forEach((f, i) => this.tone(f, 0.22 + i * 0.075, level === 4 ? 0.5 : 0.28, 'triangle', 0.42));
    this.tone(140, 0, 0.26, 'sine', 0.5, 2.2);
  }
  gold() {
    [784, 988, 1175, 1568, 1976, 2349].forEach((f, i) => this.tone(f, i * 0.06, 0.55, 'triangle', 0.38));
  }
  star(i: number) {
    [659, 784, 1047].slice(0, i + 1).forEach((f, k) => this.tone(f, k * 0.09, 0.4, 'triangle', 0.45));
  }
  /** 扫到小费：n 是连着第几份，越扫音越高 */
  sweep(n: number) {
    this.tone(880 * Math.pow(2, Math.min(24, n) / 24), 0, 0.08, 'triangle', 0.2);
  }
  /** 连着招呼到第 n 位；prize = 到了有奖的一档 */
  streak(n: number, prize: boolean) {
    if (prize) this.star(Math.min(2, n / 16));
  }
  /** 做成一张街坊小单 */
  order() {
    this.star(1);
  }
  /** 货架变身 */
  evolve() {
    this.gold();
  }
  /** 冰雪屋定住一圈人 */
  freeze() {
    this.tone(1568, 0, 0.3, 'sine', 0.2, 0.6);
  }
  /** 接下冒险牌 */
  risk() {
    this.alarm();
  }
  /** 大事件来之前，音乐收一收 */
  hush(seconds: number) {
    void seconds;
  }
  bell() {
    this.tone(1175, 0, 0.5, 'sine', 0.4);
    this.tone(1568, 0.12, 0.7, 'sine', 0.35);
  }
}

export const sfx = new Sfx();
