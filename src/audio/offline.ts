/** 不用浏览器也能把声音算出来：测试和量响度用，正式包里不会带上 */
import { barNotes, barTime, type Track } from './score';
import { limit, MIX } from './engine';
import { RATE, RELEASE, sampleFor, type Note } from './voices';

/** 把一堆音符混成一条波形（波形、快慢、收尾都跟真机一样） */
export function mix(notes: Note[], seconds: number): Float32Array {
  const out = new Float32Array(Math.ceil(seconds * RATE));
  for (const n of notes) {
    const s = sampleFor(n.inst, n.midi);
    const x = s.make();
    const rate = s.rate * Math.pow(2, (n.cents ?? 0) / 1200);
    const from = Math.round(n.at * RATE);
    const hold = n.len === undefined ? Infinity : n.len * RATE;
    for (let i = 0; from + i < out.length; i++) {
      const p = i * rate;
      const k = Math.floor(p);
      if (k + 1 >= x.length) break;
      let v = (x[k] + (x[k + 1] - x[k]) * (p - k)) * n.vol;
      if (i > hold) {
        const u = 1 - (i - hold) / (RELEASE * RATE);
        if (u <= 0) break;
        v *= u;
      }
      if (from + i >= 0) out[from + i] += v;
    }
  }
  return out;
}

/** 从头放 seconds 秒 */
export function trackNotes(t: Track, seconds: number): Note[] {
  const len = barTime(t);
  const out: Note[] = [];
  for (let b = 0; b * len < seconds; b++) for (const n of barNotes(t, b)) out.push({ ...n, at: n.at + b * len });
  return out;
}

/** 总线：压缩（按网页标准的算法近似，自动补的音量已经除掉）→ 封顶 */
export function master(x: Float32Array, compress = true): Float32Array {
  const { threshold: T, knee: K, ratio: R, attack, release } = MIX.comp;
  const up = Math.exp(-1 / (attack * RATE));
  const down = Math.exp(-1 / (release * RATE));
  const y = new Float32Array(x.length);
  let cut = 0;
  for (let i = 0; i < x.length; i++) {
    let g = 1;
    if (compress) {
      const db = 20 * Math.log10(Math.abs(x[i]) + 1e-9);
      const over = db - T;
      const want = over <= 0 ? 0 : over < K ? ((1 - 1 / R) * over * over) / (2 * K) : (1 - 1 / R) * (over - K / 2);
      const c = want > cut ? up : down;
      cut = want + (cut - want) * c;
      g = Math.pow(10, -cut / 20);
    }
    y[i] = limit(x[i] * g * MIX.drive);
  }
  return y;
}

export const db = (v: number) => 20 * Math.log10(Math.max(1e-9, v));
export const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / Math.max(1, x.length));

/** 在 lo~hi 之间找最响的那个频率 */
export function pitchOf(x: Float32Array, lo: number, hi: number, from = 0, len = 8192): number {
  const n = Math.min(len, x.length - from);
  const power = (f: number) => {
    const w = (2 * Math.PI * f) / RATE;
    const c = 2 * Math.cos(w);
    let a = 0;
    let b = 0;
    for (let i = 0; i < n; i++) {
      const win = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
      const t = x[from + i] * win + c * a - b;
      b = a;
      a = t;
    }
    return a * a + b * b - c * a * b;
  };
  let best = lo;
  let most = -1;
  for (let f = lo; f <= hi; f *= Math.pow(2, 1 / 48)) {
    const p = power(f);
    if (p > most) [most, best] = [p, f];
  }
  for (let r = 1 / 48; r > 1 / 4800; r /= 2) {
    for (const f of [best * Math.pow(2, r / 2), best * Math.pow(2, -r / 2)]) {
      const p = power(f);
      if (p > most) [most, best] = [p, f];
    }
  }
  return best;
}
