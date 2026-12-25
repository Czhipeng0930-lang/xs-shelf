import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RULES, type Battle } from '../game/battle';
import { KINDS, type KindId, type Tier } from '../game/kinds';
import { levelDef } from '../game/levels';
import { BOONS, RISK_IDS } from '../game/perks';
import { patchSave, reloadSave } from '../game/save';
import { useStore } from '../game/store';
import * as contract from './contract';
import { hintOf } from './hints';
import { TopBar } from './Hud';
import { Menu } from './Menu';
import { Panel } from './Panel';
import { ResultSheet } from './Result';
import { Dex, Shelves } from './Shelves';
import { Pause, PerkPick, PerkSheet, PleaSheet } from './Sheets';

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
    b.waveT = 5;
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
    expect(words(createElement(Panel, { b }))).toContain('清完厂家送升级');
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
    const plea = words(createElement(PleaSheet, { b }));
    expect(plea).toContain('大老板只差 8% 就买够了');
    // 求情页和结算页数波数的办法一样
    expect(plea).toContain('还差 2 波过关');
    expect(plea).toContain('最后走掉的那几位劝回来');
    b.giveUp();
    useStore.getState().finish();
    const s = words(createElement(ResultSheet, { b }));
    expect(s).toContain('还差 2 波就过关');
    expect(s).toContain('漏了 1 位。大促留到大老板进门再放');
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

  it('打到一半的局：首页主按钮是接着打，旁边一个不要了；换了关就能直接开那一关', () => {
    patchSave({ runs: 3, stars: { 1: 3, 2: 2, 3: 1 } });
    const store = { savedRun: () => ({ mode: 'level', level: 3, wave: 5, name: '下班高峰' }) };
    const run = vi.spyOn(contract, 'savedRun').mockImplementation(store.savedRun as typeof contract.savedRun);
    useStore.setState({ level: 3 });
    let s = words(createElement(Menu));
    expect(s).toContain('接着打 第 3 关 第 5 波');
    expect(s).toContain('不要了');
    expect(s).not.toContain('开始第');
    useStore.setState({ level: 2 });
    s = words(createElement(Menu));
    expect(s).toContain('打第 2 关');
    run.mockRestore();
    expect(words(createElement(Menu))).toContain('开始第 2 关');
  });

  it('首页选中的那一关，底下写着打法', () => {
    patchSave({ runs: 1, stars: { 1: 3 } });
    useStore.setState({ level: 2 });
    expect(words(createElement(Menu))).toContain(levelDef(2).hint);
  });

  it('同一关连输三次：说清照顾什么，再给一句带什么货架', () => {
    patchSave({ stars: { 1: 3, 2: 3, 3: 3 }, fails: { 4: 2 }, deck: ['snack', 'drink', 'promo', 'chill'] });
    const b = open(4);
    b.wave = 6;
    b.leaks = { cart: 3 };
    b.lastLeak = { kind: 'cart', short: 0.3 };
    b.phase = 'lost';
    useStore.getState().finish();
    const s = words(createElement(ResultSheet, { b }));
    expect(s).toContain('街坊都来帮你');
    expect(s).toContain('推车客难缠，带上仓储架');
  });

  it('每日成绩单：撑过几波、连打几天、带了什么、今天最好', () => {
    useStore.getState().start('daily');
    const b = useStore.getState().battle!;
    b.wave = 13;
    b.served = 40;
    b.bestStreak = 22;
    b.phase = 'lost';
    useStore.getState().finish();
    const s = words(createElement(ResultSheet, { b }));
    expect(s).toMatch(/撑过 12 波/);
    expect(s).toMatch(/1 连打天数 12 今天最好 ×22 最长连招/);
    for (const k of b.deck) expect(s).toContain(KINDS[k].name);
  });

  it('连挑两项：第二张写着再挑一项', () => {
    const b = open(5);
    b.phase = 'perk';
    b.choice = ['lucky', 'jump', 'heart'];
    expect(words(createElement(PerkSheet, { b, again: false }))).toContain('挑一项本事');
    expect(words(createElement(PerkSheet, { b, again: true }))).toContain('再挑一项');
  });

  it('厂家来了，底下的按钮叫人先点货架；三样全要以后不再许诺挑本事', () => {
    const b = open(5);
    b.wave = 5;
    b.phase = 'gift';
    expect(words(createElement(Panel, { b }))).toContain('先点货架升一级');
    b.wave = 4;
    b.phase = 'perk';
    b.risk = 'dare';
    b.choice = ['lucky', 'jump', 'thrift'];
    b.hearts = 5;
    expect(b.gamble()).toBe(true);
    b.wave = 6;
    b.phase = 'wave';
    expect(words(createElement(Panel, { b }))).not.toContain('清完挑本事');
  });
});

describe('小字和规则对得上', () => {
  const put = (b: Battle, kind: KindId, tier: Tier) => {
    const i = b.bays.findIndex((s, n) => !s && b.rented[n]);
    b.bays[i] = { id: 900 + i, kind, tier, paid: 20, cool: 0, stun: 0, hot: 0, sold: 0, hits: 0, sig: false };
    return i;
  };
  it('财大气粗、小店精神、好评返场', () => {
    const b = open(5);
    b.coins = 200;
    const i = put(b, 'snack', 3);
    const bare = b.powerOf(i);
    b.perks = ['cash'];
    const pct = Math.round((b.powerOf(i) / bare - 1) * 100);
    b.perks = [];
    expect(hintOf(b, 'cash')?.text).toBe(`手上 ¥200，现在加 ${pct}%`);
    // 旗舰也算小店精神
    expect(hintOf(b, 'small')?.text).toBe('店里有 1 件用得上');
    b.hearts = 3;
    expect(hintOf(b, 'heart')?.text).toBe('口碑现在 3/5，马上回满');
  });
  it('成排、独一件、金碧辉煌照规则数', () => {
    const b = open(8);
    put(b, 'snack', 1);
    put(b, 'snack', 2);
    put(b, 'drink', 1);
    expect(hintOf(b, 'single')?.text).toBe('店里有 1 件用得上');
    expect(hintOf(b, 'set')?.text).toBe('再摆一件就成排');
    expect(hintOf(b, 'shine')?.tone).toBe('dim');
    put(b, 'snack', 1);
    expect(hintOf(b, 'set')?.text).toBe('店里有 3 件用得上');
    expect(b.perks).toEqual([]);
  });
  it('写死在句子里的数，和规则一致', () => {
    expect(RULES.feverRate).toBe(3); // 全店三倍出货
    const b = open(5);
    b.phase = 'won';
    b.hearts = b.heartsMax - 1;
    expect(b.stars).toBe(3); // 口碑最多掉 1 点，就是三颗星
    b.pleaded = true;
    expect(b.stars).toBe(1); // 求过情最多一颗星
  });
});
