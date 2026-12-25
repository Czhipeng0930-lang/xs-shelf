import { getSave, patchSave } from './save';

/** 首页一直挂着的三个目标：近的再打一局就到，远的慢慢攒 */
export type StatId = 'served' | 'merges' | 'tips' | 'golds' | 'sigs' | 'bosses' | 'orders' | 'waves';
export interface Quest {
  stat: StatId;
  need: number;
}
/** 三个位置分别给多少券；新目标出来时，进度已经走了多少 */
export const QUEST_SLOTS = [
  { reward: 12, ahead: 0.82 },
  { reward: 25, ahead: 0.72 },
  { reward: 60, ahead: 0.62 },
] as const;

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

const STATS = Object.keys(TEXT) as StatId[];
/** 新目标出来时至少已经走了这么多 */
export const QUEST_MIN = 0.6;

/** 照已经攒下的数定下一个目标：凑个整数好记，又不能离得太远 */
function goal(have: number, ahead: number): number {
  const want = have / ahead;
  for (const step of [500, 100, 50, 10, 5, 1]) {
    const need = Math.ceil(want / step) * step;
    if (step <= want / 8 && need > have && have / need >= QUEST_MIN) return need;
  }
  return Math.max(have + 1, Math.floor(want));
}

const START: Quest[] = [{ stat: 'merges', need: 5 }, { stat: 'golds', need: 2 }, { stat: 'served', need: 150 }];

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
  const taken = new Set(all.map((x) => x.stat));
  // 按顺序往后找一个没挂着的；已经攒到六成以上的才挂，没碰过的不拿来吓人
  const from = STATS.indexOf(q.stat);
  const list = STATS.map((_, i) => STATS[(from + (i + 1) * 3) % STATS.length]).filter((x) => !taken.has(x) || x === q.stat);
  const near = (x: StatId) => {
    const have = s.counts[x] ?? 0;
    return have / goal(have, QUEST_SLOTS[slot].ahead);
  };
  const stat = list.find((x) => near(x) >= QUEST_MIN) ?? list.reduce((a, x) => (near(x) > near(a) ? x : a));
  const need = goal(s.counts[stat] ?? 0, QUEST_SLOTS[slot].ahead);
  const { reward } = QUEST_SLOTS[slot];
  patchSave({ quests: all.map((x, i) => (i === slot ? { stat, need } : x)), tickets: s.tickets + reward });
  return reward;
}

export const questsReady = () => questsNow().filter((q) => questHave(q) >= q.need).length;
