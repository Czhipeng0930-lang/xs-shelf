import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Battle } from './battle';
import { act } from './bots';
import { COACH, coachOf, markSeen, momentOf, newcomerOf, orderOpen } from './coach';
import { getSave, patchSave, reloadSave } from './save';
import { useStore } from './store';

const box = new Map<string, string>();
beforeEach(() => {
  box.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => box.set(k, v) });
  reloadSave();
  useStore.getState().toMenu();
});
const open = (level: number): Battle => {
  useStore.getState().start('level', level);
  return useStore.getState().battle!;
};
/** 打一局，每步看一眼在教什么。learn：看到就算学会 */
function watch(level: number, learn: boolean, each?: (b: Battle, id: string | null) => void) {
  const b = open(level);
  const said = new Map<string, string>();
  while (!b.over && b.t < 240) {
    const c = coachOf(b, level, 'level');
    each?.(b, c?.id ?? null);
    if (c) {
      said.set(c.id, c.text);
      if (learn) markSeen(c.id === 'hold' ? 'boss' : c.id);
    }
    if (b.phase === 'perk') b.pick(0);
    else if (b.phase === 'gift') b.gift(b.bays.findIndex((x) => x && x.tier < b.maxTier));
    else if (b.phase === 'down') b.plead();
    else {
      b.update(0.1);
      act(b, 'casual', (b.t * 7.31) % 1, { ban: ['tips', 'sale', 'shout'], early: 'never' });
    }
  }
  return said;
}

describe('边玩边教', () => {
  /** 让时间走 n 秒，每 0.1 秒看一眼，记下说过什么 */
  const look = (b: Battle, level: number, n: number) => {
    const said: string[] = [];
    for (let i = 0; i < n * 10; i++) {
      b.t += 0.1;
      const c = coachOf(b, level, 'level');
      if (c) {
        expect(c.text.length).toBeLessThanOrEqual(16);
        if (said.at(-1) !== c.id) said.push(c.id);
      }
    }
    return said;
  };
  /** 正在营业的一波，介绍新顾客的那几秒已经过了 */
  const busy = (level: number, wave = 1) => {
    const b = open(level);
    b.phase = 'wave';
    b.wave = wave;
    b.waveT = 20;
    coachOf(b, level, 'level');
    return b;
  };
  const crowd = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, kind: 'normal', x: 0, y: 0, dist: 1 }) as Battle['guests'][number]);

  it('第 1 关只主动教进货、合成、开门，也不介绍新顾客、不挂小单', () => {
    const said = watch(1, false, (b) => expect(newcomerOf(b, 1, 'level')).toBeNull());
    for (const id of said.keys()) expect(['buy', 'buy2', 'merge', 'full', 'call', 'sig']).toContain(id);
    expect(orderOpen(1, 'level')).toBe(false);
  });

  it('往后一局只教一样，一句不超过 16 个字，不和新顾客介绍同时出', () => {
    patchSave({ stars: { 1: 3, 2: 3, 3: 3, 4: 3, 5: 3 }, seen: ['merge', 'call'] });
    const order: string[] = [];
    for (const level of [2, 3, 4, 5, 6]) {
      const said = watch(level, true, (b, id) => {
        if (id) expect(newcomerOf(b, level, 'level')).toBeNull();
      });
      for (const t of said.values()) expect(t.length).toBeLessThanOrEqual(16);
      const lessons = new Set([...said.keys()].filter((id) => !['sig', 'parcel', 'haul', 'fast'].includes(id)).map((id) => (id === 'hold' ? 'boss' : id)));
      expect(lessons.size).toBeLessThanOrEqual(1);
      order.push(...lessons);
    }
    expect(order.slice(0, 3)).toEqual(['shout', 'sale', 'tips']);
  });

  it('自己先会了的不教，第 2 关就直接教扫小费；第 3 关起小单一直看得见', () => {
    patchSave({ stars: { 1: 3 }, seen: ['merge', 'call', 'shout'] });
    expect([...watch(2, true).keys()].filter((k) => k !== 'parcel' && k !== 'haul')).toEqual(['tips']);
    expect(orderOpen(2, 'level')).toBe(false);
    expect(orderOpen(3, 'level')).toBe(true);
  });

  it('该做的事摆了三秒才提醒，说一会儿就歇；一局最多说两遍，下一局再说', () => {
    patchSave({ stars: { 1: 3, 2: 3 }, seen: ['tips'] });
    const b = open(3);
    b.phase = 'wave';
    b.wave = 1;
    b.waveT = 9;
    b.shoutT = 0;
    patchSave({ seen: ['tips', 'sale'] });
    const bay = b.def.map.bays[0];
    b.coins = 999;
    b.buy(0, 0);
    b.guests = [{ kind: 'normal', x: bay.x + 1, y: bay.y } as Battle['guests'][number]];
    b.t = 50;
    expect(coachOf(b, 3, 'level')).toBeNull();
    let on = 0;
    for (let i = 1; i < 900; i++) {
      b.t = 50 + i * 0.1;
      const c = coachOf(b, 3, 'level');
      if (i * 0.1 < COACH.wait - 0.05) expect(c).toBeNull();
      if (c) on += 0.1;
    }
    expect(on).toBeGreaterThan(COACH.show * COACH.most - 1);
    expect(on).toBeLessThan(COACH.show * COACH.most + 1);
    const again = open(3);
    Object.assign(again, { phase: 'wave', wave: 1, waveT: 9, shoutT: 0, coins: 999 });
    again.buy(0, 0);
    again.guests = b.guests;
    expect(look(again, 3, 4)).toEqual(['shout']);
  });

  it('新顾客撑过一波才算认识；倒在那一波，下回再介绍', () => {
    const b = open(2);
    b.phase = 'wave';
    b.wave = 2;
    b.waveT = 1;
    expect(newcomerOf(b, 2, 'level')).toBe('kid');
    expect(getSave().seen).not.toContain('met-kid');
    b.wave = 3;
    expect(newcomerOf(b, 2, 'level')).toBe('fast');
    expect(getSave().seen).toContain('met-kid');
    b.waveT = 4;
    expect(newcomerOf(b, 2, 'level')).toBeNull();
  });

  it('能变身就指着它，变完就不说了；第 1 关碰上了也说', () => {
    patchSave({ seen: ['tips', 'shout', 'sale'] });
    const b = open(3);
    b.coins = 999;
    b.buy(0);
    const at = b.bays.findIndex(Boolean);
    b.bays[at]!.tier = 3;
    b.perks.push(b.bays[at]!.kind);
    coachOf(b, 3, 'level');
    for (let i = 0; i < 31; i++) {
      b.t += 0.1;
      coachOf(b, 3, 'level');
    }
    expect(coachOf(b, 3, 'level')).toMatchObject({ id: 'sig', at: { bay: at } });
    expect(coachOf(b, 1, 'level')?.id).toBe('sig');
    b.evolve(at);
    expect(coachOf(b, 3, 'level')).toBeNull();
  });

  it('大促攒满了也得等人多才催，和按钮说的一样', () => {
    patchSave({ stars: { 1: 3, 2: 3 }, seen: ['tips', 'fast'] });
    const b = busy(3);
    b.fever = b.feverNeed;
    b.guests = crowd(2);
    expect(b.saleNow).toBe(false);
    expect(look(b, 3, 12)).toEqual([]);
    b.guests = crowd(9);
    expect(b.saleNow).toBe(true);
    expect(look(b, 3, 4)).toEqual(['sale']);
  });

  it('挑本事、冒险牌、厂家升级：头一回各说一句，一次一句；做过的、老玩家都不说', () => {
    const b = open(1);
    b.phase = 'perk';
    b.risk = 'loan';
    expect(momentOf(b)?.id).toBe('perk');
    markSeen('perk');
    expect(momentOf(b)?.id).toBe('risk');
    markSeen('risk');
    expect(momentOf(b)).toBeNull();
    b.phase = 'gift';
    expect(momentOf(b)?.id).toBe('gift');
    patchSave({ stars: { 1: 3, 2: 1 } });
    expect(momentOf(b)).toBeNull();
    patchSave({ stars: {}, seen: [] });
    for (const phase of ['perk', 'gift'] as const) {
      b.phase = phase;
      expect(momentOf(b)!.text.length).toBeLessThanOrEqual(16);
    }
    patchSave({ seen: ['perk'] });
    b.phase = 'perk';
    expect(momentOf(b)!.text.length).toBeLessThanOrEqual(16);
  });

  it('快递落地就指着它；会了就不再指', () => {
    const b = busy(3);
    b.parcel = { x: 1, y: 2, t: 6 };
    expect(look(b, 3, 1)).toEqual(['parcel']);
    expect(coachOf(b, 3, 'level')?.at).toMatchObject({ floor: { x: 1, y: 2 } });
    markSeen('parcel');
    expect(look(b, 3, 3)).toEqual([]);
  });

  it('会拆了，下一箱教一次拖到货架上；规则还不认拖的时候不提', () => {
    patchSave({ seen: ['parcel'] });
    const b = busy(3);
    b.coins = 999;
    b.buy(0);
    b.buy(1);
    b.parcel = { x: 1, y: 2, t: 6 };
    b.unpack = Object.assign(() => false, {});
    expect(look(b, 3, 4)).not.toContain('haul');
    b.unpack = ((bay?: number) => bay === 0) as typeof b.unpack;
    expect(look(b, 3, 4)).toContain('haul');
    expect(look(busy(3), 3, 30)).not.toContain('haul');
  });

  it('提前叫没人理：一局说两遍就闭嘴', () => {
    patchSave({ stars: { 1: 3, 2: 3, 3: 3 }, seen: ['tips', 'shout', 'sale'] });
    const b = busy(4, 2);
    b.wave = 1;
    b.waveT = 20;
    b.guests = crowd(2);
    Object.defineProperty(b, 'canCall', { value: true });
    let times = 0;
    let was = false;
    for (let i = 0; i < 1200; i++) {
      b.t += 0.1;
      const on = coachOf(b, 4, 'level')?.id === 'early';
      if (on && !was) times++;
      was = on;
    }
    expect(times).toBe(COACH.most);
  });

  it('两倍速只在两波之间提一次；刚求过情、口碑快没了、正营业的时候都不提', () => {
    patchSave({ stars: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [i + 1, 1])), seen: ['tips', 'shout', 'sale', 'sig', 'early', 'boss'] });
    const rest = (level: number) => {
      const b = busy(level, 3);
      b.phase = 'ready';
      return b;
    };
    const top = COACH.fastLevel;
    expect(look(rest(top - 1), top - 1, 20)).toEqual([]);
    expect(look(busy(top, 3), top, 20)).toEqual([]);
    const low = rest(top);
    low.hearts = 2;
    expect(look(low, top, 20)).toEqual([]);
    const saved = rest(top);
    saved.pleaded = true;
    expect(look(saved, top, 20)).toEqual([]);
    expect(getSave().seen).not.toContain('fast');
    const long = rest(6);
    long.t = COACH.fastAfter;
    expect(look(long, 6, 8)).toEqual(['fast']);
    expect(getSave().seen).toContain('fast');
    expect(look(long, 6, 40)).toEqual([]);
    expect(look(rest(top), top, 40)).toEqual([]);
  });
});
