import type { Battle } from '../game/battle';
import { getSave, helpFor } from '../game/save';
import * as store from '../game/store';
import type { Mode, Result } from '../game/store';

/**
 * 规则那边正在补的几样，先按约定（TEAM2.md）接好。规则有了就用规则的，没有才走后面的代替。
 * 合并以后：`??` 右边全删掉，几个函数直接换成 b.cashBonus、b.smallCount、b.perkNext、savedRun()、resume()、dropRun()。
 */
export interface Saved {
  mode: Mode;
  level: number;
  wave: number;
  name: string;
}
interface Coming {
  cashBonus?: number;
  smallCount?: number;
  perkNext?: boolean;
}

/** 财大气粗现在加几成 */
export const cashBonus = (b: Battle): number => (b as Coming).cashBonus ?? Math.min(0.35, Math.floor(b.coins / 50) * 0.07);
/** 小店精神现在管几件 */
export const smallCount = (b: Battle): number => (b as Coming).smallCount ?? b.bays.filter((s) => s && s.tier <= 3).length;
/** 眼前这一波清完，有没有本事可挑 */
export const perkNext = (b: Battle): boolean => (b as Coming).perkNext ?? ((b['perkDue'] && !b['skip']) || b.owed);

/** 打到一半、还能接着打的那一局 */
export const savedRun = (): Saved | null => (store as { savedRun?: () => Saved | null }).savedRun?.() ?? null;
const actions = () => store.useStore.getState() as { resume?: () => boolean; dropRun?: () => void };
export const resume = (): boolean => actions().resume?.() ?? false;
/** 不要了：按中途退出结账，人还留在首页 */
export const dropRun = () => actions().dropRun?.();

/** 同一关连输三次以后的特别照顾。规则在 result.rescue 里给名字和说明，界面照着写 */
export interface Rescue {
  name: string;
  desc: string;
}
export const RESCUE_AT = 3;
export function rescueOf(r: Result, mode: Mode, level: number): Rescue | null {
  const given = (r as Result & { rescue?: Rescue | null }).rescue;
  if (given !== undefined) return given;
  if (r.won || mode !== 'level' || (getSave().fails[level] ?? 0) < RESCUE_AT) return null;
  return { name: '街坊都来帮你', desc: `下一局开局多带 ¥${helpFor(level)}` };
}
