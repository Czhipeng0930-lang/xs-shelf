/**
 * 乐器：每件都是纯函数，音高进、波形出。
 * 手机上把算好的波形存着反复放，比现场开一堆振荡器省得多；
 * 测试里用的是同一份波形，量出来的响度就是真机上的响度。
 */
import { freqOf } from './scale';

export const RATE = 32000;

interface Tone {
  /** [倍数, 音量, 中央 C 上衰减到千分之一要几秒] */
  partials: [number, number, number][];
  /** 每高一个八度，衰减时间乘多少 */
  shrink: number;
  /** 起音几毫秒 */
  attack: number;
  /** 敲下去那一下的沙沙声 */
  tick?: { amp: number; time: number; bright: number };
  /** 长音：不自己衰减，由 len 收尾 */
  hold?: boolean;
  vibrato?: number;
  /** 两条弦差几音分，声音厚一点 */
  chorus?: number;
  /** 滑音：开头是最终音高的几倍，多少秒滑到位 */
  slide?: [number, number];
  /** 店里的回声 */
  room?: number;
  max: number;
}

const TONES = {
  marimba: { partials: [[1, 1, 0.95], [3.98, 0.2, 0.28], [9.6, 0.05, 0.09]], shrink: 0.72, attack: 2.5, tick: { amp: 0.05, time: 0.012, bright: 0.35 }, room: 0.16, max: 1.4 },
  kalimba: { partials: [[1, 1, 1.1], [2, 0.12, 0.6], [5.9, 0.07, 0.14]], shrink: 0.7, attack: 2, tick: { amp: 0.06, time: 0.008, bright: 0.5 }, room: 0.18, max: 1.5 },
  vibes: { partials: [[1, 1, 2.4], [4, 0.15, 0.7], [10, 0.025, 0.14]], shrink: 0.75, attack: 3, room: 0.2, max: 2 },
  box: { partials: [[1, 1, 1.4], [2, 0.16, 0.8], [3.01, 0.1, 0.45], [6.2, 0.05, 0.12]], shrink: 0.72, attack: 1.8, room: 0.2, max: 1.6 },
  glass: { partials: [[1, 1, 1.2], [2.76, 0.25, 0.5], [5.4, 0.08, 0.2]], shrink: 0.72, attack: 2, room: 0.25, max: 1.5 },
  piano: { partials: [[1, 1, 2.2], [2, 0.42, 1.5], [3, 0.2, 1.1], [4, 0.1, 0.8], [5, 0.05, 0.6], [6, 0.03, 0.4]], shrink: 0.68, attack: 5, tick: { amp: 0.03, time: 0.02, bright: 0.12 }, chorus: 2.5, room: 0.14, max: 2 },
  pizz: { partials: [[1, 1, 0.5], [2, 0.5, 0.3], [3, 0.25, 0.2], [4, 0.12, 0.14], [5, 0.06, 0.1]], shrink: 0.75, attack: 2.5, tick: { amp: 0.04, time: 0.01, bright: 0.25 }, room: 0.2, max: 0.8 },
  bass: { partials: [[1, 1, 1.9], [2, 0.6, 1.4], [3, 0.34, 0.9], [4, 0.16, 0.6], [5, 0.07, 0.4]], shrink: 0.75, attack: 5, max: 1.6 },
  tuba: { partials: [[1, 1, 0], [2, 0.75, 0], [3, 0.5, 0], [4, 0.27, 0], [5, 0.14, 0], [6, 0.07, 0]], shrink: 1, attack: 22, hold: true, slide: [0.975, 0.05], max: 1.5 },
  reed: { partials: [[1, 1, 0], [2, 0.18, 0], [3, 0.5, 0], [5, 0.2, 0], [7, 0.07, 0]], shrink: 1, attack: 16, hold: true, vibrato: 7, slide: [0.98, 0.04], room: 0.15, max: 2 },
  flute: { partials: [[1, 1, 0], [2, 0.14, 0], [3, 0.06, 0]], shrink: 1, attack: 38, hold: true, vibrato: 11, tick: { amp: 0.03, time: 0.05, bright: 0.3 }, room: 0.2, max: 2.6 },
  pad: { partials: [[1, 1, 0], [2, 0.3, 0], [3, 0.12, 0], [4, 0.05, 0]], shrink: 1, attack: 420, hold: true, chorus: 9, max: 4 },
  drop: { partials: [[1, 1, 0.24]], shrink: 0.8, attack: 3, slide: [0.62, 0.045], max: 0.3 },
  wood: { partials: [[1, 1, 0.16], [2.6, 0.35, 0.08]], shrink: 0.85, attack: 1.6, max: 0.25 },
} satisfies Record<string, Tone>;

/** 打击：不分音高 */
const DRUMS = ['kick', 'tom', 'thud', 'brush', 'shaker', 'rim', 'clap', 'poof', 'swell', 'crash'] as const;

export type ToneId = keyof typeof TONES;
export type DrumId = (typeof DRUMS)[number];
export type Inst = ToneId | DrumId;
export const isDrum = (i: Inst): i is DrumId => (DRUMS as readonly string[]).includes(i);
export const TONE_IDS = Object.keys(TONES) as ToneId[];
export const DRUM_IDS = DRUMS;

/** 每次一样的假随机，波形可以复查 */
function noise(seed: number) {
  let s = (seed * 2654435761 + 1) >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 2147483648 - 1;
  };
}

/** 头尾收到零（不然会有"啪"的一声），再把最响处拉到 1 */
function finish(x: Float32Array, fadeOut = 0.03): Float32Array {
  // 先去掉直流
  let dc = 0;
  for (const v of x) dc += v;
  dc /= x.length;
  const n = Math.min(x.length, Math.round(fadeOut * RATE));
  const head = Math.round(0.0008 * RATE);
  let peak = 1e-9;
  for (let i = 0; i < x.length; i++) {
    let v = x[i] - dc;
    if (i < head) v *= i / head;
    const left = x.length - 1 - i;
    if (left < n) v *= 0.5 - 0.5 * Math.cos((Math.PI * left) / n);
    x[i] = v;
    peak = Math.max(peak, Math.abs(v));
  }
  for (let i = 0; i < x.length; i++) x[i] /= peak;
  return x;
}

const TAPS: [number, number][] = [[0.019, 0.8], [0.031, -0.62], [0.047, 0.5], [0.068, -0.38], [0.089, 0.28], [0.113, -0.2]];

function room(x: Float32Array, wet: number): Float32Array {
  const y = new Float32Array(x.length + Math.round(0.115 * RATE));
  y.set(x);
  for (const [at, g] of TAPS) {
    const d = Math.round(at * RATE);
    // 回声闷一点
    let low = 0;
    for (let i = 0; i < x.length; i++) {
      low += (x[i] - low) * 0.45;
      y[i + d] += low * g * wet;
    }
  }
  return y;
}

function renderTone(id: ToneId, midi: number): Float32Array {
  const t: Tone = TONES[id];
  const f0 = freqOf(midi);
  const shrink = Math.pow(t.shrink, (midi - 60) / 12);
  const life = t.hold ? t.max : Math.min(t.max, Math.max(...t.partials.map((p) => p[2])) * shrink);
  const n = Math.round(life * RATE);
  const x = new Float32Array(n);
  const attack = (t.attack / 1000) * RATE;
  const voices = t.chorus ? [-t.chorus, t.chorus] : [0];
  t.partials.forEach(([ratio, amp, decay], k) => {
    const f = f0 * ratio;
    if (f > RATE * 0.42) return;
    const fall = t.hold ? 1 : Math.exp(-6.9 / (decay * shrink * RATE));
    voices.forEach((cents, v) => {
      const phase = v * 0.9 * (k + 1);
      const w = (2 * Math.PI * f * Math.pow(2, cents / 1200)) / RATE;
      let a = amp / voices.length;
      // 用旋转代替一个个算正弦，快好几倍；滑音和颤音每 32 个采样调一次
      let re = Math.cos(phase);
      let im = Math.sin(phase);
      let cw = Math.cos(w);
      let sw = Math.sin(w);
      const moving = t.slide || t.vibrato;
      for (let i = 0; i < n; i++) {
        if (moving && i % 32 === 0) {
          let bend = 1;
          if (t.slide && i < t.slide[1] * RATE) {
            const u = i / (t.slide[1] * RATE);
            bend = t.slide[0] + (1 - t.slide[0]) * (u * (2 - u));
          }
          if (t.vibrato && i > 0.2 * RATE) bend *= 1 + Math.min(1, (i / RATE - 0.2) * 4) * (t.vibrato / 1731) * Math.sin((2 * Math.PI * 5.1 * i) / RATE);
          cw = Math.cos(w * bend);
          sw = Math.sin(w * bend);
        }
        const r = re * cw - im * sw;
        im = re * sw + im * cw;
        re = r;
        x[i] += im * a;
        a *= fall;
      }
    });
  });
  if (t.tick) {
    const r = noise(midi + 7);
    const fall = Math.exp(-6.9 / (t.tick.time * 3 * RATE));
    let a = t.tick.amp * 3;
    let low = 0;
    for (let i = 0; i < n && a > 1e-4; i++) {
      low += (r() - low) * t.tick.bright;
      x[i] += low * a;
      a *= fall;
    }
  }
  for (let i = 0; i < Math.min(n, attack); i++) x[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / attack);
  return finish(t.room ? room(x, t.room) : x, t.hold ? 0.12 : 0.04);
}

/** 一段噪声：lo~hi 之间，快起、慢收 */
function hiss(sec: number, lo: number, hi: number, attack: number, decay: number, seed: number, curve = 1): Float32Array {
  const n = Math.round(sec * RATE);
  const x = new Float32Array(n);
  const r = noise(seed);
  const a = 1 - Math.exp((-2 * Math.PI * hi) / RATE);
  const b = 1 - Math.exp((-2 * Math.PI * lo) / RATE);
  let l1 = 0;
  let l2 = 0;
  let h = 0;
  for (let i = 0; i < n; i++) {
    l1 += (r() - l1) * a;
    l2 += (l1 - l2) * a;
    h += (l2 - h) * b;
    const t = i / RATE;
    const env = t < attack ? Math.pow(t / attack, curve) : Math.exp((-6.9 * (t - attack)) / decay);
    x[i] = (l2 - h) * env;
  }
  return finish(x, 0.02);
}

/** 皮鼓：音高往下掉的正弦 */
function skin(sec: number, from: number, to: number, drop: number, decay: number, body = 0): Float32Array {
  const n = Math.round(sec * RATE);
  const x = new Float32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    p += (2 * Math.PI * (to + (from - to) * Math.exp(-t / drop))) / RATE;
    x[i] = (Math.sin(p) + body * Math.sin(2 * p) + body * 0.5 * Math.sin(3 * p)) * Math.exp((-6.9 * t) / decay) * Math.min(1, t / 0.003);
  }
  return finish(x);
}

function add(a: Float32Array, b: Float32Array, g: number, at = 0): Float32Array {
  const d = Math.round(at * RATE);
  const y = new Float32Array(Math.max(a.length, b.length + d));
  y.set(a);
  for (let i = 0; i < b.length; i++) y[i + d] += b[i] * g;
  return finish(y, 0.01);
}

function renderDrum(id: DrumId): Float32Array {
  switch (id) {
    case 'kick':
      return add(skin(0.24, 150, 58, 0.03, 0.24, 0.25), hiss(0.02, 300, 1800, 0.002, 0.015, 3), 0.1);
    case 'tom':
      return skin(0.5, 190, 98, 0.05, 0.5, 0.4);
    case 'thud':
      return add(skin(0.22, 230, 105, 0.03, 0.2, 0.35), hiss(0.06, 500, 2000, 0.002, 0.055, 5), 0.4);
    case 'brush':
      return hiss(0.2, 900, 4200, 0.012, 0.17, 11);
    case 'shaker':
      return hiss(0.09, 3200, 8000, 0.018, 0.06, 13);
    case 'rim':
      return add(renderTone('wood', 84), hiss(0.02, 1200, 4500, 0.0015, 0.014, 17), 0.15);
    case 'clap':
      return add(add(hiss(0.05, 700, 2800, 0.002, 0.03, 19), hiss(0.05, 700, 2800, 0.002, 0.03, 23), 0.8, 0.013), hiss(0.18, 700, 2600, 0.002, 0.14, 29), 0.9, 0.027);
    case 'poof':
      return add(hiss(0.2, 500, 2200, 0.006, 0.16, 31), skin(0.2, 190, 110, 0.04, 0.16), 0.45);
    case 'swell':
      return hiss(1.3, 1600, 6500, 0.95, 0.32, 37, 2.2);
    case 'crash':
      return hiss(1.5, 2200, 7500, 0.004, 1.5, 41);
  }
}

const ROOT_EVERY = 3;
const cache = new Map<string, Float32Array>();

/** 相近的几个音共用一份波形，放的时候快一点慢一点 */
export function sampleFor(inst: Inst, midi: number): { key: string; rate: number; make: () => Float32Array } {
  const root = isDrum(inst) ? 0 : Math.round(midi / ROOT_EVERY) * ROOT_EVERY;
  const key = `${inst}${root}`;
  return {
    key,
    rate: isDrum(inst) ? 1 : Math.pow(2, (midi - root) / 12),
    make: () => {
      let x = cache.get(key);
      if (!x) {
        x = isDrum(inst) ? renderDrum(inst) : renderTone(inst, root);
        cache.set(key, x);
      }
      return x;
    },
  };
}

/** 真机上波形已经拷进音频缓冲，这份可以扔了 */
export function forget(key: string) {
  cache.delete(key);
}

/** 一个音符。at 是离起点几秒，len 到了就轻轻收住 */
export interface Note {
  inst: Inst;
  midi: number;
  at: number;
  vol: number;
  len?: number;
  /** 微微偏一点，密集的声音不死板 */
  cents?: number;
}

/** 收音要多久 */
export const RELEASE = 0.09;
