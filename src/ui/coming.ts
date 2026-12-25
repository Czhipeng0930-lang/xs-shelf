import * as battleMod from '../game/battle';
import type { Battle } from '../game/battle';
import * as kindsMod from '../game/kinds';
import { MAX_TIER, type Tier } from '../game/kinds';
import * as levelsMod from '../game/levels';
import type { Theme } from '../game/levels';
import * as perksMod from '../game/perks';
import { PERKS, RISKS, type PerkId, type RiskId } from '../game/perks';
import * as saveMod from '../game/save';
import { getSave, reached } from '../game/save';
import * as storeMod from '../game/store';
import { savedRun, useStore, type Result } from '../game/store';

/**
 * 薄薄一层转接：第四轮的规则（难一档、璀璨后开、本事后开、四位老板）从别的分支来。
 * 规则在，就照规则；不在，就当没有这回事，界面上不露面。规则合进来以后，这里每个函数都能换成直接引用。
 */
export interface Twist {
  id: string;
  name: string;
  desc: string;
}
export interface Boss {
  name: string;
  desc: string;
  trick: string;
}
interface Rules {
  canHard(level: number): boolean;
  totalCrowns(): number;
  twistOf(level: number): Twist;
  BOSSES: Record<Theme, Boss>;
  perkOpen(p: PerkId): boolean;
  riskOpen(r: RiskId): boolean;
}
const rules = { ...battleMod, ...kindsMod, ...levelsMod, ...perksMod, ...saveMod, ...storeMod } as unknown as Partial<Rules>;

// ---------- 难一档 ----------
export const canHard = (level: number): boolean => rules.canHard?.(level) ?? false;
/** 有没有第四轮这批规则（难一档、璀璨后开）：没有就一个字都不提 */
export const hardExists = (): boolean => !!rules.canHard;
export const twistOf = (level: number): Twist | null => rules.twistOf?.(level) ?? null;
const crowns = () => (getSave() as { crowns?: Record<number, true> }).crowns ?? {};
export const hasCrown = (level: number): boolean => !!crowns()[level];
export const totalCrowns = (): number => rules.totalCrowns?.() ?? Object.keys(crowns()).length;
/** 这一局打的是不是难一档 */
export const useHard = (): boolean => useStore((s) => (s as { hard?: boolean }).hard === true && s.mode === 'level');
export const hardNow = (): boolean => (useStore.getState() as { hard?: boolean }).hard === true;
export const savedHard = (): boolean => (savedRun() as { hard?: boolean } | null)?.hard === true;
export function startLevel(level: number, hard = false) {
  const { start } = useStore.getState();
  if (hard && canHard(level)) (start as unknown as (mode: 'level', level: number, hard: boolean) => void)('level', level, true);
  else start('level', level);
}
/** 这顶皇冠是不是刚得的；早就有了的，再过一遍不算新的 */
export const newCrown = (r: Result): boolean => (r as { crown?: boolean }).crown ?? true;
/** 这一局的附加规矩；普通局是 null */
export const twistIn = (b: Battle): Twist | null => (b as { twist?: Twist | null }).twist ?? null;

// ---------- 璀璨第 6 关起 ----------
export const GEM_FROM = 6;
export const maxTierOf = (b: Battle): Tier => (b as { maxTier?: Tier }).maxTier ?? MAX_TIER;
/** 规则里有没有“前几关封顶黄金”这回事 */
export const gemGated = (b: Battle): boolean => 'maxTier' in b;

// ---------- 后面才开的本事、冒险牌：从第几关起能碰上 ----------
export const perkFrom = (p: PerkId): number => (PERKS[p] as { from?: number }).from ?? 1;
export const riskFrom = (r: RiskId): number => (RISKS[r] as { from?: number }).from ?? 1;
export const perkOpen = (p: PerkId): boolean => rules.perkOpen?.(p) ?? perkFrom(p) <= reached();
export const riskOpen = (r: RiskId): boolean => rules.riskOpen?.(r) ?? riskFrom(r) <= reached();
/** 这回过关新开的本事、冒险牌 */
export const unlockOf = (r: Result): (PerkId | RiskId)[] => {
  const { unlockPerk, unlockRisk } = r as { unlockPerk?: PerkId | null; unlockRisk?: RiskId | null };
  return [unlockPerk, unlockRisk].filter((x) => x != null);
};
export const isRisk = (id: PerkId | RiskId): id is RiskId => id in RISKS;

// ---------- 四位老板 ----------
export const bossOf = (theme: Theme): Boss | null => rules.BOSSES?.[theme] ?? null;

