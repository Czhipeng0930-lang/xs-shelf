import { getSave, patchSave } from './save';

/** 首页一直挂着的三个目标：近的再打一局就到，远的慢慢攒 */
export type StatId = 'served' | 'merges' | 'tips' | 'golds' | 'sigs' | 'bosses' | 'orders' | 'waves';
export interface Quest {
  stat: StatId;
  need: number;
}
/** 三个位置分别给多少券；新目标出来时，进度已经走了多少 */
export const QUEST_SLOTS = [
  { reward: 12, ahead: 0.75 },
  { reward: 25, ahead: 0.6 },
  { reward: 60, ahead: 0.35 },
] as const;

/** 第一次出现时的数，打一两局就能碰到 */
const BASE: Record<StatId, number> = { served: 60, merges: 10, tips: 40, golds: 1, sigs: 1, bosses: 1, orders: 5, waves: 10 };
const TEXT: Record<StatId, (n: number) => string> = {
  served: (n) => `招呼 ${n} 位顾客`,
  merges: (n) => `合成 ${n} 次`,
  tips: (n) => `扫 ${n} 份小费`,
  golds: (n) => `摆出 ${n} 件黄金货架`,
  sigs: (n) => `让货架变身 ${n} 次`,
  bosses: (n) => `伺候好 ${n} 位大老板`,
  orders: (n) => `做成 ${n} 张街坊小单`,
  waves: (n) => `撑过 ${n} 波`,
};
export const questText = (q: Quest) => TEXT[q.stat](q.need);
export const questHave = (q: Quest) => Math.min(q.need, getSave().counts[q.stat] ?? 0);

/** 凑个整数，好记 */
function round(n: number) {
  const step = n < 10 ? 1 : n < 50 ? 5 : n < 200 ? 10 : n < 1000 ? 50 : 100;
  return Math.ceil(n / step) * step;
}

const START: Quest[] = [{ stat: 'merges', need: 5 }, { stat: 'golds', need: 2 }, { stat: 'served', need: 300 }];

export function questsNow(): Quest[] {
  const { quests } = getSave();
  return quests.length === QUEST_SLOTS.length ? quests : START;
}

/** 领一个做完的目标，换下一个上来；返回给了多少券，没做完是 0 */
export function claimQuest(slot: number): number {
  const all = questsNow();
  const q = all[slot];
  if (!q || questHave(q) < q.need) return 0;
  const s = getSave();
  const order = Object.keys(BASE) as StatId[];
  const taken = new Set(all.map((x) => x.stat));
  // 按顺序往后找一个没挂着的
  let stat = q.stat;
  for (let i = 1; i <= order.length; i++) {
    const x = order[(order.indexOf(q.stat) + i * 3) % order.length];
    if (!taken.has(x)) {
      stat = x;
      break;
    }
  }
  const have = s.counts[stat] ?? 0;
  const need = round(Math.max(BASE[stat] * (slot + 1), (have + BASE[stat] * 0.3) / QUEST_SLOTS[slot].ahead, have + 1));
  const { reward } = QUEST_SLOTS[slot];
  patchSave({ quests: all.map((x, i) => (i === slot ? { stat, need } : x)), tickets: s.tickets + reward });
  return reward;
}

export const questsReady = () => questsNow().filter((q) => questHave(q) >= q.need).length;
