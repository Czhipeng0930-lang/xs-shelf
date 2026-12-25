/**
 * 一套声音设备，音乐和音效共用：
 *   音乐 → 让路 → 静场 ┐
 *   音效 ───────────────┴→ 压缩 → 封顶 → 总开关 → 喇叭
 */
import { allEffects, type Effect } from './effects';
import type { Scale } from './scale';
import { barNotes, barTime, trackScale, type Track } from './score';
import { TRACKS } from './tracks';
import { forget, RATE, RELEASE, sampleFor, type Note } from './voices';

export const MIX = {
  music: 0.8,
  fx: 1,
  /** 音效最多同时响几个 */
  voices: 24,
  /** 提前排多远：主线程卡一下，音乐也不断 */
  ahead: 0.32,
  tick: 80,
  comp: { threshold: -16, knee: 10, ratio: 3, attack: 0.004, release: 0.16 },
  /** 压完再抬一点，手机喇叭才够响 */
  drive: 1.25,
  /** 封顶前先缩小几倍，曲线才装得下更响的输入 */
  room: 0.25,
  soft: 0.6,
  ceil: 0.88,
};

/** 压缩器自己会补一点音量（标准里写死的算法），这里除回去 */
export function makeup(): number {
  const { threshold, knee, ratio } = MIX.comp;
  const atZero = threshold + knee / 2 + (-threshold - knee / 2) / ratio;
  return Math.pow(10, (-atZero * 0.6) / 20);
}

/** 封顶：0.6 以下原样过，再响就慢慢压到 0.88（−1.1 分贝）为止 */
export function limit(v: number): number {
  const a = Math.abs(v);
  if (a <= MIX.soft) return v;
  const span = MIX.ceil - MIX.soft;
  return Math.sign(v) * (MIX.soft + span * Math.tanh((a - MIX.soft) / span));
}

interface Voice {
  start: number;
  end: number;
  prio: number;
  /** 第几个音效里的 */
  batch: number;
  gain: GainNode;
  src: AudioBufferSourceNode;
}

interface Deck {
  track: Track;
  gain: GainNode;
  bar: number;
  /** 下一小节几点开始 */
  next: number;
  /** 这首从几点开始 */
  from: number;
  queue: { at: number; n: Note }[];
  /** 换歌了：到点以后不再排新音 */
  until: number;
}

type Ctor = typeof AudioContext;
function contextClass(): Ctor | undefined {
  if (typeof window === 'undefined') return undefined;
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
}

export class Engine {
  private ctx: AudioContext | null = null;
  private out!: GainNode;
  private fxBus!: GainNode;
  private musicBus!: GainNode;
  private duckGain!: GainNode;
  private hushGain!: GainNode;
  private buffers = new Map<string, AudioBuffer>();
  private voices: Voice[] = [];
  private decks: Deck[] = [];
  private want: Track | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private muted = false;
  private hidden = false;
  private touchedAt = -1e9;
  private seenTime = -1;
  private duckTill = 0;
  private duckTo = 1;
  private clearTill = 0;
  private batch = 0;
  /** 还没预先算好的乐段，一次拿一段 */
  private warm: (() => Note[])[] = [];
  private pending: Note[] = [];

  get state(): string {
    return this.ctx?.state ?? 'none';
  }

  get playing(): string | null {
    return this.decks.at(-1)?.track.id ?? null;
  }

  get now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  /** 正在响的音效有几个 */
  get busy(): number {
    return this.active(this.now);
  }

  /** 耳朵里这首曲子的音阶；换歌还没换过去时仍按旧的 */
  get scale(): Scale {
    const heard = [...this.decks].reverse().find((d) => d.from <= this.now + 0.02) ?? this.decks[0];
    return trackScale(heard?.track ?? this.want ?? TRACKS.menu);
  }

  // ---------- 开、关、醒 ----------

  /** 手指碰屏就叫一次。没醒就叫醒，醒着就什么也不做 */
  touch() {
    if (this.muted || this.hidden) return;
    const wall = Date.now();
    let ctx = this.ctx;
    if (!ctx || (ctx.state as string) === 'closed') ctx = this.open();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      // 苹果来电、锁屏后是 interrupted，也要叫
      this.touchedAt = wall;
      void ctx.resume().catch(() => undefined);
    } else if (wall - this.touchedAt > 600) {
      // 苹果偶尔说自己在响，其实时钟停了：先停再开
      if (this.seenTime === ctx.currentTime) void ctx.suspend().then(() => ctx.resume()).catch(() => undefined);
      this.seenTime = ctx.currentTime;
      this.touchedAt = wall;
    }
    this.run();
  }

  setMuted(m: boolean) {
    if (m === this.muted) return;
    this.muted = m;
    this.power();
  }

  setHidden(h: boolean) {
    if (h === this.hidden) return;
    this.hidden = h;
    this.power();
  }

  private power() {
    const ctx = this.ctx;
    const off = this.muted || this.hidden;
    if (!ctx) {
      if (!off) this.touch();
      return;
    }
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setTargetAtTime(off ? 0 : 1, ctx.currentTime, 0.015);
    if (off) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      // 等声音收干净再停机；中途又打开就不停
      setTimeout(() => {
        if ((this.muted || this.hidden) && this.ctx?.state === 'running') void this.ctx.suspend().catch(() => undefined);
      }, 90);
    } else {
      this.touchedAt = Date.now();
      void ctx.resume().catch(() => undefined);
      this.run();
    }
  }

  private open(): AudioContext | null {
    const C = contextClass();
    if (!C) return null;
    let ctx: AudioContext;
    try {
      ctx = new C();
    } catch {
      return null;
    }
    this.ctx = ctx;
    this.buffers.clear();
    this.voices = [];
    this.decks = [];
    this.duckTill = this.clearTill = 0;
    this.seenTime = -1;
    const g = (v: number, to: AudioNode) => {
      const n = ctx.createGain();
      n.gain.value = v;
      n.connect(to);
      return n;
    };
    this.out = g(1, ctx.destination);
    const top = ctx.createWaveShaper();
    const curve = new Float32Array(4097);
    for (let i = 0; i < curve.length; i++) curve[i] = limit(((i / 2048) - 1) / MIX.room);
    top.curve = curve;
    top.connect(this.out);
    const post = g((MIX.room * MIX.drive) / makeup(), top);
    const comp = ctx.createDynamicsCompressor();
    for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release'] as const) comp[k].value = MIX.comp[k];
    comp.connect(post);
    this.fxBus = g(MIX.fx, comp);
    this.musicBus = g(MIX.music, comp);
    this.hushGain = g(1, this.musicBus);
    this.duckGain = g(1, this.hushGain);
    return ctx;
  }

  // ---------- 音符 → 声音 ----------

  private buffer(n: Note): { buf: AudioBuffer; rate: number } {
    const s = sampleFor(n.inst, n.midi);
    let buf = this.buffers.get(s.key);
    if (!buf) {
      const x = s.make();
      buf = this.ctx!.createBuffer(1, x.length, RATE);
      buf.getChannelData(0).set(x);
      this.buffers.set(s.key, buf);
      forget(s.key);
    }
    return { buf, rate: s.rate * Math.pow(2, (n.cents ?? 0) / 1200) };
  }

  private sound(n: Note, at: number, to: AudioNode, vol = 1) {
    const ctx = this.ctx!;
    const { buf, rate } = this.buffer(n);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = ctx.createGain();
    const v = n.vol * vol;
    gain.gain.setValueAtTime(v, at);
    let end = at + buf.duration / rate;
    if (n.len !== undefined && at + n.len + RELEASE < end) {
      gain.gain.setValueAtTime(v, at + n.len);
      gain.gain.linearRampToValueAtTime(0, at + n.len + RELEASE);
      end = at + n.len + RELEASE;
    }
    src.connect(gain).connect(to);
    src.start(at);
    src.stop(end + 0.01);
    src.onended = () => gain.disconnect();
    return { src, gain, start: at, end };
  }

  // ---------- 音效 ----------

  private active(t: number) {
    return this.voices.reduce((n, v) => n + (v.start <= t && v.end > t ? 1 : 0), 0);
  }

  /** 放一个音效；delay 是晚几秒 */
  effect(e: Effect, delay = 0) {
    const ctx = this.ctx;
    if (!ctx || this.muted || this.hidden) return;
    // 刚叫醒还没醒透：排上，醒了就响。叫不醒就不攒着，免得回头一起炸
    if (ctx.state !== 'running' && Date.now() - this.touchedAt > 400) return;
    const now = ctx.currentTime;
    this.voices = this.voices.filter((v) => v.end > now);
    const crowd = this.active(now);
    let vol = 1;
    if (e.prio <= 1) {
      if (e.prio === 0 && crowd >= MIX.voices * 0.7) return;
      vol = 1 / (1 + crowd / 14);
      if (now < this.clearTill) vol *= 0.45;
    }
    if (e.clear) this.clearTill = Math.max(this.clearTill, now + e.clear);
    const t0 = now + 0.004 + delay;
    this.batch++;
    for (const n of [...e.notes].sort((a, b) => a.at - b.at)) {
      const at = t0 + n.at;
      if (!this.makeRoom(at, e.prio)) continue;
      this.voices.push({ ...this.sound(n, at, this.fxBus, vol), prio: e.prio, batch: this.batch });
    }
    if (e.duck) this.duck(e.duck[0], delay + e.duck[1]);
  }

  /** 满了就请走最不要紧、最快响完的那个；都比自己要紧就算了。排在后面还没响的也算占位，所以绝不会超 */
  private makeRoom(at: number, prio: number): boolean {
const begun = (v: Voice) => v.start < at - 0.03;
    let over = this.voices.filter((v) => v.end > at).length - MIX.voices + 1;
    if (over <= 0) return true;
    const outs = this.voices.filter((v) => v.end > at && v.prio <= prio && (begun(v) || v.batch !== this.batch)).sort((a, b) => a.prio - b.prio || a.end - b.end);
    if (outs.length < over) return false;
    for (const out of outs) {
      if (over-- <= 0) break;
      if (begun(out)) {
        out.gain.gain.cancelScheduledValues(at);
        out.gain.gain.setTargetAtTime(0, at, 0.006);
        out.src.stop(at + 0.05);
        out.end = at;
      } else {
        // 还没轮到它响：直接取消
        out.src.stop(out.start);
        this.voices.splice(this.voices.indexOf(out), 1);
      }
    }
    return true;
  }

  /** 音乐让一让 */
  duck(to: number, hold: number) {
    if (!this.ctx) return;
    const now = this.now;
    this.duckTo = now < this.duckTill ? Math.min(this.duckTo, to) : to;
    this.duckTill = Math.max(this.duckTill, now + hold);
    dip(this.duckGain.gain, this.duckTo, now, this.duckTill, 0.03, 0.3);
  }

  /** 音乐几乎没声，过几秒慢慢回来 */
  hush(seconds: number) {
    if (this.ctx) dip(this.hushGain.gain, 0.03, this.now, this.now + seconds, 0.05, 0.25);
  }

  // ---------- 音乐 ----------

  /** 换歌：等上一首走到整拍，新的进来，旧的淡出 */
  music(track: Track | null) {
    this.want = track;
    this.cue();
  }

  private run() {
    if (!this.timer) this.timer = setInterval(() => this.pump(), MIX.tick);
    this.cue();
  }

  private cue() {
    const ctx = this.ctx;
    if (!ctx || this.muted || this.hidden) return;
    const old = this.decks.at(-1);
    if (old?.track === this.want) return;
    if (!this.want && !old) return;
    const now = ctx.currentTime;
    let at = now + 0.12;
    if (old) {
      const beat = 60 / old.track.bpm;
      const snap = beat * (this.want?.snap ?? 1);
      // 上一首还没开口就又换了：直接顶替
      at = old.from > now ? old.from : old.from + Math.ceil((now + 0.06 - old.from) / snap) * snap;
      old.until = at;
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, at, old.from > now ? 0.01 : 0.22);
      const gone = old;
      setTimeout(() => {
        gone.gain.disconnect();
        this.decks = this.decks.filter((d) => d !== gone);
      }, (at - now + 1.6) * 1000);
    }
    if (!this.want) return;
    const gain = ctx.createGain();
    gain.gain.value = 1;
    gain.connect(this.duckGain);
    this.decks.push({ track: this.want, gain, bar: 0, next: at, from: at, queue: [], until: Infinity });
const bars = (t: Track) => Array.from({ length: 34 }, (_, i) => () => barNotes(t, i));
    // 第一次开声：先备好这首，再备音效和别的曲子，十几秒里一点点算完，之后换歌、变身都不卡
    if (this.decks.length === 1 && this.buffers.size < 40) this.warm = [...bars(this.want), ...allEffects(), ...Object.values(TRACKS).flatMap(bars)];
    this.pump();
  }

  /** 每 80 毫秒看一眼，把快到点的音符排进去 */
  private pump() {
    const ctx = this.ctx;
    if (!ctx || (ctx.state !== 'running' && Date.now() - this.touchedAt > 400)) return;
    const now = ctx.currentTime;
    const horizon = now + MIX.ahead;
    for (const d of this.decks) {
      const len = barTime(d.track);
      // 卡了很久：跳过错过的小节，别把欠的音一口气全放出来
      while (d.next + len < now) {
        d.next += len;
        d.bar++;
      }
      while (d.next < Math.min(horizon, d.until)) {
        for (const n of barNotes(d.track, d.bar)) d.queue.push({ at: d.next + n.at, n });
        d.next += len;
        d.bar++;
      }
      while (d.queue.length && d.queue[0].at < horizon) {
        const { at, n } = d.queue.shift()!;
        if (at >= now - 0.02 && at < d.until - 0.01) this.sound(n, Math.max(at, now), d.gain);
      }
    }
    // 闲着就把后面要用的波形先算好，每次最多算一个
    for (let look = 0; look < 400; look++) {
      const n = this.pending.shift();
      if (!n) {
        const more = this.warm.shift();
        if (!more) break;
        this.pending = more();
      } else if (!this.buffers.has(sampleFor(n.inst, n.midi).key)) {
        this.buffer(n);
        break;
      }
    }
  }
}

/** 压下去、等到点、再抬回来。setTargetAtTime 从当前值接着走，叠着用也不跳 */
function dip(p: AudioParam, to: number, now: number, until: number, down: number, up: number) {
  p.cancelScheduledValues(now);
  p.setTargetAtTime(to, now, down);
  p.setTargetAtTime(1, until, up);
}

export const engine = new Engine();
