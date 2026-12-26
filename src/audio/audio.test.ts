import { describe, expect, it } from 'vitest';
import { KIND_IDS } from '../game/kinds';
import { FX, type Effect } from './effects';
import { MIX } from './engine';
import { db, master, mix, peak, pitchOf, rms, trackNotes } from './offline';
import { pickTrack, type Scene } from './pick';
import { climb, freqOf, inScale, scaleOf } from './scale';
import { loopTime, introTime, barNotes, parseBar, trackScale } from './score';
import { TRACKS } from './tracks';
import { DRUM_IDS, isDrum, RATE, sampleFor, TONE_IDS } from './voices';

const all = Object.values(TRACKS);
const inFx = (e: Effect) => e.notes.filter((n) => !isDrum(n.inst));
const top = (e: Effect) => Math.max(...inFx(e).map((n) => n.midi));
/** 从响到听不见（-40 分贝）有多长 */
const ring = (e: Effect) => {
  const x = mix(e.notes, 5);
  let end = x.length;
  while (end > 0 && Math.abs(x[end - 1]) < 0.01) end--;
  return end / RATE;
};
/** 最响的那十分之一秒 */
const louder = (e: Effect) => {
  const x = mix(e.notes, 5);
  const n = RATE / 10;
  let m = 0;
  for (let i = 0; i + n <= x.length; i += n / 2) m = Math.max(m, rms(x.subarray(i, i + n)));
  return m;
};

describe('曲子', () => {
  it('每小节都写满 16 格，没有写错的音名和花样', () => {
    for (const t of all) {
      for (const s of [...(t.intro ?? []), ...t.loop]) {
        expect(s.tune.length, t.id).toBe(s.chords.length);
        s.tune.forEach((b) => expect(() => parseBar(b)).not.toThrow());
        for (const row of [...s.parts.flatMap((p) => p.bars), ...s.bass.bars, ...Object.values(s.beat), ...Object.values(s.fill ?? {})]) expect(row, `${t.id} ${row}`).toHaveLength(16);
      }
    }
  });

  it('至少 30 秒才重复，而且后半遍跟前半遍不一样', () => {
    for (const t of all) {
      expect(loopTime(t), t.id).toBeGreaterThanOrEqual(30);
      const bars = Math.round((loopTime(t) * t.bpm) / 240);
      const start = Math.round((introTime(t) * t.bpm) / 240);
      const sig = (b: number) => JSON.stringify(barNotes(t, start + b).map((n) => [n.inst, n.midi, n.at.toFixed(3)]));
      const seen = new Set(Array.from({ length: bars }, (_, b) => sig(b)));
      expect(seen.size, t.id).toBe(bars);
      // 绕回来又是第一小节
      expect(sig(bars)).toBe(sig(0));
    }
  });

  it('全部是本调的音，跟音效的音阶不打架', () => {
    for (const t of all) {
      const root = trackScale(t).root;
      for (const n of trackNotes(t, loopTime(t) + introTime(t))) {
        if (isDrum(n.inst)) continue;
        expect([0, 2, 4, 5, 7, 9, 11], `${t.id} ${n.midi}`).toContain((n.midi - root + 120) % 12);
      }
    }
  });
});

describe('挑曲子', () => {
  const base: Scene = { screen: 'battle', mode: 'level', wave: 2, waves: 10, hearts: 5, heartsMax: 5, boss: false, won: null };
  const pick = (p: Partial<Scene>) => pickTrack({ ...base, ...p });
  it('平时、紧张、老板、输赢各有各的', () => {
    expect(pick({ screen: 'menu', won: true })).toBe('menu');
    expect(pick({})).toBe('shop');
    expect(pick({ wave: 7 })).toBe('shop');
    expect(pick({ wave: 8 })).toBe('tense');
    expect(pick({ hearts: 3 })).toBe('shop');
    expect(pick({ hearts: 2 })).toBe('tense');
    expect(pick({ hearts: 1, boss: true })).toBe('boss');
    expect(pick({ boss: true, won: true })).toBe('win');
    expect(pick({ won: false, hearts: 0 })).toBe('night');
    expect(pick({ screen: 'result', won: true })).toBe('win');
    expect(pick({ screen: 'result', won: false })).toBe('night');
  });
  it('没有尽头的局不会一直绷着', () => {
    const endless = Array.from({ length: 30 }, (_, i) => pick({ mode: 'endless', waves: 999, wave: i + 1 }));
    expect(endless.slice(0, 8).every((t) => t === 'bustle')).toBe(true);
    expect(endless[8]).toBe('tense');
    expect(endless.filter((t) => t === 'tense').length).toBeLessThan(8);
    expect(pick({ mode: 'daily', waves: 999 })).toBe('bustle');
  });
});

const THEMES = ['corner', 'fresh', 'bulk', 'flagship'] as const;

describe('音效', () => {
  const list = (key: string): Effect[] => {
    const s = scaleOf(key);
    return [
      FX.tap(s), FX.place(s), FX.no(s), FX.coin(s, false), FX.coin(s, true), FX.shout(s), FX.alarm(s), ...THEMES.flatMap((w) => [FX.alarm(s, w), FX.trick(s, w)]), FX.top(s, false), FX.top(s, true), FX.over(s), FX.lost(s), FX.gold(s), FX.order(s), FX.evolve(s), FX.freeze(s), FX.risk(s), FX.bell(s), FX.ready(s), FX.parcel(s), FX.unpack(s), FX.warn(s), ...[1, 2, 3, 4, 5].map((l) => FX.lift(s, l)),
      ...[0, 1, 2].map((i) => FX.star(s, i)),
      ...[1, 2, 3, 4, 5].map((l) => FX.upgrade(s, l)),
      ...Array.from({ length: 40 }, (_, n) => FX.sweep(s, n + 1)),
      ...Array.from({ length: 40 }, (_, n) => FX.streak(s, n + 1, n % 8 === 7)),
      ...KIND_IDS.flatMap((k) => Array.from({ length: 32 }, (_, i) => FX.hit(s, false, k, (i * 0.37) % 1, i))),
    ];
  };

  it('不管放哪首，所有音都落在那首的五声音阶里', () => {
    for (const t of all) for (const e of list(t.key)) for (const n of inFx(e)) expect(inScale(trackScale(t), n.midi)).toBe(true);
  });

  it('算出来的波形真是那个音（差不到 15 音分）', () => {
    for (const inst of TONE_IDS) {
      for (const midi of [57, 65, 74]) {
        const f = freqOf(midi);
        const x = mix([{ inst, midi, at: 0, vol: 1 }], 1);
        const got = pitchOf(x, f * 0.85, f * 1.18, 2000, inst === 'drop' || inst === 'wood' ? 2400 : 12000);
        expect(Math.abs(1200 * Math.log2(got / f)), `${inst} ${midi}`).toBeLessThan(15);
      }
    }
  });

  it('合成每高一级：音更多、更高、更长；变身比哪一级都隆重', () => {
    const s = scaleOf('F');
    const up = [1, 2, 3, 4, 5].map((l) => FX.upgrade(s, l));
    for (let i = 1; i < 5; i++) {
      expect(up[i].notes.length).toBeGreaterThan(up[i - 1].notes.length);
      expect(top(up[i])).toBeGreaterThan(top(up[i - 1]));
      expect(ring(up[i])).toBeGreaterThan(ring(up[i - 1]));
    }
    const evo = FX.evolve(s);
    for (const e of list('F')) {
      if (e.notes.length === evo.notes.length) continue;
      expect(evo.notes.length).toBeGreaterThan(e.notes.length);
      expect(louder(evo)).toBeGreaterThan(louder(e));
      expect(evo.duck![0]).toBeLessThan(e.duck?.[0] ?? 1);
    }
    expect(ring(evo)).toBeGreaterThan(ring(up[4]));
  });

  it('递货的声音：连着 32 下没有一模一样的一段，也没有哪一下突然变响', () => {
    const s = scaleOf('F');
    for (const k of KIND_IDS) {
      const row = Array.from({ length: 32 }, (_, i) => FX.hit(s, false, k, 0.4, i));
      const key = (e: Effect) => e.notes.map((n) => `${n.inst}${n.midi}/${n.vol.toFixed(3)}`).join();
      expect(new Set(Array.from({ length: 8 }, (_, i) => row.slice(i * 4, i * 4 + 4).map(key).join('|'))).size, k).toBe(8);
      const loud = row.map((e) => db(louder(e)));
      expect(Math.max(...loud) - Math.min(...loud), k).toBeLessThan(9);
    }
  });

  it('白送的升级比自己合的轻，吆喝比平常的操作隆重', () => {
    const s = scaleOf('F');
    for (const l of [2, 3, 4, 5]) expect(louder(FX.lift(s, l))).toBeLessThan(louder(FX.upgrade(s, l)));
    for (const e of [FX.place(s), FX.tap(s), FX.order(s), FX.bell(s), FX.upgrade(s, 2)]) expect(louder(FX.shout(s))).toBeGreaterThan(louder(e));
  });

  it('连着来就一级级往上，到顶绕回去也不出圈', () => {
    const list = Array.from({ length: 60 }, (_, i) => climb(i + 1));
    for (let i = 1; i < 11; i++) expect(list[i]).toBe(list[i - 1] + 1);
    expect(Math.max(...list)).toBe(10);
    expect(Math.min(...list.slice(11))).toBe(6);
  });
});

describe('响度', () => {
  it('每段波形头尾是零，没有直流，不会"啪"', () => {
    for (const inst of [...TONE_IDS, ...DRUM_IDS]) {
      for (const midi of isDrum(inst) ? [0] : [48, 66, 84, 99]) {
        const x = sampleFor(inst, midi).make();
        expect(Math.abs(x[0])).toBeLessThan(0.001);
        expect(Math.abs(x[x.length - 1])).toBeLessThan(0.001);
        expect(Math.abs(x.reduce((a, v) => a + v, 0) / x.length)).toBeLessThan(0.002);
        expect(peak(x)).toBeCloseTo(1, 4);
      }
    }
  });

  it('提前收音也是慢慢收', () => {
    const x = mix([{ inst: 'reed', midi: 62, at: 0, vol: 1, len: 0.3 }], 0.6);
    const y = mix([{ inst: 'reed', midi: 62, at: 0, vol: 1 }], 0.6);
    let jump = 0;
    let normal = 0;
    for (let i = 1; i < x.length; i++) {
      jump = Math.max(jump, Math.abs(x[i] - x[i - 1]));
      normal = Math.max(normal, Math.abs(y[i] - y[i - 1]));
    }
    expect(jump).toBeLessThanOrEqual(normal * 1.01);
    expect(Math.abs(x[Math.round(0.42 * RATE)])).toBe(0);
  });

  it('最坏的一秒：老板曲子加 20 个音效，不过 −1 分贝', () => {
    const s = scaleOf('F');
    const big = [FX.evolve(s), FX.gold(s), FX.alarm(s), FX.upgrade(s, 5), FX.upgrade(s, 4), FX.coin(s, true), FX.order(s), FX.risk(s), FX.lost(s), FX.shout(s), FX.unpack(s), FX.warn(s), FX.alarm(s, 'bulk'), FX.trick(s, 'flagship'), FX.top(s, true)];
    const fx = [...big, ...big].flatMap((e, i) => e.notes.map((n) => ({ ...n, at: 3 + i * 0.05 + n.at })));
    const music = trackNotes(TRACKS.boss, 7).map((n) => ({ ...n, vol: n.vol * MIX.music }));
    const raw = mix([...music, ...fx], 7);
    // 没有让路、没有限声部、压缩器完全没起作用也守得住
    expect(db(peak(master(raw, false)))).toBeLessThanOrEqual(-1);
    expect(db(peak(master(raw)))).toBeLessThanOrEqual(-1);
  });

  it('各首音乐差不多响，换歌不会吓一跳', () => {
    const loud = all.map((t) => db(rms(master(mix(trackNotes(t, 16).map((n) => ({ ...n, vol: n.vol * MIX.music })), 16)))));
    expect(Math.max(...loud) - Math.min(...loud)).toBeLessThan(6);
    for (const v of loud) expect(v).toBeGreaterThan(-26);
  });
});
