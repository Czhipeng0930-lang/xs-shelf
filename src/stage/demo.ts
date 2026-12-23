import { newGame, place, upgradeFixture, type GameState } from '../game/engine';
import type { FixtureTypeId, Level, Rot } from '../game/types';

const LAYOUT: [FixtureTypeId, Level, number, number, Rot, number][] = [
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
];

let demo: GameState | null = null;

/** 首页背景：一间已经升出黄金货架的店 */
export function demoShop(): GameState {
  if (demo) return demo;
  let s = newGame('chapter', 7);
  for (const [typeId, level, x, y, rot, variant] of LAYOUT) {
    const uid = s.nextUid;
    const next = place({ ...s, coins: 1e7, placedToday: 0, nextUid: uid + 1, hand: [{ uid, typeId, level: 1, variant }] }, typeId, 1, x, y, rot);
    if (!next) continue;
    s = next;
    const id = s.placements[s.placements.length - 1].id;
    for (let l = 1; l < level; l++) s = upgradeFixture({ ...s, coins: 1e7 }, id) ?? s;
  }
  demo = s;
  return s;
}
