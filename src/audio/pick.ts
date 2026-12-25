import type { TrackId } from './tracks';

export interface Scene {
  screen: 'menu' | 'battle' | 'result';
  mode: 'level' | 'daily' | 'endless';
  wave: number;
  waves: number;
  hearts: number;
  heartsMax: number;
  /** 老板正在店里 */
  boss: boolean;
  /** true 过关，false 没守住，null 还在打 */
  won: boolean | null;
}

/** 现在该放哪首 */
export function pickTrack(s: Scene): TrackId {
  if (s.screen === 'menu') return 'menu';
  if (s.won !== null) return s.won ? 'win' : 'night';
  if (s.screen === 'result') return 'night';
  if (s.boss) return 'boss';
  // 口碑只剩四成：满 5 颗就是剩 2 颗，跟界面上变红的时机一样
  if (s.hearts > 0 && s.hearts <= s.heartsMax * 0.4) return 'tense';
  // 没有尽头的局每 5 波来一位老板，来之前那一波开始绷紧
  if (s.waves > 100) return s.wave >= 9 && s.wave % 5 === 4 ? 'tense' : 'bustle';
  // 最后三成的波次
  if (s.wave > 1 && s.wave > s.waves * 0.7) return 'tense';
  return s.mode === 'level' ? 'shop' : 'bustle';
}
