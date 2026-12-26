/** 四家店 */
export type Theme = 'corner' | 'fresh' | 'bulk' | 'flagship';

export type FixtureTypeId =
  | 'double-gondola'
  | 'single-wall'
  | 'endcap'
  | 'warehouse-rack'
  | 'upright-chiller'
  | 'island-freezer'
  | 'wood-display'
  | 'promo-display'
  | 'checkout';

/** 货架模型的四副样子：1 普通 / 2 精品 / 3 旗舰 / 4 黄金 */
export type Level = 1 | 2 | 3 | 4;

/** 方向：0 北 1 东 2 南 3 西 */
export type Dir = 0 | 1 | 2 | 3;

export interface Board {
  cols: number;
  rows: number;
  /** 正门在南墙，占 [doorX, doorX + doorW) 列；顾客从这儿离开 */
  doorX: number;
  doorW: number;
  /** 顾客从后墙这一列进来 */
  entryX: number;
}
