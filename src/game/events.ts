import { createRng } from './rng';
import type { FixtureTypeId } from './types';

/** 货架上摆的是哪一类货 */
export type Goods = 'snack' | 'drink' | 'daily' | 'cold' | 'fresh';
export const GOODS_NAME: Record<Goods, string> = { snack: '零食', drink: '饮料', daily: '日用', cold: '冷饮', fresh: '生鲜' };

const SET: Goods[] = ['snack', 'drink', 'daily'];

export function goodsOf(typeId: FixtureTypeId, variant: number): Goods {
  if (typeId === 'double-gondola' || typeId === 'single-wall') return SET[variant % 3];
  if (typeId === 'endcap') return SET[(variant + 1) % 3];
  if (typeId === 'promo-display') return 'drink';
  if (typeId === 'upright-chiller' || typeId === 'island-freezer') return 'cold';
  if (typeId === 'wood-display') return 'fresh';
  return 'daily';
}

export type EventId = 'heat' | 'school' | 'clean' | 'crowd' | 'vip' | 'sale';

export interface DayEvent {
  id: EventId;
  name: string;
  /** 一句话告诉玩家今天该摆什么 */
  desc: string;
  goods?: Goods[];
  types?: FixtureTypeId[];
  rate: number;
  crowd: number;
  vips: number;
}

export const EVENTS: DayEvent[] = [
  { id: 'heat', name: '大热天', desc: '饮料和冷柜收入 ×1.5', goods: ['drink', 'cold'], rate: 1.5, crowd: 1, vips: 0 },
  { id: 'school', name: '放学早', desc: '零食货架收入 ×1.6', goods: ['snack'], rate: 1.6, crowd: 1, vips: 0 },
  { id: 'clean', name: '大扫除', desc: '日用货架收入 ×1.7', goods: ['daily'], rate: 1.7, crowd: 1, vips: 0 },
  { id: 'crowd', name: '赶集日', desc: '顾客多两成半，手要快', rate: 1, crowd: 1.25, vips: 0 },
  { id: 'vip', name: '探店日', desc: '多来 2 位贵客，专挑最高级的货架', rate: 1, crowd: 1, vips: 2 },
  { id: 'sale', name: '促销日', desc: '端架和堆头收入 ×1.5', types: ['endcap', 'promo-display'], rate: 1.5, crowd: 1, vips: 0 },
];

/** 当天的行情。第一天不出，之后每天不重样；只看种子和天数，前一天就能预告 */
export function eventOf(seed: number, day: number): DayEvent | null {
  if (day < 2) return null;
  const n = EVENTS.length;
  const round = Math.floor((day - 2) / n);
  const list = createRng((seed ^ Math.imul(round + 1, 0x85ebca6b) ^ 0x3c) >>> 0).shuffle([...EVENTS]);
  return list[(day - 2) % n];
}

/** 这件货架今天吃到多少行情加成（1 = 没有） */
export function eventRate(e: DayEvent | null | undefined, typeId: FixtureTypeId, variant: number): number {
  if (!e || e.rate === 1) return 1;
  return e.goods?.includes(goodsOf(typeId, variant)) || e.types?.includes(typeId) ? e.rate : 1;
}
