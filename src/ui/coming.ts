import type { Battle } from '../game/battle';
import { BOSSES } from '../game/kinds';
import { twistOf, type Theme } from '../game/levels';
import { PERKS, RISKS, type PerkId, type RiskId } from '../game/perks';
import { canHard, getSave, perkOpen, riskOpen, totalCrowns } from '../game/save';
import { savedRun, useStore, type Result } from '../game/store';

/** 界面常问规则的几句话，攒在一处：难一档、后面才开的东西、老板 */
export { canHard, perkOpen, riskOpen, totalCrowns, twistOf };

// ---------- 难一档 ----------
export const hasCrown = (level: number): boolean => !!getSave().crowns[level];
/** 这一局打的是不是难一档 */
export const useHard = (): boolean => useStore((s) => s.hard && s.mode === 'level');
export const hardNow = (): boolean => useStore.getState().hard;
export const savedHard = (): boolean => savedRun()?.hard === true;
export const startLevel = (level: number, hard = false) => useStore.getState().start('level', level, hard && canHard(level));
/** 这一局的附加规矩；普通局是 null */
export const twistIn = (b: Battle) => b.twist;

/** 璀璨从第几关起能合 */
export const GEM_FROM = 6;

// ---------- 后面才开的本事、冒险牌：从第几关起能碰上 ----------
export const perkFrom = (p: PerkId): number => PERKS[p].from ?? 1;
export const riskFrom = (r: RiskId): number => RISKS[r].from ?? 1;
/** 这回过关新开的本事、冒险牌 */
export const unlockOf = (r: Result): (PerkId | RiskId)[] => [r.unlockPerk, r.unlockRisk].filter((x) => x !== null);
export const isRisk = (id: PerkId | RiskId): id is RiskId => id in RISKS;

// ---------- 四位老板 ----------
export const bossOf = (theme: Theme) => BOSSES[theme];
