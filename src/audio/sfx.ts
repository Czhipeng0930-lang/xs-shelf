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
  /** 连击越高，音越高 */
  restock(combo: number) {
    const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const n = 392 * Math.pow(2, scale[Math.min(combo, 10)] / 12);
    this.tone(n, 0, 0.13, 'triangle', 0.55);
    this.tone(n * 1.5, 0.05, 0.16, 'triangle', 0.35);
  }
  save() {
    [659, 988, 1319].forEach((f, i) => this.tone(f, i * 0.05, 0.22, 'triangle', 0.45));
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
  /** 推车大客户进门 */
  cart() {
    [523, 659, 523, 784].forEach((f, i) => this.tone(f, i * 0.1, 0.16, 'triangle', 0.42));
  }
  shutter() {
    this.tone(1800, 0, 0.03, 'square', 0.2);
    this.tone(900, 0.07, 0.05, 'square', 0.2);
  }
  bell() {
    this.tone(1175, 0, 0.5, 'sine', 0.4);
    this.tone(1568, 0.12, 0.7, 'sine', 0.35);
  }
}

export const sfx = new Sfx();
