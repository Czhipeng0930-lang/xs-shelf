import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Battle } from '../game/battle';
import { BOONS, RISK_IDS } from '../game/perks';
import { patchSave, reloadSave } from '../game/save';
import { useStore } from '../game/store';
import { TopBar } from './Hud';
import { Menu } from './Menu';
import { Panel } from './Panel';
import { ResultSheet } from './Result';
import { Dex, Shelves } from './Shelves';
import { Pause, PerkPick, PleaSheet } from './Sheets';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) });
  reloadSave();
  useStore.getState().toMenu();
});
afterEach(() => vi.unstubAllGlobals());
/** 没有浏览器，按服务端那套画一遍；服务端只读初始状态，所以先把现在的抄进去 */
const draw = (el: ReactElement) => {
  Object.assign(useStore.getInitialState(), useStore.getState());
  return renderToStaticMarkup(el).replace(/<svg.*?<\/svg>/g, '');
};
const words = (el: ReactElement) => draw(el).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const open = (level: number): Battle => {
  useStore.getState().start('level', level);
  return useStore.getState().battle!;
};

describe('界面', () => {
  it('第一次来首页只有开门；打过一局才有目标和别的玩法', () => {
    expect(words(createElement(Menu))).toContain('开门营业');
    expect(words(createElement(Menu))).not.toContain('每日');
    patchSave({ runs: 1, counts: { merges: 9 } });
    const s = words(createElement(Menu));
    for (const t of ['每日', '无尽', '货架', '图鉴', '领 12 张', '招呼 300 位顾客']) expect(s).toContain(t);
  });

  it('波数多就画一条，不画一串点', () => {
    const b = open(20);
    b.wave = 12;
    expect(draw(createElement(TopBar, { b })).match(/<i /g)?.length).toBe(3);
    b.phase = 'wave';
    b.order = { id: 1, kind: 'merge', need: 2, have: 1, reward: 'coins', t: 10, life: 14, coins: 14 };
    expect(words(createElement(TopBar, { b }))).toMatch(/合成 2 次 1\/2 ¥14/);
  });

  it('叫不了的时候说清为什么', () => {
    const b = open(5);
    b.phase = 'wave';
    b.wave = 2;
    expect(words(createElement(Panel, { b }))).toContain('清完挑本事');
    b.wave = 5;
    expect(words(createElement(Panel, { b }))).toContain('清完厂家来送');
    b.wave = 8;
    expect(words(createElement(Panel, { b }))).toContain('最后一波');
  });

  it('挑本事标出离变身多近；冒险牌说清得失，口碑不够就按不动', () => {
    const b = open(5);
    b.coins = 999;
    b.buy(0);
    const s = b.bays.find(Boolean)!;
    b.phase = 'perk';
    b.wave = 4;
    b.choice = [s.kind, 'heart', 'set'];
    expect(words(createElement(PerkPick, { b }))).toContain('合到旗舰就能变身');
    s.tier = 3;
    expect(words(createElement(PerkPick, { b }))).toContain('挑了马上能变身');
    for (const r of RISK_IDS) {
      b.risk = r;
      expect(words(createElement(PerkPick, { b }))).toMatch(/得.+赔/);
    }
    b.risk = 'loan';
    expect(words(createElement(PerkPick, { b }))).toContain(`¥${b.loanCoins}`);
    b.risk = 'dare';
    b.hearts = 2;
    expect(draw(createElement(PerkPick, { b }))).toContain('disabled');
  });

  it('输了说清差多少，三样帮手就是开局按钮', () => {
    const b = open(5);
    b.wave = 7;
    b.hearts = 0;
    b.phase = 'down';
    b.leaks = { boss: 1, fast: 2 };
    b.lastLeak = { kind: 'boss', short: 0.08 };
    expect(words(createElement(PleaSheet, { b }))).toContain('大老板只差 8% 就买够了');
    b.giveUp();
    useStore.getState().finish();
    const s = words(createElement(ResultSheet, { b }));
    expect(s).toContain('还差 2 波就过关');
    expect(s).toContain('大老板漏了 1 位');
    for (const id of useStore.getState().result!.boons) expect(s).toContain(BOONS[id].name);
    expect(s).toContain('不用帮手，再来一局');
  });

  it('其余几页都画得出来', () => {
    const b = open(1);
    expect(words(createElement(Pause, { b }))).toContain('继续营业');
    b.wave = b.def.waves;
    b.phase = 'won';
    useStore.getState().finish();
    expect(words(createElement(ResultSheet, { b }))).toContain('下一关');
    patchSave({ dex: { snack: { tier: 4, sig: true } } });
    expect(words(createElement(Dex, { close: () => undefined }))).toContain('爆米花机');
    expect(words(createElement(Shelves, { close: () => undefined }))).toContain('留在家');
  });
});
