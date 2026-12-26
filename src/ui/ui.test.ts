import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PERK, RULES, type Battle } from '../game/battle';
import { KINDS, type KindId, type Tier } from '../game/kinds';
import { levelDef } from '../game/levels';
import { BOONS, RISK_IDS } from '../game/perks';
import { getSave, patchSave, reloadSave } from '../game/save';
import { dailySeed } from '../game/rng';
import { deckNow, savedRun, useStore } from '../game/store';
import { bossCard } from './codex';
import { aheadOf, cureOf, dropFor, hintOf } from './hints';
import { TopBar } from './Hud';
import { Menu } from './Menu';
import { Panel } from './Panel';
import { ResultSheet } from './Result';
import { dayWord, dropOld, leave, runName, savedDay } from './run';
import { Dex, Shelves } from './Shelves';
import { Pause, PerkPick, PerkSheet, PleaSheet } from './Sheets';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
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
    for (const t of ['每日', '无尽', '货架', '图鉴', '领 12 张', '招呼 150 位顾客']) expect(s).toContain(t);
  });

  it('波数多就画一条，不画一串点', () => {
    const b = open(20);
    b.wave = 12;
    b.waveT = 5;
    expect(draw(createElement(TopBar, { b })).match(/<i /g)?.length).toBe(3);
    b.phase = 'wave';
    b.order = { id: 1, kind: 'merge', need: 2, have: 1, reward: 'coins', t: 10, life: 14, coins: 14 };
    expect(words(createElement(TopBar, { b }))).toMatch(/合成 2 次 1\/2 \+14/);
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
    expect(plea).toContain(`${bossCard('corner').name}只差 8% 就买够了`);
    // 求情页和结算页数波数的办法一样
    expect(plea).toContain('还差 2 波过关');
    expect(plea).toContain('把刚走的几位劝回来');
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
    const half = open(3);
    half.wave = 5;
    half.phase = 'wave';
    half.onMark?.();
    useStore.setState({ level: 3, screen: 'menu', battle: null });
    let s = words(createElement(Menu));
    expect(s).toContain('接着打 第 3 关 · 第 5 波');
    expect(s).toContain('不要了');
    expect(s).not.toContain('开始第');
    useStore.setState({ level: 2 });
    s = words(createElement(Menu));
    expect(s).toContain('打第 2 关');
    useStore.getState().dropRun();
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

  it('每日成绩单：哪天、撑过几波、靠什么货架和本事、倒在谁手里', () => {
    useStore.getState().start('daily');
    const b = useStore.getState().battle!;
    b.wave = 13;
    b.served = 40;
    b.bestStreak = 22;
    b.bays = b.bays.map((_, i) => (i > 1 ? null : { id: i, kind: b.deck[i], tier: i ? 3 : 4, paid: 20, cool: 0, stun: 0, hot: 0, sold: 0, hits: 0, sig: false }));
    b.perks = ['heart', 'fever', 'fever', 'lucky', 'jump', 'crit'];
    b.lastLeak = { kind: 'cart', short: 0.3 };
    b.phase = 'lost';
    useStore.getState().finish();
    const s = words(createElement(ResultSheet, { b }));
    expect(s).toMatch(/\d+ 月 \d+ 日 撑过 12 波/);
    expect(s).toMatch(/×22 最长连招 12 波 今天最好 1 天 连着打/);
    expect(s).toContain(`黄金${KINDS[b.deck[0]].name} 旗舰${KINDS[b.deck[1]].name} 好评返场 大促加时 厂家直供 神来之手 +1`);
    expect(s).toContain(`全靠黄金${KINDS[b.deck[0]].name}撑场，最后没留住推车客`);
    // 不编别人的成绩
    expect(s).not.toMatch(/排名|名次|击败|超过.*%/);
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

describe('打到一半的局不会不声不响就没了', () => {
  const half = (mode: 'level' | 'daily' | 'endless', wave: number) => {
    useStore.getState().start(mode, mode === 'level' ? 7 : undefined);
    const b = useStore.getState().battle!;
    b.wave = wave;
    b.phase = 'wave';
    b.served = 60;
    return b;
  };
  it('暂停页回首页：原样留着，不结账，接回来一样', () => {
    const b = half('level', 5);
    b.waveT = 8;
    b.coins = 321;
    leave(b);
    expect(useStore.getState()).toMatchObject({ screen: 'menu', battle: null });
    expect(getSave().tickets).toBe(0);
    expect(getSave().fails[7]).toBeUndefined();
    expect(savedRun()).toMatchObject({ mode: 'level', level: 7, wave: 5 });
    expect(useStore.getState().resume()).toBe(true);
    expect(useStore.getState().battle).toMatchObject({ coins: 321, waveT: 8 });
  });
  it('还没开门就回首页：没什么可留，也不问', () => {
    useStore.getState().start('level', 1);
    leave(useStore.getState().battle!);
    expect(savedRun()).toBeNull();
    expect(useStore.getState().screen).toBe('menu');
  });
  it('不要了：结账，拿了几张券说一声', () => {
    leave(half('endless', 9));
    dropOld();
    expect(savedRun()).toBeNull();
    expect(getSave().tickets).toBeGreaterThan(0);
    expect(useStore.getState().toast).toContain(`${getSave().tickets} 张券`);
  });
  it('昨天没打完的每日，写明是昨天的', () => {
    leave(half('daily', 4));
    expect(savedDay()).toBe(dailySeed());
    expect(runName()).toBe('今天的每日');
    const raw = JSON.parse(box.get('xs-shelf-run-v1')!);
    const y = new Date();
    y.setDate(y.getDate() - 1);
    raw.battle.seed = dailySeed(y);
    box.set('xs-shelf-run-v1', JSON.stringify(raw));
    expect(runName()).toBe('昨天的每日');
    patchSave({ runs: 2 });
    const s = words(createElement(Menu));
    expect(s).toContain('接着打 昨天的每日 · 第 4 波');
    expect(s).toContain('来一局 +15');
  });
  it('日子怎么说：跨月、跨年也对', () => {
    expect(dayWord(20270101, 20270101)).toBe('');
    expect(dayWord(20261231, 20270101)).toBe('昨天');
    expect(dayWord(20270228, 20270301)).toBe('昨天');
    expect(dayWord(20270225, 20270301)).toBe('2 月 25 日');
  });
});

describe('换货架', () => {
  const all = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3]));
  it('过关解锁新货架：说清治谁、换下谁，点一下就换', () => {
    patchSave({ stars: all(2), deck: ['snack', 'drink', 'promo', 'chill'] });
    const b = open(3);
    b.sold = { snack: 50, drink: 900, promo: 400, chill: 300 };
    b.wave = b.def.waves;
    b.phase = 'won';
    useStore.getState().finish();
    expect(useStore.getState().result?.unlock).toBe('bulk');
    const s = words(createElement(ResultSheet, { b }));
    expect(s).toMatch(/新货架：仓储架 专治推车客.*，换下零食架 换上它/);
    // 下一关要来谁，写在“下一关”上面
    expect(s).toContain('下一关「第一辆推车」：推车客来了');
  });
  it('换下的不是下一关唯一治得住某种人的那件', () => {
    const b = open(3);
    b.sold = { snack: 900, drink: 1, promo: 500, chill: 800 };
    // 第 4 关有赶路客：饮料架卖得最少，但冷柜也治得住，可以换
    expect(dropFor(b, 4, 'bulk', ['snack', 'drink', 'promo', 'chill'])).toBe('drink');
    expect(dropFor(b, 4, 'bulk', ['snack', 'drink', 'promo', 'ice'])).not.toBe('drink');
  });
  it('连输三次换了货架，说送的和真送的是同一种', () => {
    patchSave({ stars: all(3), fails: { 4: 2 }, deck: ['snack', 'drink', 'promo', 'chill'] });
    const b = open(4);
    b.wave = 6;
    b.sold = { snack: 1, drink: 900, promo: 400, chill: 300 };
    b.leaks = { cart: 3 };
    b.lastLeak = { kind: 'cart', short: 0.3 };
    b.phase = 'lost';
    useStore.getState().finish();
    expect(words(createElement(ResultSheet, { b }))).toContain('黄金零食架');
    patchSave({ deck: deckNow(4).map((k) => (k === 'snack' ? 'bulk' : k)) });
    expect(words(createElement(ResultSheet, { b }))).toContain('黄金仓储架');
    useStore.getState().retry();
    expect(useStore.getState().battle!.bays.find((x) => x?.tier === 4)?.kind).toBe('bulk');
  });
  it('漏了人怎么治：没带的货架不拿来说', () => {
    expect(cureOf('cart', ['bulk', 'snack', 'drink', 'promo'])).toContain('仓储架');
    expect(cureOf('cart', ['snack', 'drink', 'promo', 'chill'])).not.toMatch(/仓储架|生鲜台/);
  });
  it('下一关有什么，每一关都说得出来，最后一关没有下一关', () => {
    for (let i = 1; i < 20; i++) expect(aheadOf(i)!.text.length).toBeLessThanOrEqual(18);
    expect(aheadOf(4)!.text).toContain(`${bossCard('corner').name}上门`);
    expect(aheadOf(5)!.text).toContain('社区生鲜店');
    expect(aheadOf(20)).toBeNull();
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
    expect(hintOf(b, 'heart')?.text).toBe(`口碑从 3 点回到 ${5 + PERK.heart} 点`);
  });
  it('要不要挑，看的数都是让规则真挑一次算出来的', () => {
    const b = open(5);
    b.coins = 200;
    b.phase = 'perk';
    b.wave = 4;
    b.choice = ['heart', 'interest', 'charge'];
    const before = JSON.stringify(b.save());
    expect(hintOf(b, 'heart')?.text).toBe(`口碑上限从 ${b.heartsMax} 点变 ${5 + PERK.heart} 点`);
    expect(hintOf(b, 'interest')?.text).toMatch(/多 ¥\d+$/);
    expect(hintOf(b, 'charge')?.text).toContain(`招呼 ${Math.ceil(RULES.fever * PERK.charge)} 位`);
    expect(hintOf(b, 'fever')?.text).toBe(`一场从 ${RULES.feverTime} 秒变 ${RULES.feverTime + PERK.fever} 秒`);
    // 只是看看，店里什么都没变
    expect(JSON.stringify(b.save())).toBe(before);
  });
  it('一件没卖就不提台柱子', () => {
    const b = open(1);
    b.wave = b.def.waves;
    b.phase = 'won';
    useStore.getState().finish();
    const s = words(createElement(ResultSheet, { b }));
    expect(s).not.toContain('占销量');
    expect(s).toContain('最高合到');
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
    expect(RULES.feverRate).toBe(3); // 全店卖得快三倍
    const b = open(5);
    b.phase = 'won';
    b.hearts = b.heartsMax - 1;
    expect(b.stars).toBe(3); // 口碑最多掉 1 点，就是三颗星
    b.pleaded = true;
    expect(b.stars).toBe(1); // 求过情最多一颗星
  });
});
