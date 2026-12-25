import { describe, expect, it } from 'vitest';
import type { BattleEvent } from '../game/battle';
import { freeMerges, primeText } from './coming';

const merge = (bay: number) => ({ kind: 'merge', bay, tier: 4, jump: false }) as BattleEvent;
const order = (reward: string) => ({ kind: 'order', order: { reward } }) as unknown as BattleEvent;

describe('白送的升级认得出来', () => {
  it('小单送的算白送，触发它的那次自己合的不算', () => {
    const mine = merge(1);
    const gift = merge(2);
    expect([...freeMerges([mine, gift, order('lift')])]).toEqual([gift]);
    expect(freeMerges([mine, order('coins')]).size).toBe(0);
  });

  it('老板夸奖、孤注一掷送的也算', () => {
    const [a, b] = [merge(3), merge(4)];
    const praise = { kind: 'praise', bay: 4 } as BattleEvent;
    expect([...freeMerges([a, praise, b])]).toEqual([b]);
    expect(freeMerges([a, b, { kind: 'risk', risk: 'stake' } as BattleEvent]).size).toBe(2);
    expect(freeMerges([a, { kind: 'risk', risk: 'loan' } as BattleEvent]).size).toBe(0);
  });

  it('旺铺牌子上写多卖几成', () => {
    expect(primeText()).toMatch(/^多卖( \d+ 成|一倍)$/);
  });
});
