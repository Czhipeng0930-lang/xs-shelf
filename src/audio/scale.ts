/** 音阶与和弦：音乐和音效共用一套音高，谁也不会跑调 */

const PC: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };
/** 大调五声：任何一格跟同调的和弦都合得来 */
const PENTA = [0, 2, 4, 7, 9];

export interface Scale {
  /** 主音，落在 58~69 之间 */
  root: number;
}

/** 某个大调的五声音阶；小调曲子用它的关系大调，音是同样五个 */
export function scaleOf(major: string): Scale {
  const pc = PC[major];
  return { root: pc < 10 ? 60 + pc : 48 + pc };
}

/** 五声音阶的第 i 级（可以是负数），五级一个八度 */
export function step(s: Scale, i: number): number {
  const oct = Math.floor(i / 5);
  return s.root + oct * 12 + PENTA[i - oct * 5];
}

export function inScale(s: Scale, midi: number): boolean {
  return PENTA.includes((((midi - s.root) % 12) + 12) % 12);
}

/** 一直往上爬，到顶退半圈接着爬：0..top，然后在最高的一个八度里循环 */
export function climb(n: number, top = 10): number {
  const i = Math.max(0, Math.floor(n) - 1);
  return i <= top ? i : top - 4 + ((i - top - 1) % 5);
}

/** "Bb4" → 70 */
export function midiOf(name: string): number {
  const m = /^([A-G][b#]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`音名写错了：${name}`);
  return PC[m[1]] + 12 * (Number(m[2]) + 1);
}

export function freqOf(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const SHAPES: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  6: [0, 4, 7, 9],
  7: [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
};

export interface Chord {
  root: number;
  tones: number[];
}

export function chordOf(name: string): Chord {
  const m = /^([A-G][b#]?)(.*)$/.exec(name);
  const shape = m && SHAPES[m[2]];
  if (!m || !shape) throw new Error(`和弦写错了：${name}`);
  return { root: PC[m[1]], tones: shape.map((x) => (PC[m[1]] + x) % 12) };
}

/** 把和弦音从 floor 往上一个个摆好，第 i 个是多高 */
export function voicing(c: Chord, floor: number, i: number): number {
  const up = c.tones.map((pc) => floor + ((pc - (floor % 12) + 12) % 12)).sort((a, b) => a - b);
  const n = up.length;
  return up[i % n] + 12 * Math.floor(i / n);
}
