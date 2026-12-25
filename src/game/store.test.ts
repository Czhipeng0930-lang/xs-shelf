import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { canEnter, canUse, getSave, patchSave, reached, reloadSave } from './save';
import { questHave, questsNow, questsReady } from './quests';
import { coachOf, deckNow, nextStreak, useStore } from './store';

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
    // 三波各 3 张，安慰的按撑过的波数给，三波 3 张（原来不管撑几波都给 5 张，故意输反而更赚）
    expect(getSave().tickets).toBe(12);
    useStore.getState().start('level', 1);
    // 输一次多给 60（原来 40）
    expect(useStore.getState().battle!.coins).toBe(150);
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
    expect(coachOf(b, 1, 'level')?.id).toBe('buy');
    for (let i = 0; i < 8; i++) {
      // 该做的事摆着几秒没动手，才开口
      for (let t = 0; t < 3.5 && !coachOf(b, 1, 'level'); t += 0.1) b.update(0.1);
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
});
