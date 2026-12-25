import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Battle } from '../game/battle';
import type { Theme } from '../game/levels';
import { PERKS } from '../game/perks';
import { getSave, patchSave, reloadSave } from '../game/save';
import { useStore } from '../game/store';
import { bossCard, dailyLine, heroes, nextUnlock, THEMES, unlocks } from './codex';
import { TopBar } from './Hud';
import { Menu } from './Menu';
import { Newcomer } from './Panel';
import { ResultSheet } from './Result';
import { Dex } from './Shelves';
import { Pause, PerkSheet } from './Sheets';

/** 规则还没合进来，界面先照约好的接口走一遍：过了的关能打难一档，每关一条规矩 */
const rule = { id: 'three', name: '只带三样', desc: '只能带三种货架' };
vi.mock('./coming', async (load) => {
  const real = await load<typeof import('./coming')>();
  const store = await import('../game/store');
  const save = await import('../game/save');
  const crowns = () => (save.getSave() as { crowns?: Record<number, true> }).crowns ?? {};
  const hard = () => (store.useStore.getState() as { hard?: boolean }).hard === true;
  return {
    ...real,
    hardExists: () => true,
    canHard: (n: number) => !!save.getSave().stars[n],
    hasCrown: (n: number) => !!crowns()[n],
    totalCrowns: () => Object.keys(crowns()).length,
    twistOf: (n: number) => (n % 2 ? rule : { id: 'slow', name: '人气难攒', desc: '大促攒得慢一倍' }),
    twistIn: () => (hard() ? rule : null),
    useHard: hard,
    startLevel: (n: number, h = false) => {
      store.useStore.getState().start('level', n);
      store.useStore.setState({ hard: h } as object);
    },
    bossOf: (t: Theme) => ({ name: { corner: '房东太太', fresh: '美食评委', bulk: '包工头', flagship: '大股东' }[t], desc: '路过就贴封条', trick: '吆喝一声就撕掉' }),
    perkFrom: (p: string) => (p === 'echo' ? 12 : 1),
    perkOpen: (p: string) => p !== 'echo' || save.reached() >= 12,
    newCrown: () => true,
    unlockOf: () => (fresh ? [fresh] : []),
  };
});
let fresh: string | null = null;

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  fresh = null;
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
  reloadSave();
  useStore.getState().toMenu();
  useStore.setState({ hard: false } as object);
});
afterEach(() => vi.unstubAllGlobals());
const draw = (el: ReactElement) => {
  Object.assign(useStore.getInitialState(), useStore.getState());
  return renderToStaticMarkup(el).replace(/<svg.*?<\/svg>/g, '');
};
const words = (el: ReactElement) => draw(el).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const stars = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3]));
const open = (level: number, hard = false): Battle => {
  useStore.getState().start('level', level);
  useStore.setState({ hard } as object);
  return useStore.getState().battle!;
};
const end = (b: Battle, won: boolean) => {
  b.wave = won ? b.def.waves : 3;
  b.served = 20;
  b.phase = won ? 'won' : 'lost';
  const { hard } = useStore.getState() as { hard?: boolean };
  useStore.getState().finish();
  useStore.setState({ hard } as object);
  return words(createElement(ResultSheet, { b }));
};

describe('难一档', () => {
  it('首页：过了的关能切换，规矩写在按钮上；没过的关说怎么开', () => {
    patchSave({ runs: 5, stars: stars(3), crowns: { 2: true } } as object);
    useStore.setState({ level: 3 });
    let s = words(createElement(Menu));
    expect(s).toContain('普通 难一档 只带三样 只能带三种货架');
    expect(s).toContain('开始第 3 关');
    expect(draw(createElement(Menu))).toContain('第 2 关，难一档过了');
    useStore.setState({ level: 4 });
    s = words(createElement(Menu));
    expect(s).toContain('过关开难一档');
    expect(s).not.toContain('普通 难一档');
    // 刚从难一档回来，还停在难一档
    useStore.setState({ level: 3, hard: true } as object);
    expect(words(createElement(Menu))).toContain('第 3 关 · 难一档');
  });
  it('第一次来的人看不到这些', () => {
    expect(words(createElement(Menu))).not.toMatch(/难一档|再过/);
  });
  it('店里：顶上和暂停页都写着规矩，开门前先说一遍；普通局不提', () => {
    patchSave({ stars: stars(4) });
    const b = open(3, true);
    expect(words(createElement(Newcomer, { b }))).toContain('难一档 · 只带三样 只能带三种货架');
    expect(words(createElement(TopBar, { b }))).toContain('只带三样');
    expect(words(createElement(Pause, { b }))).toContain('只能带三种货架');
    const easy = open(3);
    expect(words(createElement(TopBar, { b: easy }))).not.toContain('只带三样');
    expect(words(createElement(Newcomer, { b: easy }))).toBe('');
  });
  it('普通过了：主按钮还是下一关，另有一条难一档再来；拿过皇冠就不劝了', () => {
    patchSave({ stars: stars(2) });
    let s = end(open(3), true);
    expect(s).toMatch(/难一档再来 只能带三种货架.*下一关/);
    patchSave({ crowns: { 3: true } } as object);
    s = end(open(3), true);
    expect(s).not.toContain('难一档再来');
  });
  it('难一档过了讲皇冠，不讲星星；输了讲规矩，不送黄金', () => {
    patchSave({ stars: stars(3), crowns: { 3: true }, fails: { 3: 5 } } as object);
    const won = end(open(3, true), true);
    expect(won).toContain('难一档，守住了！ 皇冠 1/20 「只带三样」难不倒你');
    expect(won).not.toMatch(/颗星|再来一次/);
    const lost = end(open(3, true), false);
    expect(lost).toContain('只能带三种货架');
    expect(lost).toContain('挑个帮手');
    expect(lost).not.toContain('街坊都来帮你');
  });
});

describe('新东西', () => {
  it('过关新开的本事、冒险牌讲一句', () => {
    patchSave({ stars: stars(10) });
    fresh = 'echo';
    expect(end(open(11), true)).toContain(`新本事：返场大促 ${PERKS.echo.desc}`);
    fresh = 'boast';
    expect(end(open(11), true)).toContain('新冒险牌：放出话去');
  });
  it('首页说下一样新东西还差几关，从近到远；全开了就不说', () => {
    patchSave({ stars: stars(4) });
    expect(nextUnlock()?.text).toBe('再过 1 关：日用架');
    expect(unlocks().filter((u) => u.from === 6).map((u) => u.name)).toEqual(['日用架', '合出璀璨', '无尽营业', '社区生鲜店']);
    patchSave({ stars: stars(10) });
    expect(nextUnlock()?.text).toBe('再过 1 关：返场大促');
    patchSave({ stars: stars(20) });
    expect(nextUnlock()).toBeNull();
    patchSave({ runs: 3, stars: stars(6) });
    useStore.setState({ level: 7 });
    expect(words(createElement(Menu))).toContain('再过 1 关：生鲜台');
  });
});

describe('老板和图鉴', () => {
  it('老板进门：是谁、怎么应付，各一句短话', () => {
    patchSave({ stars: stars(4) });
    const b = open(5);
    b.wave = b.def.waves;
    b.phase = 'wave';
    b.waveT = 1;
    expect(words(createElement(Newcomer, { b }))).toContain('房东太太要来了 路过就贴封条 吆喝一声就撕掉');
    for (const t of THEMES) for (const s of [bossCard(t).text, bossCard(t).answer]) expect(s.length).toBeLessThanOrEqual(16);
  });
  it('没碰上的只有影子，碰上过就写明白；挑本事时摆出来的都收进去', () => {
    const dex = (first: 'perk' | 'guest') => words(createElement(Dex, { close: () => undefined, first }));
    expect(dex('perk')).not.toContain(PERKS.heart.desc);
    expect(dex('perk')).toContain('过了第 11 关才有');
    expect(dex('guest')).toMatch(/街坊.*第 2 关会来.*街角便利店的老板/);
    expect(dex('guest')).not.toContain('房东太太');
    patchSave({ seen: ['p-heart', 'met-boss-corner'], stars: stars(2) });
    expect(dex('perk')).toContain(PERKS.heart.desc);
    expect(dex('perk')).toContain('只能带三种货架');
    expect(dex('guest')).toContain('放学娃');
    expect(dex('guest')).toContain('房东太太 路过就贴封条 吆喝一声就撕掉');
    expect(getSave().seen).toContain('p-heart');
    expect(words(createElement(PerkSheet, { b: open(3), again: false }))).toContain('挑一项本事');
  });
  it('成绩单那句话只讲这一局真发生的', () => {
    const b = open(5);
    expect(dailyLine(b)).toBe('今天先练到这儿');
    b.lastLeak = { kind: 'boss', short: 0.2 };
    b.wave = 9;
    expect(dailyLine(b)).toBe('一路硬撑，最后没留住房东太太');
    b.bays[0] = { id: 1, kind: 'snack', tier: 4, paid: 20, cool: 0, stun: 0, hot: 0, sold: 900, hits: 0, sig: false };
    b.bays[1] = { id: 2, kind: 'chill', tier: 3, paid: 20, cool: 0, stun: 0, hot: 0, sold: 1, hits: 0, sig: true };
    expect(heroes(b).map((h) => h.kind)).toEqual(['chill', 'snack']);
    expect(dailyLine(b)).toBe('全靠冰雪屋撑场，最后没留住房东太太');
  });
});
