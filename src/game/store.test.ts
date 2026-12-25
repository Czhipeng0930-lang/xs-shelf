import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canEnter, canUse, getSave, patchSave, reached, reloadSave } from './save';
import { questHave, questsNow, questsReady } from './quests';
import { act } from './bots';
import { coachOf, deckNow, markSeen, nextStreak, useStore } from './store';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v), removeItem: (k: string) => box.delete(k) });
  reloadSave();
  useStore.getState().toMenu();
});
afterEach(() => vi.unstubAllGlobals());

const win = (level: number, hearts = 5) => {
  useStore.getState().start('level', level);
  const b = useStore.getState().battle!;
  b.wave = b.def.waves;
  b.phase = 'won';
  b.hearts = hearts;
  useStore.getState().finish();
};

describe('存档与成长', () => {
  it('过一关开下一关，顺便解锁货架，关掉再开还在', () => {
    expect(canEnter(2)).toBe(false);
    win(1);
    expect(useStore.getState().result).toMatchObject({ won: true, stars: 3, unlock: 'chill' });
    reloadSave();
    expect(reached()).toBe(2);
    expect(canUse('chill')).toBe(true);
    expect(deckNow()).toContain('chill');
    expect(getSave().tickets).toBeGreaterThan(20);
  });

  it('星星只升不降，重复过关不重复给星星的券', () => {
    win(1);
    const t = getSave().tickets;
    win(1, 1);
    expect(getSave().stars[1]).toBe(3);
    expect(getSave().tickets - t).toBeLessThan(20);
  });

  it('输了也有券拿，但不开下一关', () => {
    useStore.getState().start('level', 1);
    const b = useStore.getState().battle!;
    b.wave = 4;
    b.phase = 'lost';
    useStore.getState().finish();
    // 三波各 3 张，再安慰 5 张
    expect(getSave().tickets).toBe(14);
    useStore.getState().start('level', 1);
    expect(useStore.getState().battle!.coins).toBe(130);
    expect(reached()).toBe(1);
  });

  it('升级要花券，不够升不了', () => {
    expect(useStore.getState().rankUp('snack')).toBe(false);
    patchSave({ tickets: 30 });
    expect(useStore.getState().rankUp('snack')).toBe(true);
    expect(getSave()).toMatchObject({ tickets: 10, ranks: { snack: 1 } });
  });

  it('首页目标做完能领券，换上来的新目标自带进度', () => {
    patchSave({ counts: { merges: 20, served: 100, tips: 50, orders: 9 } });
    expect(questsReady()).toBe(1);
    const t = getSave().tickets;
    expect(useStore.getState().claim(1)).toBe(0);
    expect(useStore.getState().claim(0)).toBe(12);
    expect(getSave().tickets).toBe(t + 12);
    const q = questsNow()[0];
    expect(q.stat).not.toBe('merges');
    expect(questHave(q)).toBeLessThan(q.need);
    reloadSave();
    expect(questsNow()[0]).toEqual(q);
  });

  it('打到一半回首页，无尽的纪录和券照样记', () => {
    useStore.getState().start('endless');
    const b = useStore.getState().battle!;
    b.wave = 12;
    b.served = 80;
    b.phase = 'wave';
    useStore.getState().toMenu();
    expect(getSave().endless).toBe(11);
    expect(getSave().tickets).toBeGreaterThan(20);
    expect(getSave().counts.served).toBe(80);
    expect(useStore.getState().screen).toBe('menu');
  });

  it('每日连着打天数往上加，断一天只退一步', () => {
    expect(nextStreak(0, 20270101, 0)).toBe(1);
    expect(nextStreak(20261231, 20270101, 4)).toBe(5);
    expect(nextStreak(20261230, 20270101, 4)).toBe(3);
    expect(nextStreak(20261201, 20270101, 4)).toBe(1);
  });

  it('坏存档不影响开局', () => {
    box.set('xs-shelf-merge-v1', '{"v":1,"deck":["nope"],"stars":{"1":99,"77":3},"tickets":"x"}');
    reloadSave();
    expect(getSave().deck.length).toBeGreaterThanOrEqual(3);
    expect(getSave().stars).toEqual({ 1: 3 });
    expect(getSave().tickets).toBe(0);
  });

  it('每日挑战人人同一局', () => {
    useStore.getState().start('daily');
    const a = useStore.getState().battle!;
    useStore.getState().start('daily');
    const b = useStore.getState().battle!;
    expect(a.deck).toEqual(b.deck);
    expect(a.offers).toEqual(b.offers);
  });

  it('新手引导：先进货，再合成，再开门', () => {
    useStore.getState().start('level', 1);
    const b = useStore.getState().battle!;
    const steps: string[] = [];
    for (let i = 0; i < 8; i++) {
      const c = coachOf(b, 1, 'level');
      if (!c) break;
      steps.push(c.id);
      if (c.at && 'card' in c.at) b.buy(c.at.card);
      else if (c.at && 'drag' in c.at) b.drag(...c.at.drag);
      else if (c.at && 'call' in c.at) {
        b.call();
        break;
      }
    }
    expect(steps[0]).toBe('buy');
    expect(steps).toContain('merge');
    expect(steps.at(-1)).toBe('call');
  });

  it('提示只在没做过时出，一句不超过 16 个字，做过就不再说', () => {
    patchSave({ stars: { 1: 3 }, seen: ['sale'] });
    const seen = new Map<string, string>();
    for (const level of [1, 2, 3, 4, 5]) {
      useStore.getState().start('level', level);
      const b = useStore.getState().battle!;
      while (b.wave < b.def.waves && !b.over && b.t < 200) {
        const c = coachOf(b, level, 'level');
        if (c && c.id !== 'sale' && !seen.has(c.id)) {
          seen.set(c.id, c.text);
          markSeen(c.id);
          expect(coachOf(b, level, 'level')?.id).not.toBe(c.id);
        }
        if (b.phase === 'perk') b.pick(0);
        else if (b.phase === 'gift') b.gift(b.bays.findIndex((x) => x && x.tier < 5));
        else if (b.phase === 'down') b.plead();
        else {
          b.update(0.05);
          act(b, 'skilled', 0.5);
        }
      }
    }
    for (const t of seen.values()) expect(t.length).toBeLessThanOrEqual(16);
    expect([...seen.keys()]).toEqual(expect.arrayContaining(['shout']));
  });

  it('第一关地上有小费就教扫一次；货架能变身就指着它', () => {
    patchSave({ seen: ['merge', 'call', 'sale'] });
    useStore.getState().start('level', 1);
    const b = useStore.getState().battle!;
    b.wave = 1;
    b.phase = 'wave';
    b.tips.push({ id: 1, x: 2, y: 1.5, coins: 1, t: 0 });
    expect(coachOf(b, 1, 'level')).toMatchObject({ id: 'tips', at: { floor: { x: 2, y: 1.5 } } });
    markSeen('tips');
    expect(coachOf(b, 1, 'level')).toBeNull();
    b.coins = 999;
    b.buy(0);
    const at = b.bays.findIndex(Boolean);
    b.bays[at]!.tier = 3;
    b.perks.push(b.bays[at]!.kind);
    expect(coachOf(b, 1, 'level')).toMatchObject({ id: 'sig', at: { bay: at } });
    b.evolve(at);
    expect(coachOf(b, 1, 'level')).toBeNull();
  });
});
