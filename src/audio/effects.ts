/** 每个音效是一小串音符。音高全从当前曲子的五声音阶里取，所以怎么叠都不跑调 */
import type { KindId } from '../game/kinds';
import type { Theme } from '../game/levels';
import { climb, scaleOf, step, type Scale } from './scale';
import { isDrum, type Inst, type Note } from './voices';

export interface Effect {
  notes: Note[];
  /** 0 密集小声，1 小事，2 操作，3 大事。人多的时候先让小的 */
  prio: 0 | 1 | 2 | 3;
  /** 音乐压到几成、压几秒 */
  duck?: [number, number];
  /** 这几秒里小声音再轻一点，把场子让出来 */
  clear?: number;
}

/** 一串音 [第几级, 第几秒, 音量] */
function run(s: Scale, inst: Inst, list: [number, number, number][], len?: number): Note[] {
  return list.map(([d, at, vol]) => ({ inst, midi: step(s, d), at, vol, len }));
}

/** 一起响的和弦，从低到高扫出来 */
function strum(s: Scale, inst: Inst, degs: number[], at: number, vol: number, gap = 0.018): Note[] {
  return degs.map((d, i) => ({ inst, midi: step(s, d), at: at + i * gap, vol }));
}

const drum = (inst: Inst, at: number, vol: number, cents = 0): Note => ({ inst, midi: 0, at, vol, cents });

/** 主音、三音、五音的级数：0、2、3，加 5 是高八度 */
const TRIAD = [0, 2, 3, 5];

/** 每种货架递货的手感：木、水、纸、冰……；mate 是隔几下换一次的搭档音色，听久了不腻 */
const HITS: Record<KindId, { inst: Inst; mate: Inst; low: number; vol: number }> = {
  snack: { inst: 'kalimba', mate: 'marimba', low: 5, vol: 0.12 },
  drink: { inst: 'drop', mate: 'pizz', low: 6, vol: 0.17 },
  promo: { inst: 'poof', mate: 'wood', low: 0, vol: 0.2 },
  chill: { inst: 'glass', mate: 'vibes', low: 7, vol: 0.08 },
  bulk: { inst: 'thud', mate: 'tom', low: 0, vol: 0.3 },
  daily: { inst: 'wood', mate: 'kalimba', low: 5, vol: 0.2 },
  fresh: { inst: 'pizz', mate: 'drop', low: 5, vol: 0.14 },
  ice: { inst: 'glass', mate: 'box', low: 8, vol: 0.08 },
};
/** 搭档音色本身响不响不一样，折算到差不多 */
const MATE: Partial<Record<Inst, number>> = { marimba: 0.12, pizz: 0.1, wood: 0.16, vibes: 0.07, tom: 0.16, kalimba: 0.1, drop: 0.13, box: 0.06 };
/** 递货不是乱敲：八下一句，几句轮着来 */
const TUNES = [[0, 2, 1, 3, 2, 4, 3, 1], [3, 1, 2, 0, 1, 3, 4, 2], [0, 0, 3, 2, 4, 3, 1, 2], [4, 3, 1, 2, 0, 2, 3, 3]];

/** 四位老板各有一小句，进门、使招都用它 */
function mark(s: Scale, who: Theme, at: number): Note[] {
  if (who === 'corner') return run(s, 'glass', [[13, at, 0.07], [11, at + 0.05, 0.06], [14, at + 0.1, 0.07], [12, at + 0.16, 0.06], [15, at + 0.24, 0.07]]);
  if (who === 'fresh') return [...run(s, 'glass', [[10, at, 0.08], [10, at + 0.12, 0.08]]), ...run(s, 'pizz', [[7, at + 0.26, 0.13], [5, at + 0.38, 0.14]])];
  if (who === 'bulk') return [drum('tom', at, 0.2, 500), drum('tom', at + 0.13, 0.2, 500), drum('tom', at + 0.26, 0.24, 200), ...run(s, 'wood', [[5, at, 0.2], [5, at + 0.13, 0.2], [2, at + 0.26, 0.22]])];
  return run(s, 'box', [[15, at, 0.1], [13, at + 0.06, 0.1], [12, at + 0.12, 0.1], [10, at + 0.18, 0.1], [8, at + 0.24, 0.11]]);
}

export const FX = {
  tap: (s: Scale): Effect => ({ prio: 1, notes: [{ inst: 'wood', midi: step(s, 8), at: 0, vol: 0.3 }] }),

  place: (s: Scale): Effect => ({ prio: 2, notes: [drum('thud', 0, 0.4), ...run(s, 'marimba', [[2, 0.025, 0.2], [5, 0.085, 0.24]])] }),

  /** 不行：闷闷的两下，不刺耳 */
  no: (s: Scale): Effect => ({ prio: 2, notes: [...run(s, 'marimba', [[0, 0, 0.26], [-2, 0.1, 0.28]]), drum('thud', 0.1, 0.14)] }),

  coin: (s: Scale, big: boolean): Effect =>
    big
      ? { prio: 3, duck: [0.35, 1], clear: 0.8, notes: [...run(s, 'box', [[5, 0, 0.2], [7, 0.06, 0.2], [8, 0.12, 0.21], [10, 0.18, 0.22], [12, 0.24, 0.22], [13, 0.3, 0.22], [15, 0.38, 0.24]]), ...strum(s, 'vibes', [5, 7, 8, 10], 0.38, 0.13), drum('kick', 0, 0.4), drum('crash', 0.38, 0.1)] }
      : { prio: 1, notes: run(s, 'box', [[8, 0, 0.09], [10, 0.055, 0.13]]) },

  /** beat 是这种货架的第几下：照着小句子走，每句换个起点；dice 管轻重和一点点走音 */
  hit: (s: Scale, heavy: boolean, kind: KindId | undefined, dice: number, beat = Math.floor(dice * 32)): Effect => {
    const h = HITS[kind ?? (heavy ? 'bulk' : 'snack')];
    const cents = (dice * 7919) % 1 * 60 - 30;
    const tune = TUNES[Math.floor(beat / 8) % TUNES.length];
    const at = beat % 8;
    const mate = at === 3 || at === 6;
    const inst = mate ? h.mate : h.inst;
    // 一句里有重音有轻音
    const vol = (mate ? MATE[h.mate]! : h.vol) * (at === 0 ? 1.1 : at % 2 ? 0.72 : 0.9) * (0.88 + dice * 0.24);
    const notes: Note[] = [{ inst, midi: step(s, h.low + tune[at]), at: 0, vol, cents }];
    // 每句末尾偶尔轻轻带一个高八度的尾音
    if (at === 7 && dice > 0.5 && !isDrum(h.inst)) notes.push({ inst: h.inst, midi: step(s, h.low + tune[at] + 5), at: 0.07, vol: h.vol * 0.45 });
    if (heavy && kind !== 'bulk' && kind) notes.push(drum('thud', 0, 0.16, cents));
    return { prio: 0, notes };
  },

  /** 吆喝：大喇叭吸一口气，“走过——路过——别错过！”，全店跟着一拍手 */
  shout: (s: Scale): Effect => ({
    prio: 3,
    duck: [0.4, 1],
    clear: 0.5,
    notes: [
      ...run(s, 'reed', [[3, 0, 0.13], [5, 0.13, 0.15]], 0.1),
      ...run(s, 'reed', [[3, 0.29, 0.13], [5, 0.42, 0.15]], 0.1),
      ...run(s, 'reed', [[8, 0.58, 0.17], [5, 0.58, 0.1]], 0.34),
      ...run(s, 'marimba', [[3, 0, 0.18], [5, 0.13, 0.2], [3, 0.29, 0.18], [5, 0.42, 0.2], [8, 0.58, 0.24], [10, 0.58, 0.16]]),
      ...run(s, 'tuba', [[-5, 0.58, 0.13]], 0.3),
      drum('clap', 0.13, 0.13),
      drum('clap', 0.42, 0.13),
      drum('clap', 0.58, 0.18),
      drum('kick', 0.58, 0.36),
      ...run(s, 'box', [[10, 0.7, 0.1], [12, 0.78, 0.1], [13, 0.86, 0.11]]),
    ],
  }),

  /** 嗓子歇好了：很轻的两声，不催人 */
  ready: (s: Scale): Effect => ({ prio: 1, notes: run(s, 'kalimba', [[5, 0, 0.09], [8, 0.09, 0.11]]) }),

  /** 快递从天上掉下来：一溜往下滑的音，正好 0.36 秒落地，再弹两下 */
  parcel: (s: Scale): Effect => ({
    prio: 2,
    duck: [0.55, 0.8],
    notes: [
      ...run(s, 'drop', [[13, 0, 0.09], [11, 0.09, 0.1], [9, 0.18, 0.11], [7, 0.27, 0.12]]),
      drum('thud', 0.36, 0.5),
      drum('tom', 0.36, 0.2),
      drum('brush', 0.38, 0.1),
      drum('thud', 0.7, 0.2, 200),
      drum('thud', 0.88, 0.09, 300),
      ...run(s, 'marimba', [[0, 0.36, 0.2]]),
      ...run(s, 'vibes', [[5, 0.98, 0.14], [8, 1.1, 0.16]]),
    ],
  }),

  /** 拆快递：胶带“嘶啦”一声，盖子嘣地弹开，东西一路叮叮叮飞过去 */
  unpack: (s: Scale): Effect => ({
    prio: 3,
    duck: [0.45, 0.8],
    notes: [
      drum('brush', 0, 0.2, 700),
      drum('brush', 0.05, 0.17, 900),
      drum('poof', 0.14, 0.34),
      ...run(s, 'marimba', [[2, 0.14, 0.24], [5, 0.17, 0.2]]),
      ...run(s, 'glass', [[8, 0.24, 0.07], [10, 0.33, 0.075], [12, 0.42, 0.08], [13, 0.51, 0.085]]),
    ],
  }),

  /** 白送的升级：一声木琴一声铃，比自己合的小 */
  lift: (s: Scale, level: number): Effect => {
    const d = 2 + Math.max(1, Math.min(5, Math.round(level)));
    return { prio: 2, duck: [0.75, 0.3], notes: [...run(s, 'marimba', [[d, 0, 0.18], [d + 2, 0.08, 0.2]]), ...run(s, 'box', [[d + 5, 0.16, 0.11]])] };
  },

  /** 难的一波要来了：两声闷鼓夹一句往下走的号 */
  warn: (s: Scale): Effect => ({
    prio: 3,
    duck: [0.35, 1],
    clear: 0.6,
    notes: [
      ...[0, 0.32].flatMap((at) => [drum('tom', at, 0.3), ...run(s, 'reed', [[4, at, 0.12]], 0.11), ...run(s, 'reed', [[2, at + 0.13, 0.13]], 0.13), ...run(s, 'marimba', [[4, at, 0.18], [2, at + 0.13, 0.2]])]),
      ...run(s, 'tuba', [[-6, 0, 0.12], [-6, 0.32, 0.13]], 0.24),
    ],
  }),

  /** 老板：三声重脚步，第四声压下来；末了各带一句自己的：钥匙响、敲盘子、敲扳手、撒金币 */
  alarm: (s: Scale, who?: Theme): Effect => ({
    prio: 3,
    duck: [0.12, 1.9],
    clear: 1.4,
    notes: [
      ...[0, 0.24, 0.48].flatMap((at) => [...run(s, 'tuba', [[-6, at, 0.15]], 0.13), ...run(s, 'reed', [[-1, at, 0.15]], 0.11), ...run(s, 'marimba', [[4, at, 0.2]]), drum('tom', at, 0.2)]),
      ...run(s, 'tuba', [[-8, 0.78, 0.17]], 0.95),
      ...run(s, 'reed', [[-3, 0.78, 0.17], [-1, 0.78, 0.1]], 0.9),
      ...run(s, 'marimba', [[2, 0.78, 0.24]]),
      drum('tom', 0.78, 0.3),
      drum('kick', 0.78, 0.3),
      drum('crash', 0.78, 0.12),
      ...run(s, 'marimba', [[-1, 1.5, 0.2], [2, 1.62, 0.22]]),
      ...(who ? mark(s, who, 1.16) : []),
    ],
  }),

  /** 老板使招：先一声“哎？”往下滑，再是他那一句 */
  trick: (s: Scale, who: Theme): Effect => ({ prio: 3, duck: [0.55, 0.7], notes: [...run(s, 'reed', [[5, 0, 0.12], [2, 0.12, 0.13]], 0.12), drum('thud', 0, 0.24), ...mark(s, who, 0.28)] }),

  /** “顶级”牌子盖章：咚一下，两声亮铃；头一件璀璨多一串往天上去的碎光 */
  top: (s: Scale, peak: boolean): Effect => ({
    prio: 3,
    duck: [0.5, peak ? 1.6 : 0.6],
    notes: [
      drum('thud', 0, 0.5),
      drum('clap', 0.01, 0.12),
      ...run(s, 'marimba', [[0, 0, 0.2]]),
      ...run(s, 'vibes', [[8, 0.12, 0.14], [10, 0.2, 0.15]]),
      ...(peak ? [...run(s, 'glass', [8, 10, 12, 13, 15, 17, 18, 20].map((d, i) => [d, 0.34 + i * 0.09, 0.075 - i * 0.004])), ...strum(s, 'vibes', [5, 8, 10, 13], 1.1, 0.1, 0.03)] : []),
    ],
  }),

  over: (s: Scale): Effect => ({
    prio: 3,
    duck: [0.25, 1.7],
    clear: 2,
    notes: [...run(s, 'vibes', [[8, 0, 0.2], [7, 0.22, 0.19], [5, 0.44, 0.19], [4, 0.72, 0.19]]), ...run(s, 'piano', [[-3, 0.72, 0.16], [0, 1.08, 0.18], [2, 1.08, 0.16], [-5, 1.08, 0.2]]), drum('brush', 1.08, 0.08)],
  }),

  /** 漏了一位 */
  lost: (s: Scale): Effect => ({ prio: 3, duck: [0.45, 0.5], notes: [...run(s, 'marimba', [[4, 0, 0.3], [2, 0.13, 0.32]]), ...run(s, 'piano', [[-1, 0.13, 0.2]], 0.35), drum('thud', 0.13, 0.4)] }),

  /** 合成：等级越高，音越多、越高、尾巴越长 */
  upgrade: (s: Scale, level: number): Effect => {
    const l = Math.max(1, Math.min(5, Math.round(level)));
    const gap = l >= 4 ? 0.075 : 0.07;
    const count = [2, 3, 5, 7, 10][l - 1];
    const from = [3, 3, 3, 4, 5][l - 1];
    const up = Array.from({ length: count }, (_, i) => [from + i, 0.07 + i * gap, 0.2 + 0.008 * i] as [number, number, number]);
    const top = 0.07 + (count - 1) * gap;
    const notes = [drum('thud', 0, 0.38 + l * 0.02), ...run(s, 'marimba', up)];
    if (l >= 3) notes.push(...strum(s, 'vibes', TRIAD.map((d) => d + 5), top, 0.09 + l * 0.008));
    if (l >= 4) {
      notes.push(...run(s, 'box', up.map(([d, at, v]) => [d + 5, at + gap / 2, v * 0.45])), drum('kick', 0, 0.4), drum('crash', top, 0.08));
      notes.push(...run(s, 'box', [[from + count + 1, top + 0.16, 0.16], [from + count + 4, top + 0.3, 0.16]]));
    }
    if (l === 5) notes.push(...strum(s, 'piano', [0, 3, 5, 7], top, 0.13), ...strum(s, 'glass', [10, 12, 13, 15], top + 0.42, 0.09, 0.09), drum('crash', top + 0.42, 0.08));
    return { prio: l >= 4 ? 3 : 2, notes, duck: l >= 5 ? [0.25, 1.6] : l === 4 ? [0.4, 1] : l === 3 ? [0.65, 0.5] : undefined, clear: l >= 4 ? 1 : 0 };
  },

  /** 大促、过关：一把扫上去，亮堂堂的和弦 */
  gold: (s: Scale): Effect => ({
    prio: 3,
    duck: [0.25, 1.4],
    clear: 1,
    notes: [
      ...run(s, 'box', [3, 5, 7, 8, 10, 12].map((d, i) => [d, i * 0.055, 0.2])),
      ...strum(s, 'vibes', [5, 7, 8, 10], 0.34, 0.14),
      ...strum(s, 'piano', [-5, 0, 3], 0.34, 0.15),
      ...run(s, 'box', [[13, 0.5, 0.15], [15, 0.64, 0.17]]),
      drum('kick', 0.34, 0.4),
      drum('clap', 0.34, 0.14),
      drum('crash', 0.34, 0.12),
    ],
  }),

  star: (s: Scale, i: number): Effect => {
    const k = Math.max(0, Math.min(2, Math.floor(i)));
    return { prio: 2, duck: [0.6, 0.4], notes: [...run(s, 'vibes', [5, 7, 8].slice(0, k + 1).map((d, n) => [d, n * 0.1, 0.2])), ...run(s, 'box', [[10 + k, k * 0.1, 0.12]])] };
  },

  /** 扫小费：一份比一份高，每满 10 份抖一把 */
  sweep: (s: Scale, n: number): Effect => {
    const d = climb(n) + 3;
    const notes = run(s, 'box', [[d, 0, 0.17]]);
    if (n > 10) notes.push(...run(s, 'marimba', [[d - 5, 0, 0.12]]));
    if (n > 0 && n % 10 === 0) notes.push(...run(s, 'box', [[10, 0.07, 0.15], [12, 0.13, 0.15], [13, 0.19, 0.15], [15, 0.25, 0.18]]), ...strum(s, 'vibes', [5, 7, 8], 0.25, 0.1));
    return { prio: n % 10 === 0 ? 2 : 1, notes, duck: n > 0 && n % 10 === 0 ? [0.6, 0.4] : undefined };
  },

  /** 连着招呼：木琴一级级上去，到有奖的一档收一个和弦 */
  streak: (s: Scale, n: number, prize: boolean): Effect => {
    const d = climb(n) + 1;
    const notes = run(s, 'marimba', [[d, 0, 0.22]]);
    if (n > 11) notes.push(...run(s, 'kalimba', [[d + 2, 0.03, 0.09]]));
    if (!prize) return { prio: 1, notes };
    const rank = Math.max(0, [8, 16, 30, 50, 80, 120, 180].filter((x) => x <= n).length - 1);
    const len = Math.min(8, 4 + rank);
    notes.push(...run(s, 'vibes', Array.from({ length: len }, (_, i) => [5 + i, 0.06 + i * 0.06, 0.15])), ...strum(s, 'box', [10, 12, 13], 0.06 + len * 0.06, 0.12), drum('clap', 0.06, 0.14));
    return { prio: 3, notes, duck: [0.5, 0.6 + rank * 0.1] };
  },

  /** 小单做成：撕纸声加两声铃 */
  order: (s: Scale): Effect => ({ prio: 3, duck: [0.55, 0.6], notes: [drum('brush', 0, 0.18), drum('brush', 0.07, 0.14, 300), ...run(s, 'vibes', [[5, 0.12, 0.2], [8, 0.24, 0.21]]), ...run(s, 'box', [[10, 0.36, 0.17], [12, 0.44, 0.14]])] }),

  /** 变身：吸一口气，一把扫上去，全店的琴一起响，最后答一句 */
  evolve: (s: Scale): Effect => {
    const hit = 0.8;
    return {
      prio: 3,
      duck: [0.06, 3],
      clear: 2.6,
      notes: [
        // 吸气声本来 0.95 秒到顶，放快一点正好卡在落地
        drum('swell', 0, 0.16, 300),
        ...run(s, 'pad', [[-5, 0, 0.09], [0, 0, 0.09], [3, 0, 0.08]], hit),
        ...run(s, 'marimba', Array.from({ length: 10 }, (_, i) => [i, 0.14 + i * 0.062, 0.12 + i * 0.012])),
        // 落地
        drum('kick', hit, 0.6),
        drum('tom', hit, 0.35),
        drum('clap', hit, 0.18),
        drum('crash', hit, 0.18),
        ...run(s, 'tuba', [[-5, hit, 0.16]], 1.1),
        ...strum(s, 'piano', [-5, 0, 2, 3, 5], hit, 0.13, 0.012),
        ...strum(s, 'vibes', [5, 7, 8, 10], hit, 0.13, 0.02),
        ...run(s, 'glass', [[15, hit + 0.04, 0.1]]),
        // 招牌的一句：叮、叮当——当！
        ...run(s, 'box', [[10, hit + 0.42, 0.19], [12, hit + 0.56, 0.19], [13, hit + 0.7, 0.2], [15, hit + 0.98, 0.24]]),
        ...run(s, 'marimba', [[5, hit + 0.42, 0.15], [7, hit + 0.56, 0.15], [8, hit + 0.7, 0.16], [10, hit + 0.98, 0.2]]),
        ...strum(s, 'vibes', [5, 8, 10, 12], hit + 0.98, 0.12, 0.03),
        drum('kick', hit + 0.98, 0.4),
        drum('crash', hit + 0.98, 0.1),
        ...run(s, 'glass', [[17, hit + 1.3, 0.05], [18, hit + 1.42, 0.05], [20, hit + 1.54, 0.05]]),
      ],
    };
  },

  freeze: (s: Scale): Effect => ({ prio: 2, duck: [0.55, 0.6], notes: [drum('brush', 0, 0.14, 500), ...run(s, 'glass', [[15, 0, 0.1], [13, 0.06, 0.1], [12, 0.12, 0.1], [10, 0.18, 0.11], [8, 0.27, 0.11]]), ...run(s, 'vibes', [[5, 0.27, 0.12]])] }),

  /** 接下冒险牌：先沉下去，再吊一口气 */
  risk: (s: Scale): Effect => ({
    prio: 3,
    duck: [0.3, 1],
    notes: [drum('tom', 0, 0.4), ...run(s, 'tuba', [[-6, 0, 0.2]], 0.4), ...run(s, 'vibes', [[-1, 0.02, 0.17], [2, 0.18, 0.17], [4, 0.34, 0.18]]), ...run(s, 'glass', [[11, 0.56, 0.09]])],
  }),

  /** 门铃 */
  bell: (s: Scale): Effect => ({ prio: 2, notes: [...run(s, 'vibes', [[8, 0, 0.18], [5, 0.17, 0.2]]), ...run(s, 'glass', [[13, 0, 0.05], [10, 0.17, 0.05]])] }),
};

/** 全部音效各来一遍，预先算波形用；常用的排前面 */
export function allEffects(): (() => Note[])[] {
  return ['F', 'C'].map(scaleOf).flatMap((s) => [
    () => FX.place(s).notes,
    () => FX.coin(s, false).notes,
    () => [2, 3, 4].flatMap((l) => FX.upgrade(s, l).notes),
    () => (Object.keys(HITS) as KindId[]).flatMap((k) => Array.from({ length: 32 }, (_, i) => FX.hit(s, false, k, 0.9, i).notes).flat()),
    () => Array.from({ length: 12 }, (_, i) => [...FX.sweep(s, i + 1).notes, ...FX.streak(s, i + 1, i === 7).notes]).flat(),
    () => FX.evolve(s).notes,
    () => (['corner', 'fresh', 'bulk', 'flagship'] as const).flatMap((w) => [...FX.alarm(s, w).notes, ...FX.trick(s, w).notes]),
    () => FX.top(s, true).notes,
    () => FX.upgrade(s, 5).notes,
    () => [FX.shout(s), FX.ready(s), FX.parcel(s), FX.unpack(s), FX.warn(s), ...[2, 3, 4, 5].map((l) => FX.lift(s, l)), FX.lost(s), FX.gold(s), FX.coin(s, true), FX.star(s, 2), FX.order(s), FX.freeze(s), FX.risk(s), FX.bell(s), FX.no(s), FX.over(s), FX.tap(s)].flatMap((e) => e.notes),
  ]);
}
