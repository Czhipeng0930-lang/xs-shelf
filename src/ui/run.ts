import type { Battle } from '../game/battle';
import { dailySeed } from '../game/rng';
import { getSave, readRun } from '../game/save';
import { savedRun, useStore } from '../game/store';

/** 打到一半的每日挑战是哪天的（20270101 这样）；不是每日就是 null。savedRun() 自己带了 day 就用它的，到时候这个函数可以删 */
export function savedDay(): number | null {
  const r = savedRun() as (ReturnType<typeof savedRun> & { day?: number | null }) | null;
  if (r?.mode !== 'daily') return null;
  if (typeof r.day === 'number') return r.day;
  try {
    const seed = (JSON.parse(readRun() ?? 'null') as { battle?: { seed?: unknown } } | null)?.battle?.seed;
    return typeof seed === 'number' ? seed : null;
  } catch {
    return null;
  }
}

const dayOf = (seed: number) => Date.UTC(Math.floor(seed / 10000), (Math.floor(seed / 100) % 100) - 1, seed % 100) / 86400000;
/** 今天的不用说；昨天的说昨天；再早就报日子 */
export function dayWord(seed: number, today = dailySeed()): string {
  if (seed === today) return '';
  return dayOf(today) - dayOf(seed) === 1 ? '昨天' : `${Math.floor(seed / 100) % 100} 月 ${seed % 100} 日`;
}

/** 首页怎么称呼打到一半的那局 */
export function runName(): string {
  const r = savedRun();
  if (!r) return '';
  if (r.mode === 'level') return `第 ${r.level} 关`;
  if (r.mode === 'endless') return '无尽营业';
  const day = savedDay();
  const word = day === null ? '' : dayWord(day);
  return word ? `${word}的每日` : '今天的每日';
}

/** 回首页，这一局原样留着，下回接着打。还没开门的没什么可留；写不进存档就照老办法结账 */
export function leave(b: Battle) {
  if (!b.over && b.wave > 0) {
    // 存哪儿、怎么存是规则那边的事，这里只让它现在就存一份
    b.onMark?.();
    if (savedRun()) {
      b.onMark = null;
      useStore.setState((s) => ({ screen: 'menu', battle: null, result: null, paused: false, holding: null, tick: s.tick + 1 }));
      return;
    }
  }
  useStore.getState().toMenu();
}

/** 那一局不要了：当场结账，拿了几张券说一声 */
export function dropOld() {
  const had = getSave().tickets;
  useStore.getState().dropRun();
  const n = getSave().tickets - had;
  if (n > 0) useStore.getState().showToast(`上一局结了账，拿到 ${n} 张券`);
}
