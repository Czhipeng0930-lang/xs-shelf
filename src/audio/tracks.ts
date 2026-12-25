/**
 * 全部曲子，都是给这家店现写的。
 * 店里那几首都在 F 大调 / D 小调这一家，换歌时音高接得上，音效也不用换调。
 */
import type { Beat, Part, Section, Track } from './score';

const REST = '-/16';

const BRUSHES: Beat = { kick: 'o.........o.....', brush: '....x.-.....x.--', shaker: 'o.-.o.-.o.-.o.-.' };
const BRUSHES_SOFT: Beat = { kick: 'o...............', brush: '....o.......o...', shaker: '-...-...-...-...' };
const BRUSH_FILL: Beat = { brush: '....x.-...o.xoxo', swell: '-...............' };

const pad = (vol: number): Part => ({ inst: 'pad', vol, bars: ['x...............'], floor: 55, len: 15 });
const pluck = (vol: number): Part => ({ inst: 'kalimba', vol, bars: ['..0.2...1.3...2.', '..0.2...3.1..2..'], floor: 57 });
const roll = (vol: number): Part => ({ inst: 'piano', vol, bars: ['0...2.1.3...2.1.', '0...2.1.4.3.2.1.'], floor: 53, len: 5 });

// ---------- 首页：八音盒 ----------
const MENU_A: Section = {
  chords: ['Cmaj7', 'Em7', 'Fmaj7', 'G', 'Am7', 'Fmaj7', 'Dm7 G7', 'C6'],
  tune: [
    'G4/4 C5/2 E5/2 D5/4 C5/4',
    'B4/4 E5/2 G5/2 E5/8',
    'A4/4 C5/2 F5/2 E5/4 C5/4',
    'D5/6 E5/2 D5/8',
    'C5/4 E5/2 A5/2 G5/4 E5/4',
    'F5/4 E5/2 C5/2 A4/8',
    'D5/3 F5/3 E5/2 D5/4 B4/4',
    'C5/10 -/6',
  ],
  lead: { inst: 'box', vol: 0.24 },
  parts: [roll(0.085), pad(0.035)],
  bass: { inst: 'bass', vol: 0.2, bars: ['R.......5.......', 'R.......5.....R.'] },
  beat: BRUSHES_SOFT,
};
const MENU_B: Section = {
  ...MENU_A,
  chords: ['Fmaj7', 'Em7', 'Dm7', 'Cmaj7', 'Fmaj7', 'Em7 Am7', 'Dm7', 'G7'],
  tune: [
    'A5/6 G5/2 E5/4 C5/4',
    'G5/6 E5/2 B4/8',
    'F5/6 E5/2 D5/4 A4/4',
    'E5/8 G4/4 C5/4',
    'A5/4 C6/4 B5/2 A5/2 G5/4',
    'G5/3 E5/3 B4/2 C5/4 E5/4',
    'D5/4 F5/4 A5/4 F5/4',
    'G5/6 F5/2 D5/4 B4/4',
  ],
  lead: { inst: 'vibes', vol: 0.2 },
  parts: [pluck(0.09), pad(0.04)],
  beat: { ...BRUSHES_SOFT, rim: '......-.......-.' },
  fill: BRUSH_FILL,
};

export const TRACK_MENU: Track = {
  id: 'menu',
  name: '门口的八音盒',
  bpm: 84,
  key: 'C',
  gain: 1.1,
  snap: 4,
  loop: [MENU_A, MENU_B],
};

// ---------- 平时营业：木琴散步 ----------
const SHOP_A: Section = {
  chords: ['Fmaj7', 'Dm7', 'Bbmaj7', 'C7', 'Fmaj7', 'Am7 Dm7', 'Gm7 C7', 'F6'],
  tune: [
    'A4/3 C5/3 F5/2 E5/2 C5/2 -/4',
    'D5/3 F5/3 A5/2 G5/4 F5/4',
    'D5/2 F5/2 D5/2 Bb4/2 A4/4 -/4',
    'G4/3 A4/3 Bb4/2 C5/6 -/2',
    'A4/3 C5/3 F5/2 E5/2 C5/2 E5/2 G5/2',
    'A5/4 G5/2 E5/2 F5/4 D5/4',
    'Bb4/2 D5/2 F5/2 D5/2 E5/3 G5/3 Bb5/2',
    'A5/6 F5/2 -/8',
  ],
  lead: { inst: 'marimba', vol: 0.27 },
  parts: [pluck(0.09)],
  bass: { inst: 'bass', vol: 0.22, bars: ['R.....R.5.......', 'R.....5.R...5...'] },
  beat: BRUSHES,
  fill: BRUSH_FILL,
};
const SHOP_B: Section = {
  ...SHOP_A,
  chords: ['Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'C7', 'Fmaj7', 'Bb C'],
  tune: [
    'D5/6 F5/2 A5/4 F5/4',
    'G5/6 E5/2 C5/8',
    'C5/6 E5/2 G5/4 E5/4',
    'F5/4 E5/2 D5/2 A4/8',
    'Bb4/3 D5/3 G5/2 F5/4 D5/4',
    'E5/3 C5/3 D5/2 E5/4 G5/4',
    'F5/4 A5/4 C6/4 A5/4',
    'G5/4 F5/2 D5/2 C5/4 -/4',
  ],
  lead: { inst: 'flute', vol: 0.12, hold: true },
  parts: [roll(0.09), pad(0.03)],
};

export const TRACK_SHOP: Track = {
  id: 'shop',
  name: '下午两点的店',
  bpm: 96,
  key: 'F',
  swing: 0.12,
  gain: 1,
  snap: 4,
  loop: [
    SHOP_A,
    SHOP_B,
    { ...SHOP_A, lead: { inst: 'kalimba', vol: 0.24 }, double: { inst: 'vibes', vol: 0.07, shift: 12 }, parts: [roll(0.09), pad(0.03)], beat: { ...BRUSHES, rim: '...-..-...-..-..' } },
    { ...SHOP_B, lead: { inst: 'vibes', vol: 0.19 }, parts: [pluck(0.1), pad(0.03)], bass: { inst: 'bass', vol: 0.22, bars: ['R...5...O...5...', 'R...5...O.5.R...'] } },
  ],
};

// ---------- 无尽、每日：热闹一点 ----------
const BUSY: Beat = { kick: 'x.....o.x.....o.', rim: '..o..o....o.o...', shaker: 'o-x-o-x-o-x-o-x-' };
const BUSTLE_A: Section = {
  chords: ['Cmaj7', 'Am7', 'Dm7', 'G7', 'Em7', 'Am7', 'Dm7 G7', 'C6'],
  tune: [
    'E5/2 G5/2 -/2 E5/2 C5/2 D5/2 E5/4',
    'A4/2 C5/2 -/2 E5/2 D5/4 C5/4',
    'F5/2 A5/2 -/2 F5/2 D5/2 E5/2 F5/4',
    'G5/2 F5/2 D5/2 B4/2 G4/4 -/4',
    'E5/2 G5/2 -/2 B5/2 A5/2 G5/2 E5/4',
    'C6/2 B5/2 A5/2 E5/2 G5/4 E5/4',
    'F5/2 E5/2 D5/2 A4/2 B4/2 D5/2 G5/2 F5/2',
    'E5/4 C5/4 -/8',
  ],
  lead: { inst: 'marimba', vol: 0.25 },
  parts: [{ inst: 'piano', vol: 0.07, bars: ['x..x..x...x.x...', '..x..x..x..x....'], floor: 55, len: 2 }],
  bass: { inst: 'bass', vol: 0.23, bars: ['R.....5.O.....5.', 'R.....R.5.....R.'] },
  beat: BUSY,
  fill: { brush: '........o.o.xoxx', swell: '-...............' },
};
const BUSTLE_B: Section = {
  ...BUSTLE_A,
  chords: ['Fmaj7', 'G', 'Em7', 'Am7', 'Fmaj7', 'Dm7', 'G7', 'G7'],
  tune: [
    'A5/6 G5/2 F5/4 E5/4',
    'D5/4 G5/4 B5/8',
    'G5/6 F5/2 E5/4 D5/4',
    'C5/4 E5/4 A5/8',
    'A5/3 C6/3 A5/2 G5/4 F5/4',
    'F5/3 A5/3 F5/2 E5/4 D5/4',
    'D5/2 E5/2 F5/2 G5/2 A5/2 B5/2 D6/4',
    'B5/4 G5/4 -/8',
  ],
  lead: { inst: 'vibes', vol: 0.18 },
  parts: [{ inst: 'kalimba', vol: 0.1, bars: ['0.2.1.3.2.1.3.2.', '0.2.3.1.2.3.4.2.'], floor: 60 }, pad(0.03)],
};

export const TRACK_BUSTLE: Track = {
  id: 'bustle',
  name: '夜市不打烊',
  bpm: 112,
  key: 'C',
  swing: 0.06,
  gain: 0.95,
  snap: 4,
  loop: [BUSTLE_A, BUSTLE_B, { ...BUSTLE_A, lead: { inst: 'flute', vol: 0.12, hold: true }, double: { inst: 'marimba', vol: 0.1 } }, { ...BUSTLE_B, lead: { inst: 'box', vol: 0.2 } }],
};

// ---------- 忙不过来了：拨弦小跑 ----------
const TROT: Beat = { kick: 'x...o...x..o....', brush: '....x..-....x.-.', shaker: 'o-o-o-o-o-o-o-o-' };
const TENSE_A: Section = {
  chords: ['Dm', 'Dm7', 'Bb', 'C', 'Dm', 'F', 'Gm7', 'Am7'],
  tune: [
    'D5/2 -/2 F5/2 D5/2 A5/2 -/2 G5/2 F5/2',
    'E5/2 -/2 F5/2 E5/2 D5/4 A4/4',
    'D5/2 -/2 F5/2 Bb5/2 A5/2 -/2 F5/2 D5/2',
    'E5/2 G5/2 C6/2 G5/2 E5/4 -/4',
    'D5/2 -/2 F5/2 D5/2 A5/2 -/2 D6/2 C6/2',
    'A5/2 -/2 C6/2 A5/2 F5/4 C5/4',
    'Bb4/2 D5/2 G5/2 Bb5/2 A5/2 G5/2 F5/2 D5/2',
    'E5/4 C5/2 E5/2 A4/4 -/4',
  ],
  lead: { inst: 'marimba', vol: 0.25 },
  parts: [{ inst: 'pizz', vol: 0.12, bars: ['0.1.2.1.0.1.2.1.', '0.1.2.1.3.2.1.2.'], floor: 57 }],
  bass: { inst: 'bass', vol: 0.25, bars: ['R..R..R.R..R..5.', 'R..R..R.5..5..R.'] },
  beat: TROT,
  fill: { tom: '........o..o..x.', brush: '....x...x.o.xoxx' },
};
const TENSE_B: Section = {
  ...TENSE_A,
  chords: ['Bb', 'C', 'Am7', 'Dm', 'Bb', 'C', 'Dm', 'Dm'],
  tune: [
    'F5/3 D5/3 F5/2 Bb5/4 A5/4',
    'G5/3 E5/3 G5/2 C6/4 Bb5/4',
    'A5/3 E5/3 G5/2 A5/4 C6/4',
    'D6/4 A5/2 F5/2 D5/4 -/4',
    'F5/3 D5/3 F5/2 Bb5/2 C6/2 D6/4',
    'C6/3 G5/3 E5/2 G5/2 A5/2 C6/4',
    'D6/2 C6/2 A5/2 F5/2 G5/2 F5/2 D5/2 C5/2',
    'D5/4 -/2 A4/2 D5/4 -/4',
  ],
  lead: { inst: 'piano', vol: 0.2 },
  double: { inst: 'box', vol: 0.06, shift: 12 },
};

export const TRACK_TENSE: Track = {
  id: 'tense',
  name: '忙不过来了',
  bpm: 120,
  key: 'F',
  gain: 0.95,
  snap: 4,
  loop: [TENSE_A, TENSE_B, { ...TENSE_A, lead: { inst: 'kalimba', vol: 0.25 }, double: { inst: 'reed', vol: 0.035, shift: -12, hold: true } }, { ...TENSE_B, lead: { inst: 'marimba', vol: 0.25 } }],
};

// ---------- 大老板：大肚子踱步 ----------
const STOMP: Beat = { kick: 'x.......x.......', tom: '......o.......oo', clap: '....x.......x...', shaker: '-.o.-.o.-.o.-.o.' };
const BOSS_A: Section = {
  chords: ['Dm', 'Dm', 'Bb', 'Am', 'Gm', 'Dm', 'Bb C', 'Dm'],
  tune: [
    'D4/2 D4/2 -/2 A4/2 G4/2 F4/2 E4/2 F4/2',
    'D4/4 -/4 D4/2 F4/2 A4/4',
    'Bb4/2 Bb4/2 -/2 D5/2 C5/2 Bb4/2 A4/2 G4/2',
    'A4/4 E4/4 -/8',
    'G4/2 G4/2 -/2 D5/2 C5/2 Bb4/2 A4/2 Bb4/2',
    'A4/4 F4/4 D4/4 -/4',
    'Bb4/2 D5/2 F5/2 D5/2 C5/2 E5/2 G5/2 E5/2',
    'D5/4 A4/2 F4/2 D4/4 -/4',
  ],
  lead: { inst: 'reed', vol: 0.1, hold: true },
  double: { inst: 'marimba', vol: 0.14 },
  parts: [{ inst: 'pizz', vol: 0.11, bars: ['..x...x...x...x.', '..x...x...x.x.x.'], floor: 57 }],
  bass: { inst: 'tuba', vol: 0.17, bars: ['R...5...R...5...', 'R...5...R.R.5...'], len: 2.4 },
  beat: STOMP,
  fill: { tom: '....o.o.x.o.xoxx', crash: '-...............' },
};
const BOSS_B: Section = {
  ...BOSS_A,
  chords: ['Gm', 'Dm', 'Bb', 'F', 'Gm', 'Am', 'Bb', 'C'],
  tune: [
    'D5/3 Bb4/3 D5/2 G5/4 F5/4',
    'F5/3 D5/3 F5/2 A5/8',
    'F5/3 D5/3 Bb4/2 D5/4 F5/4',
    'C5/4 A4/4 F4/4 -/4',
    'G4/2 Bb4/2 D5/2 G5/2 F5/2 D5/2 Bb4/2 G4/2',
    'A4/2 C5/2 E5/2 A5/2 G5/2 E5/2 C5/2 A4/2',
    'Bb4/2 D5/2 F5/2 Bb5/2 A5/2 F5/2 D5/2 Bb4/2',
    'C5/2 E5/2 G5/2 C6/2 -/2 G4/2 A4/2 C5/2',
  ],
  lead: { inst: 'marimba', vol: 0.24 },
  double: { inst: 'reed', vol: 0.05, shift: -12, hold: true },
};

export const TRACK_BOSS: Track = {
  id: 'boss',
  name: '大老板驾到',
  bpm: 126,
  key: 'F',
  gain: 0.95,
  snap: 2,
  loop: [BOSS_A, BOSS_B, { ...BOSS_A, parts: [{ inst: 'pizz', vol: 0.12, bars: ['0.1.2.1.0.1.2.1.'], floor: 57 }], double: { inst: 'piano', vol: 0.13, shift: 12 } }, { ...BOSS_B, lead: { inst: 'piano', vol: 0.2 } }],
};

// ---------- 过关：先放炮，再哼着歌收摊 ----------
export const TRACK_WIN: Track = {
  id: 'win',
  name: '今天卖光啦',
  bpm: 108,
  key: 'F',
  swing: 0.08,
  gain: 0.92,
  snap: 1,
  intro: [
    {
      chords: ['F', 'Bb C', 'F', 'F6'],
      tune: ['C5/2 F5/2 A5/2 C6/6 A5/2 C6/2', 'D6/4 Bb5/4 C6/4 G5/4', 'F6/8 C6/2 A5/2 F5/4', REST],
      lead: { inst: 'vibes', vol: 0.24 },
      double: { inst: 'marimba', vol: 0.2 },
      parts: [{ inst: 'piano', vol: 0.12, bars: ['x...x..xx.......', 'x...x...x...x.x.', 'x..x..x.x.......', '0.1.2.3.4.5.6...'], floor: 57 }],
      bass: { inst: 'bass', vol: 0.25, bars: ['R...R..RR.....5.', 'R...5...R...5...', 'R..R..R.R.......', 'R...............'] },
      beat: { kick: 'x...x..xx.......', clap: '....x.......x...', shaker: 'o-o-o-o-o-o-o-o-' },
      fill: { kick: 'x...............', clap: '................', shaker: '................', crash: 'o...............' },
    },
  ],
  loop: [
    { ...SHOP_A, lead: { inst: 'box', vol: 0.22 }, parts: [roll(0.09), pad(0.03)], beat: BRUSHES_SOFT },
    { ...SHOP_B, lead: { inst: 'vibes', vol: 0.18 }, parts: [pluck(0.09), pad(0.03)], beat: BRUSHES_SOFT },
  ],
};

// ---------- 没守住 / 打烊：慢下来，不难过 ----------
const NIGHT_A: Section = {
  chords: ['Bbmaj7', 'Fmaj7', 'Gm7', 'Dm7', 'Bbmaj7', 'Am7', 'Gm7', 'C7', 'Bbmaj7', 'Am7 Dm7', 'Gm7 C7', 'F6'],
  tune: [
    'D5/6 C5/2 A4/8',
    'C5/6 A4/2 F4/8',
    'Bb4/4 D5/4 F5/4 D5/4',
    'A4/12 -/4',
    'D5/6 F5/2 A5/4 G5/4',
    'E5/6 D5/2 C5/8',
    'D5/4 Bb4/4 G4/4 Bb4/4',
    'C5/8 E4/4 G4/4',
    'D5/4 F5/4 C6/4 A5/4',
    'G5/4 E5/4 F5/4 D5/4',
    'Bb4/4 D5/4 E5/4 G5/4',
    'F5/10 -/6',
  ],
  lead: { inst: 'piano', vol: 0.22 },
  parts: [{ inst: 'kalimba', vol: 0.08, bars: ['..0.1.2.3.2.1...', '..0.2.1.3...2...'], floor: 57 }, pad(0.04)],
  bass: { inst: 'bass', vol: 0.2, bars: ['R.........5.....'] },
  beat: { brush: '....-.......-...', shaker: '-.......-.......' },
};

export const TRACK_NIGHT: Track = {
  id: 'night',
  name: '拉下卷帘门',
  bpm: 76,
  key: 'F',
  gain: 1.25,
  snap: 1,
  loop: [NIGHT_A, { ...NIGHT_A, lead: { inst: 'vibes', vol: 0.17 }, parts: [roll(0.08), pad(0.045)] }],
};

export const TRACKS = { menu: TRACK_MENU, shop: TRACK_SHOP, bustle: TRACK_BUSTLE, tense: TRACK_TENSE, boss: TRACK_BOSS, win: TRACK_WIN, night: TRACK_NIGHT } as const;
export type TrackId = keyof typeof TRACKS;
