import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Engine, engine, MIX } from './engine';
import { FX } from './effects';
import { scaleOf } from './scale';
import { sfx } from './sfx';
import { TRACKS } from './tracks';

/** 假的音频设备：只记账，不出声。手指没碰过屏幕就醒不了，跟手机一样 */
class Param {
  value = 1;
  log: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) { this.log.push(['set', v, t]); }
  linearRampToValueAtTime(v: number, t: number) { this.log.push(['ramp', v, t]); }
  setTargetAtTime(v: number, t: number) { this.log.push(['to', v, t]); }
  cancelScheduledValues(t: number) { this.log = this.log.filter((x) => x[2] < t); }
}
class Node {
  out: Node | null = null;
  gain = new Param();
  playbackRate = new Param();
  threshold = new Param();
  knee = new Param();
  ratio = new Param();
  attack = new Param();
  release = new Param();
  curve: Float32Array | null = null;
  buffer: { duration: number } | null = null;
  from = -1;
  to = Infinity;
  connect(n: Node) { this.out = n; return n; }
  disconnect() { this.out = null; }
  start(t: number) { this.from = t; }
  stop(t: number) { this.to = Math.min(this.to, t); }
}
let finger = false;
let device: Fake | null = null;
const plug = (d: Fake) => { device = d; };
class Fake {
  state = 'suspended';
  currentTime = 0;
  destination = new Node();
  sources: Node[] = [];
  gains: Node[] = [];
  resumes = 0;
  constructor() { plug(this); }
  createGain() { const n = new Node(); this.gains.push(n); return n; }
  createWaveShaper() { return new Node(); }
  createDynamicsCompressor() { return new Node(); }
  createBufferSource() { const n = new Node(); this.sources.push(n); return n; }
  createBuffer(_c: number, len: number, rate: number) { const x = new Float32Array(len); return { duration: len / rate, getChannelData: () => x }; }
  resume() { this.resumes++; if (finger) this.state = 'running'; return Promise.resolve(); }
  suspend() { this.state = 'suspended'; return Promise.resolve(); }
  /** 走 sec 秒，时钟只在醒着时走 */
  run(sec: number) {
    for (let t = 0; t < sec; t += 0.04) {
      if (this.state === 'running') this.currentTime += 0.04;
      vi.advanceTimersByTime(40);
    }
  }
}
const dev = () => device!;
const F = scaleOf('F');

beforeEach(() => {
  vi.useFakeTimers();
  finger = true;
  device = null;
  vi.stubGlobal('window', { AudioContext: Fake });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('什么时候响', () => {
  it('第一次点击后首页音乐就响；没点之前不开设备', () => {
    const e = new Engine();
    e.music(TRACKS.menu);
    expect(device).toBeNull();
    e.touch();
    dev().run(1);
    expect(e.playing).toBe('menu');
    expect(dev().sources.length).toBeGreaterThan(3);
  });

  it('按下去不算数的手机，抬起时再叫一次也能醒，欠的音不会一起炸出来', () => {
    finger = false;
    const e = new Engine();
    e.music(TRACKS.menu);
    e.touch();
    dev().run(5);
    const before = dev().sources.length;
    for (let i = 0; i < 20; i++) e.effect(FX.bell(F));
    expect(dev().sources.length).toBe(before);
    finger = true;
    e.touch();
    expect(dev().state).toBe('running');
    dev().run(0.3);
    expect(dev().sources.length - before).toBeLessThan(20);
  });

  it('来电打断后，点一下就恢复', () => {
    const e = new Engine();
    e.music(TRACKS.shop);
    e.touch();
    dev().run(1);
    dev().state = 'interrupted';
    dev().run(3);
    e.touch();
    expect(dev().state).toBe('running');
    const n = dev().sources.length;
    dev().run(3);
    expect(dev().sources.length).toBeGreaterThan(n);
  });

  it('嘴上说醒着、时钟却停了：先停再开', async () => {
    const e = new Engine();
    e.touch();
    dev().run(1);
    e.touch();
    const at = dev().currentTime;
    vi.advanceTimersByTime(1000);
    expect(dev().currentTime).toBe(at);
    const n = dev().resumes;
    e.touch();
    await vi.advanceTimersByTimeAsync(10);
    expect(dev().resumes).toBeGreaterThan(n);
  });

  it('切后台停机，回来接着放；静音时点屏幕也不会响', () => {
    const e = new Engine();
    e.music(TRACKS.shop);
    e.touch();
    dev().run(1);
    e.setHidden(true);
    dev().run(0.5);
    expect(dev().state).toBe('suspended');
    e.setHidden(false);
    dev().run(0.5);
    expect(dev().state).toBe('running');
    e.setMuted(true);
    dev().run(0.5);
    const n = dev().sources.length;
    e.touch();
    e.effect(FX.gold(F));
    e.music(TRACKS.boss);
    dev().run(3);
    expect(dev().state).toBe('suspended');
    expect(dev().sources.length).toBe(n);
    e.setMuted(false);
    dev().run(4);
    expect(e.playing).toBe('boss');
    expect(dev().sources.length).toBeGreaterThan(n);
  });
});

describe('怎么混', () => {
  it('换歌等到整拍，旧的淡出，两首接得上', () => {
    const e = new Engine();
    e.music(TRACKS.shop);
    e.touch();
    dev().run(10.3);
    const at = dev().currentTime;
    const scale = e.scale.root;
    e.music(TRACKS.menu);
    // 还没换过去之前，音效仍跟着旧曲子
    expect(e.scale.root).toBe(scale);
    dev().run(3);
    expect(e.scale.root).toBe(scaleOf('C').root);
    // 新曲子第一个音落在旧曲子的小节线上，一小节之内
    const bar = 240 / TRACKS.shop.bpm;
    const born = dev().sources.filter((s) => s.from > at + 0.33 && Math.abs(((s.from - 0.12) / bar) % 1) < 0.001);
    expect(born.length).toBeGreaterThan(0);
    expect(born[0].from - at).toBeLessThanOrEqual(bar + 0.1);
  });

  it('来回乱切也只留一首', () => {
    const e = new Engine();
    e.music(TRACKS.menu);
    e.touch();
    for (const t of [TRACKS.shop, TRACKS.tense, TRACKS.boss, TRACKS.tense, TRACKS.boss, TRACKS.win]) {
      e.music(t);
      dev().run(0.2);
    }
    dev().run(6);
    expect(e.playing).toBe('win');
    expect((e as unknown as { decks: unknown[] }).decks).toHaveLength(1);
  });

  it('音效最多 24 个声部；密集的小声音先让路', () => {
    const e = new Engine();
    e.touch();
    dev().run(0.2);
    let most = 0;
    for (let i = 0; i < 100; i++) {
      e.effect(FX.hit(F, false, 'snack', i / 100));
      if (i % 5 === 0) e.effect(FX.streak(F, i / 5 + 1, false));
      if (i % 25 === 0) e.effect(FX.upgrade(F, 5));
      if (i === 40) {
        // 再挤，变身也一个音不少
        const n = dev().sources.length;
        e.effect(FX.evolve(F));
        expect(dev().sources.length - n).toBe(FX.evolve(F).notes.length);
      }
      dev().run(0.04);
      most = Math.max(most, e.busy);
    }
    expect(most).toBeLessThanOrEqual(MIX.voices);
    expect(most).toBeGreaterThan(12);
    // 就算一秒里连着来五次顶级合成也不超
    for (let i = 0; i < 25; i++) {
      if (i % 5 === 0) e.effect(FX.upgrade(F, 5));
      dev().run(0.04);
      expect(e.busy).toBeLessThanOrEqual(MIX.voices);
    }
  });

  it('大事件时音乐让一让，静场时几乎没声，之后都会回来', () => {
    const e = new Engine();
    e.music(TRACKS.tense);
    e.touch();
    dev().run(1);
    const inner = e as unknown as { duckGain: Node; hushGain: Node };
    e.effect(FX.evolve(F));
    e.effect(FX.star(F, 1));
    const now = dev().currentTime;
    // 后来的小事件不能把大事件的让路提前收回
    expect(inner.duckGain.gain.log.at(-2)![1]).toBeCloseTo(0.06);
    expect(inner.duckGain.gain.log.at(-1)).toEqual(['to', 1, now + 3]);
    e.hush(1.5);
    expect(inner.hushGain.gain.log.at(-2)![1]).toBeLessThan(0.05);
    expect(inner.hushGain.gain.log.at(-1)).toEqual(['to', 1, now + 1.5]);
  });

  it('卡住两秒再醒，不会把欠的音一口气全放出来', () => {
    const e = new Engine();
    e.music(TRACKS.tense);
    e.touch();
    dev().run(2);
    dev().currentTime += 9;
    const n = dev().sources.length;
    dev().run(0.08);
    expect(dev().sources.length - n).toBeLessThan(25);
  });
});

describe('游戏叫得到的名字', () => {
  it('一个不少，密集的会自己省', () => {
    sfx.on = true;
    engine.music(TRACKS.shop);
    sfx.unlock();
    dev().run(0.5);
    const count = (f: () => void) => {
      const n = dev().sources.length;
      f();
      return dev().sources.length - n;
    };
    const names = ['tap', 'place', 'no', 'coin', 'shout', 'alarm', 'over', 'lost', 'gold', 'order', 'evolve', 'freeze', 'risk', 'bell', 'ready', 'parcel', 'unpack', 'warn'] as const;
    for (const k of names) {
      dev().run(4);
      expect(count(() => sfx[k]()), k).toBeGreaterThan(0);
    }
    dev().run(4);
    // 只响一下，最多带一个尾音
    expect(count(() => { for (let i = 0; i < 50; i++) sfx.hit(false, 'drink'); })).toBeLessThanOrEqual(2);
    dev().run(4);
    // 一下扫到 5 份：排成一串
    const at = dev().sources.length;
    for (let i = 1; i <= 5; i++) sfx.sweep(i);
    const starts = dev().sources.slice(at).map((s) => s.from);
    expect(starts).toHaveLength(5);
    for (let i = 1; i < 5; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThan(0.04);
    dev().run(4);
    expect(count(() => { sfx.upgrade(3); sfx.star(1); sfx.streak(8, true); sfx.lift(3); sfx.hush(1); })).toBeGreaterThan(10);
    sfx.on = false;
    expect(count(() => { sfx.gold(); sfx.tap(); })).toBe(0);
  });
});
