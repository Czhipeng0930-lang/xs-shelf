import { newGame, place, upgradeFixture, type GameState } from '../game/engine';
import type { FixtureTypeId, Level, Rot } from '../game/types';

type Spot = [FixtureTypeId, Level, number, number, Rot, number];

/** 每一关一间样板店 */
const LAYOUT: Spot[][] = [
  [
    ['single-wall', 1, 0, 0, 0, 1],
    ['single-wall', 2, 2, 0, 0, 0],
    ['upright-chiller', 3, 5, 0, 0, 0],
    ['double-gondola', 2, 1, 2, 0, 2],
    ['double-gondola', 3, 3, 2, 0, 0],
    ['endcap', 3, 5, 2, 0, 0],
    ['double-gondola', 4, 1, 5, 0, 0],
    ['double-gondola', 4, 3, 5, 0, 1],
    ['promo-display', 4, 0, 7, 0, 0],
    ['checkout', 1, 5, 8, 2, 0],
  ],
  [
    ['upright-chiller', 3, 0, 0, 0, 0],
    ['upright-chiller', 3, 2, 0, 0, 0],
    ['single-wall', 2, 5, 0, 0, 0],
    ['island-freezer', 4, 1, 2, 0, 0],
    ['island-freezer', 2, 3, 2, 0, 1],
    ['single-wall', 2, 7, 2, 1, 2],
    ['wood-display', 4, 1, 4, 0, 0],
    ['wood-display', 3, 4, 4, 0, 1],
    ['promo-display', 3, 0, 7, 0, 0],
    ['checkout', 1, 6, 8, 2, 0],
  ],
  [
    ['warehouse-rack', 4, 0, 0, 0, 0],
    ['warehouse-rack', 2, 3, 0, 0, 1],
    ['warehouse-rack', 3, 6, 0, 0, 0],
    ['warehouse-rack', 1, 1, 3, 0, 1],
    ['warehouse-rack', 4, 4, 3, 0, 1],
    ['double-gondola', 3, 1, 5, 0, 0],
    ['double-gondola', 4, 3, 5, 0, 1],
    ['endcap', 3, 5, 5, 0, 0],
    ['wood-display', 2, 7, 5, 0, 0],
    ['promo-display', 4, 0, 8, 0, 1],
    ['checkout', 1, 7, 9, 2, 0],
  ],
  [
    ['upright-chiller', 4, 0, 0, 0, 0],
    ['upright-chiller', 3, 2, 0, 0, 0],
    ['warehouse-rack', 4, 5, 0, 0, 0],
    ['island-freezer', 3, 1, 2, 0, 0],
    ['island-freezer', 4, 4, 2, 0, 1],
    ['double-gondola', 4, 1, 4, 0, 1],
    ['endcap', 4, 5, 4, 0, 0],
    ['single-wall', 3, 8, 3, 1, 2],
    ['wood-display', 4, 1, 6, 0, 0],
    ['wood-display', 3, 5, 6, 0, 1],
    ['promo-display', 4, 0, 9, 0, 0],
    ['checkout', 1, 7, 10, 2, 0],
  ],
];

const demos = new Map<number, GameState>();

/** 首页背景：这一关做好以后的样子 */
export function demoShop(stage: number): GameState {
  const hit = demos.get(stage);
  if (hit) return hit;
  let s = newGame('chapter', 7, stage);
  for (const [typeId, level, x, y, rot, variant] of LAYOUT[stage - 1] ?? LAYOUT[0]) {
    const uid = s.nextUid;
    const next = place({ ...s, coins: 1e7, placedToday: 0, nextUid: uid + 1, hand: [{ uid, typeId, level: 1, variant }] }, typeId, 1, x, y, rot);
    if (!next) continue;
    s = next;
    const id = s.placements[s.placements.length - 1].id;
    for (let l = 1; l < level; l++) s = upgradeFixture({ ...s, coins: 1e7 }, id) ?? s;
  }
  demos.set(stage, s);
  return s;
}
