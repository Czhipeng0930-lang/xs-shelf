import type { FixtureTypeId } from './types';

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
}

const BASIC: FixtureTypeId[] = ['double-gondola', 'single-wall', 'endcap', 'promo-display'];
const COLD: FixtureTypeId[] = [...BASIC, 'upright-chiller'];

export const STAGES: StageDef[] = [
  {
    id: 1,
    name: '街角便利店',
    days: 7,
    startCoins: 260,
    stars: [9000, 21000, 36000],
    phases: [
      { day: 1, cols: 7, rows: 9, quota: 4, customers: 14, types: BASIC },
      { day: 3, cols: 7, rows: 9, quota: 4, customers: 20, types: COLD },
      { day: 5, cols: 7, rows: 11, quota: 5, customers: 28, types: COLD },
    ],
    promoDays: [2, 4, 6],
  },
];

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
