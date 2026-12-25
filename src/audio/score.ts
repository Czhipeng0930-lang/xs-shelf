/** 乐谱：一段段写好的旋律、和弦和节奏，按小节摊成音符 */
import { chordOf, midiOf, scaleOf, voicing, type Chord, type Scale } from './scale';
import type { DrumId, Inst, Note } from './voices';

/** 一小节 16 格 */
export const GRID = 16;

export interface Part {
  inst: Inst;
  vol: number;
  /** 每小节一条花样，轮着用。数字 = 和弦第几个音，x = 前三个音一起，. = 空 */
  bars: string[];
  /** 从哪个音高往上摆 */
  floor: number;
  /** 收音前响几格；不写就让它自己散 */
  len?: number;
}

export interface Lead {
  inst: Inst;
  vol: number;
  /** 高低八度 */
  shift?: number;
  /** 长音乐器按音符长度收 */
  hold?: boolean;
}

/** 鼓：x 重 o 中 - 轻 . 空 */
export type Beat = Partial<Record<DrumId, string>>;

export interface Section {
  /** 每小节一个或两个和弦，空格隔开 */
  chords: string[];
  /** 旋律，每小节一条："C5/4 -/4 ..."，斜杠后是占几格 */
  tune: string[];
  lead: Lead;
  /** 高八度或低三度地跟着旋律的第二件乐器 */
  double?: Lead;
  parts: Part[];
  bass: { inst: Inst; vol: number; bars: string[]; len?: number };
  beat: Beat;
  /** 最后一小节的过门 */
  fill?: Beat;
}

export interface Track {
  id: string;
  name: string;
  bpm: number;
  /** 跟它合得来的大调；音效按这个音阶唱 */
  key: string;
  /** 反拍晚一点点，0~0.3 */
  swing?: number;
  gain: number;
  /** 只在开头放一次 */
  intro?: Section[];
  loop: Section[];
  /** 换到这首时，等上一首走到第几拍的整数倍再进 */
  snap: number;
}

export interface Placed {
  midi: number;
  at: number;
  len: number;
}

export function parseBar(bar: string): Placed[] {
  let at = 0;
  const out: Placed[] = [];
  for (const w of bar.trim().split(/\s+/)) {
    const [name, n] = w.split('/');
    const len = Number(n);
    if (!(len > 0)) throw new Error(`拍子写错了：${w}`);
    if (name !== '-') out.push({ midi: midiOf(name), at, len });
    at += len;
  }
  if (at !== GRID) throw new Error(`这一小节不是 ${GRID} 格：${bar}`);
  return out;
}

export const barTime = (t: Track) => 240 / t.bpm;
export const trackScale = (t: Track): Scale => scaleOf(t.key);
const barsIn = (list: Section[] = []) => list.reduce((n, s) => n + s.chords.length, 0);
/** 听多久才会听到一模一样的 */
export const loopTime = (t: Track) => barsIn(t.loop) * barTime(t);
export const introTime = (t: Track) => barsIn(t.intro) * barTime(t);

const LOUD: Record<string, number> = { x: 1, o: 0.62, '-': 0.34 };

/** 手感：每次力度差一点点，但第几小节的第几格永远一样 */
function touch(a: number, b: number) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function locate(t: Track, bar: number): { s: Section; i: number } {
  let i = bar;
  for (const s of t.intro ?? []) {
    if (i < s.chords.length) return { s, i };
    i -= s.chords.length;
  }
  i %= barsIn(t.loop);
  for (const s of t.loop) {
    if (i < s.chords.length) return { s, i };
    i -= s.chords.length;
  }
  throw new Error('空曲子');
}

/** 第 bar 小节的全部音符，时间从小节头算起 */
export function barNotes(t: Track, bar: number): Note[] {
  const { s, i } = locate(t, bar);
  const unit = barTime(t) / GRID;
  const when = (g: number) => {
    const base = Math.floor(g);
    // 摇摆只挪每拍的后半拍
    return (g + (base % 4 === 2 ? (t.swing ?? 0) * 2 : base % 4 === 3 ? (t.swing ?? 0) : 0)) * unit;
  };
  const out: Note[] = [];
  const put = (inst: Inst, midi: number, g: number, vol: number, len?: number) => {
    const v = vol * t.gain * (0.88 + 0.24 * touch(bar + midi, g));
    out.push({ inst, midi, at: when(g), vol: v, len: len === undefined ? undefined : len * unit });
  };
  const chords: Chord[] = s.chords[i].split(' ').map(chordOf);
  const chordAt = (g: number) => chords[Math.floor((g * chords.length) / GRID)];

  for (const n of parseBar(s.tune[i])) {
    // 整拍上的音唱重一点
    const accent = n.at % 8 === 0 ? 1.08 : n.at % 4 === 0 ? 1 : 0.88;
    for (const l of [s.lead, s.double]) {
      if (l) put(l.inst, n.midi + (l.shift ?? 0), n.at, l.vol * accent, l.hold ? n.len * 0.92 : undefined);
    }
  }
  for (const p of s.parts) {
    const row = p.bars[i % p.bars.length];
    for (let g = 0; g < GRID; g++) {
      const c = row[g];
      if (c === '.') continue;
      const picks = c === 'x' ? [0, 1, 2] : [Number(c)];
      for (const k of picks) put(p.inst, voicing(chordAt(g), p.floor, k), g, p.vol, p.len);
    }
  }
  const row = s.bass.bars[i % s.bass.bars.length];
  for (let g = 0; g < GRID; g++) {
    const c = row[g];
    if (c === '.') continue;
    const root = 36 + ((chordAt(g).root - 36) % 12 + 12) % 12;
    // 根音太低手机听不见，往上抬
    const low = root < 40 ? root + 12 : root;
    const m = c === 'R' ? low : c === '5' ? (low + 7 > 52 ? low - 5 : low + 7) : low + 12;
    put(s.bass.inst, m, g, s.bass.vol, s.bass.len);
  }
  const beat = s.fill && i === s.chords.length - 1 ? { ...s.beat, ...s.fill } : s.beat;
  for (const [inst, line] of Object.entries(beat) as [DrumId, string][]) {
    for (let g = 0; g < GRID; g++) {
      const v = LOUD[line[g]];
      if (v) put(inst, 0, g, v * DRUM_VOL[inst]);
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

const DRUM_VOL: Record<DrumId, number> = { kick: 0.34, tom: 0.3, thud: 0.3, brush: 0.12, shaker: 0.05, rim: 0.09, clap: 0.12, poof: 0.12, swell: 0.1, crash: 0.1 };
