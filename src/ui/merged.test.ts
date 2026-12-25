import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Battle } from '../game/battle';
import { LEVELS } from '../game/levels';
import { getSave, patchSave, reloadSave } from '../game/save';
import { savedRun, useStore } from '../game/store';
import { bossCard, nextUnlock, THEMES } from './codex';
import { canHard, hardExists, hasCrown, perkFrom, startLevel, twistOf } from './coming';
import { TopBar } from './Hud';
import { Menu } from './Menu';
import { Newcomer, Panel } from './Panel';
import { ResultSheet } from './Result';
import { leave, runName } from './run';
import { Dex } from './Shelves';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
  reloadSave();
  useStore.getState().toMenu();
});
afterEach(() => vi.unstubAllGlobals());
const words = (el: ReactElement) => {
  Object.assign(useStore.getInitialState(), useStore.getState());
  return renderToStaticMarkup(el).replace(/<svg.*?<\/svg>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
};
const stars = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3]));
const battle = (): Battle => useStore.getState().battle!;
const win = () => {
  const b = battle();
  b.wave = b.def.waves;
  b.phase = 'won';
  useStore.getState().finish();
  return words(createElement(ResultSheet, { b }));
};

/** 用真规则走一遍，不造假。规则那边还没合进来时整组跳过 */
describe.runIf(hardExists())('第四轮规则接上以后', () => {
  it('难一档：首页切换、开局、接着打、过关得皇冠', () => {
    patchSave({ runs: 5, stars: stars(3) });
    expect([1, 3, 4].map(canHard)).toEqual([true, true, false]);
    useStore.setState({ level: 3 });
    expect(words(createElement(Menu))).toContain(twistOf(3)!.desc);
    startLevel(3, true);
    expect(words(createElement(Newcomer, { b: battle() }))).toContain(`难一档 · ${twistOf(3)!.name}`);
    const b = battle();
    b.wave = 2;
    b.phase = 'wave';
    b.served = 9;
    expect(words(createElement(TopBar, { b }))).toContain(twistOf(3)!.name);
    leave(b);
    expect(runName()).toBe('第 3 关难一档');
    // 选着同一关的普通局：旁边那个按钮是换成普通的第 3 关
    useStore.getState().resume();
    expect(savedRun()).not.toBeNull();
    const s = win();
    expect(hasCrown(3)).toBe(true);
    expect(s).toContain('皇冠 1/20');
    expect(s).toContain(`「${twistOf(3)!.name}」难不倒你`);
    expect(getSave().stars[3]).toBe(3);
  });
  it('规矩、老板的话都短，二十关每关都有', () => {
    for (const l of LEVELS) {
      const t = twistOf(l.id)!;
      expect(t.desc.length).toBeLessThanOrEqual(16);
      expect(t.name.length).toBeLessThanOrEqual(6);
    }
    for (const t of THEMES) for (const s of [bossCard(t).text, bossCard(t).answer]) expect(s.length).toBeLessThanOrEqual(16);
    expect(new Set(THEMES.map((t) => bossCard(t).name)).size).toBe(4);
  });
  it('璀璨：第 5 关打完说一声，第 6 关开门前说一声；头五关两件黄金的卡不写能合', () => {
    patchSave({ stars: stars(4) });
    startLevel(5);
    const b = battle();
    b.bays[0] = { id: 1, kind: 'snack', tier: 4, paid: 20, cool: 0, stun: 0, hot: 0, sold: 0, hits: 0, sig: false } as Battle['bays'][number];
    b.offers = [{ kind: 'snack', tier: 4 }] as Battle['offers'];
    expect(words(createElement(Panel, { b }))).not.toContain('能合');
    expect(win()).toContain('往后能合出璀璨了');
    startLevel(6);
    expect(words(createElement(Newcomer, { b: battle() }))).toContain('能合出璀璨了');
  });
  it('新东西隔一两关就有一样，过关时讲一句', () => {
    let quiet = 0;
    for (let n = 1; n < LEVELS.length; n++) {
      patchSave({ stars: stars(n - 1) });
      if (nextUnlock() && !nextUnlock()!.text.startsWith('再过 1 关')) expect(++quiet).toBeLessThanOrEqual(1);
      else quiet = 0;
    }
    patchSave({ stars: stars(10) });
    expect(perkFrom('echo')).toBeGreaterThan(1);
    startLevel(perkFrom('echo') - 1);
    expect(win()).toContain('新本事：返场大促');
    expect(words(createElement(Dex, { close: () => undefined, first: 'perk' }))).toContain('难一档的规矩');
  });
});
