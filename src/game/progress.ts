import type { FixtureTypeId } from './types';
import { FIXTURES, FIXTURE_IDS } from './catalog';

export interface StoreTier {
  level: number;
  name: string;
  cols: number;
  rows: number;
  /** 每天最多新增几个货架 */
  quota: number;
  /** 升到本级所需的累计营业额（开门赚的钱自动进分数） */
  need: number;
  /** 每日客流基数 */
  customers: number;
  /** 货架造价倍率 */
  price: number;
}

export const STORE_TIERS: StoreTier[] = [
  // 竖着长：手机屏幕窄，扩店时要么加两排，要么加宽一格，门口的位置不会压到旧货架
  { level: 1, name: '街角小卖部', cols: 7, rows: 9, quota: 4, need: 0, customers: 14, price: 1 },
  { level: 2, name: '社区便利店', cols: 8, rows: 11, quota: 4, need: 3000, customers: 24, price: 1.15 },
  { level: 3, name: '生鲜超市', cols: 9, rows: 11, quota: 5, need: 14000, customers: 34, price: 1.4 },
  { level: 4, name: '连锁大卖场', cols: 9, rows: 13, quota: 6, need: 45000, customers: 46, price: 1.8 },
  { level: 5, name: '黄金旗舰店', cols: 10, rows: 15, quota: 7, need: 150000, customers: 60, price: 2.4 },
];

export const MAX_TIER = STORE_TIERS.length;

export function tierOf(level: number): StoreTier {
  return STORE_TIERS[Math.min(Math.max(level, 1), MAX_TIER) - 1];
}

/** 累计营业额能支撑的店铺等级 */
export function tierForRevenue(totalRevenue: number): number {
  let level = 1;
  for (const t of STORE_TIERS) if (totalRevenue >= t.need) level = t.level;
  return level;
}

export function nextTier(level: number): StoreTier | null {
  return level < MAX_TIER ? STORE_TIERS[level] : null;
}

export function unlockedTypes(storeLevel: number): FixtureTypeId[] {
  return FIXTURE_IDS.filter((t) => FIXTURES[t].weight > 0 && FIXTURES[t].unlockLevel <= storeLevel);
}

/** 升到某级时新解锁的货架 */
export function newTypesAt(storeLevel: number): FixtureTypeId[] {
  return FIXTURE_IDS.filter((t) => FIXTURES[t].weight > 0 && FIXTURES[t].unlockLevel === storeLevel);
}

export const STARTING_COINS = 260;
/** 每台收银台的服务上限：够撑十来个货架，再多就得加台 */
export const CHECKOUT_CAPACITY = 45;
/** 每天可免费换一次手牌的次数 */
export const REROLLS_PER_DAY = 1;
