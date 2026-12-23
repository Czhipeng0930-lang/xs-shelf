import { FIXTURES } from '../game/catalog';
import { rulesOf, type GameState } from '../game/engine';
import { tierOf } from '../game/progress';
import type { FixtureTypeId } from '../game/types';

/** 第一次见到这种货架时，一句话说清怎么摆 */
const HOW: Partial<Record<FixtureTypeId, string>> = {
  'upright-chiller': '背靠黄色电源墙',
  'wood-display': '摆在门口附近',
  'island-freezer': '离立式冷柜近一点',
  'warehouse-rack': '背靠墙、离冷柜远一点',
};

/** 店面变大、上新货架这类提示要用 */
export function whatsNew(g: Pick<GameState, 'day' | 'stage' | 'storeLevel' | 'justUpgraded'>): string | null {
  if (g.day < 2) return null;
  const up = g.stage === 0 && g.justUpgraded !== null;
  if (g.stage === 0 && !up) return null;
  const a = rulesOf(g.stage === 0 ? { ...g, storeLevel: g.storeLevel - 1 } : { ...g, day: g.day - 1 });
  const b = rulesOf(g);
  const out: string[] = [];
  if (up) out.push(`升级成${tierOf(g.storeLevel).name}`);
  if (b.rows > a.rows) out.push('店面扩大了，多出两排空地');
  else if (b.cols > a.cols) out.push('店面加宽了一格');
  const fresh = b.types.filter((t) => !a.types.includes(t));
  if (fresh.length) out.push(`新货架到店：${fresh.map((t) => `${FIXTURES[t].name}（${HOW[t] ?? FIXTURES[t].hint}）`).join('、')}`);
  return out.length ? out.join('。') : null;
}
