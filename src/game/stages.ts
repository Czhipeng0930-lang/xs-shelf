import { dailyNumber } from './rng';
import type { FixtureTypeId, Level, Rot } from './types';

/** 一关里某天起生效的店面条件 */
export interface StagePhase {
  day: number;
  cols: number;
  rows: number;
  /** 每天最多新增几个货架 */
  quota: number;
  /** 客流基数 */
  customers: number;
  /** 牌库里有哪些货架 */
  types: FixtureTypeId[];
}

export interface StageDef {
  id: number;
  name: string;
  days: number;
  startCoins: number;
  /** 三颗星各自要的累计营业额 */
  stars: [number, number, number];
  phases: StagePhase[];
  /** 哪几天早上送一张功能牌（三选一） */
  promoDays: number[];
  /** 货架造价倍率：店越大，设备越贵 */
  price: number;
  /** 这一关的看点，选关时一句话说清 */
  blurb: string;
  /** 第一天店里就有的货架（送的，拆了不退钱） */
  gift?: { typeId: FixtureTypeId; level: Level; x: number; y: number; rot: Rot };
}

const BASIC: FixtureTypeId[] = ['double-gondola', 'single-wall', 'endcap', 'promo-display'];
const COLD: FixtureTypeId[] = [...BASIC, 'upright-chiller'];
const FRESH: FixtureTypeId[] = [...BASIC, 'wood-display'];
const BULK: FixtureTypeId[] = [...BASIC, 'warehouse-rack'];
const ALL: FixtureTypeId[] = [...COLD, 'wood-display', 'island-freezer', 'warehouse-rack'];

export const STAGES: StageDef[] = [
  {
    id: 1,
    name: '街角便利店',
    days: 7,
    startCoins: 260,
    stars: [9000, 22000, 40000],
    phases: [
      { day: 1, cols: 7, rows: 9, quota: 4, customers: 14, types: BASIC },
      { day: 3, cols: 7, rows: 9, quota: 4, customers: 20, types: COLD },
      { day: 5, cols: 7, rows: 11, quota: 5, customers: 28, types: COLD },
    ],
    promoDays: [2, 4, 6],
    price: 1,
    blurb: '从一间小店做起',
  },
  {
    id: 2,
    name: '社区生鲜店',
    days: 7,
    startCoins: 320,
    stars: [10000, 26000, 50000],
    phases: [
      { day: 1, cols: 8, rows: 9, quota: 4, customers: 17, types: FRESH },
      { day: 3, cols: 8, rows: 9, quota: 4, customers: 24, types: [...FRESH, 'upright-chiller', 'island-freezer'] },
      { day: 5, cols: 8, rows: 11, quota: 5, customers: 33, types: [...FRESH, 'upright-chiller', 'island-freezer'] },
    ],
    promoDays: [2, 4, 6],
    price: 1.15,
    blurb: '果蔬摆门口，冰柜跟着冷柜走',
  },
  {
    id: 3,
    name: '仓储大卖场',
    days: 7,
    startCoins: 400,
    stars: [12000, 30000, 55000],
    phases: [
      { day: 1, cols: 9, rows: 10, quota: 5, customers: 22, types: BULK },
      { day: 3, cols: 9, rows: 10, quota: 5, customers: 32, types: [...BULK, 'upright-chiller', 'wood-display'] },
      { day: 5, cols: 9, rows: 12, quota: 6, customers: 44, types: ALL },
    ],
    promoDays: [2, 4, 6],
    price: 1.4,
    blurb: '三格长的大货架，客人多，要两台收银',
  },
  {
    id: 4,
    name: '黄金旗舰店',
    days: 7,
    startCoins: 500,
    stars: [16000, 40000, 85000],
    phases: [
      { day: 1, cols: 9, rows: 11, quota: 5, customers: 28, types: ALL },
      { day: 4, cols: 9, rows: 13, quota: 6, customers: 42, types: ALL },
      { day: 6, cols: 9, rows: 13, quota: 7, customers: 54, types: ALL },
    ],
    promoDays: [2, 3, 5, 6],
    price: 1.7,
    blurb: '开局送一件黄金货架，围着它摆',
    gift: { typeId: 'double-gondola', level: 4, x: 3, y: 4, rot: 0 },
  },
];

/** 店面长什么样：关卡各有一套，自由经营随店铺等级换 */
export type Theme = 'corner' | 'fresh' | 'bulk' | 'flagship';
const THEMES: Theme[] = ['corner', 'fresh', 'bulk', 'flagship'];
export function themeOf(s: { stage: number; storeLevel: number }): Theme {
  return THEMES[s.stage > 0 ? s.stage - 1 : ([0, 0, 1, 2, 3][s.storeLevel - 1] ?? 0)] ?? 'corner';
}

/** 每日挑战轮着用四家店 */
export function dailyStage(seed: number): number {
  return ((((dailyNumber(seed) - 1) % STAGES.length) + STAGES.length) % STAGES.length) + 1;
}

/** 上一关拿到一颗星就开下一关 */
export function stageOpen(id: number, starsOf: (id: number) => number): boolean {
  return id <= 1 || starsOf(id - 1) > 0;
}

export function stageDef(id: number): StageDef {
  return STAGES.find((s) => s.id === id) ?? STAGES[0];
}

export function phaseOf(stage: StageDef, day: number): StagePhase {
  let cur = stage.phases[0];
  for (const p of stage.phases) if (day >= p.day) cur = p;
  return cur;
}

export function starsFor(stage: StageDef, revenue: number): number {
  return stage.stars.filter((n) => revenue >= n).length;
}
