import { RULES, type Battle, type BattleEvent } from '../game/battle';
import type { KindId } from '../game/kinds';

/**
 * 规则那边正在加的东西，画面先照约定接上。
 * 合并以后 Battle 自己就有这些了：把用到这里的地方改成直接读，这个文件删掉。
 */
export type Coming =
  | { kind: 'parcel'; x: number; y: number }
  | { kind: 'unpack'; x: number; y: number; bay?: number; shelf?: KindId; coins?: number }
  /** 旧规则：冷场时店员白升一级 */
  | { kind: 'helper'; bay: number };

export interface Spot {
  x: number;
  y: number;
  t: number;
}

interface More {
  parcel?: Spot | null;
  unpack?: () => boolean;
}

export const parcelOf = (b: Battle): Spot | null => (b as unknown as More).parcel ?? null;
export const unpack = (b: Battle): boolean => (b as unknown as More).unpack?.() ?? false;
export const coming = (e: BattleEvent): Coming => e as unknown as Coming;

/** 旺铺多卖几成，写在牌子上 */
export function primeText(): string {
  const more = Math.round((((RULES as { prime?: number }).prime ?? 1.6) - 1) * 10);
  return more === 10 ? '多卖一倍' : `多卖 ${more} 成`;
}

/**
 * 这一批事件里，哪几次升级是白送的（小单、快递、冒险牌……）。白送的动静要比自己合的小。
 * 规则在同一拍里把“为什么送”和 merge 挨着发出来，照这个认；merge 上直接写了 free 就听它的。
 */
export function freeMerges(list: BattleEvent[]): Set<BattleEvent> {
  const out = new Set<BattleEvent>();
  const take = (i: number, bay?: number) => {
    const m = list[i];
    if (m?.kind !== 'merge' || (bay !== undefined && m.bay !== bay)) return false;
    out.add(m);
    return true;
  };
  list.forEach((e, i) => {
    const c = coming(e);
    if (e.kind === 'merge' && (e as { free?: boolean }).free) out.add(e);
    else if (c.kind === 'helper' || c.kind === 'unpack') {
      if (c.bay !== undefined && !take(i + 1, c.bay)) take(i - 1, c.bay);
    } else if (e.kind === 'order' && e.order.reward === 'lift') take(i - 1);
    else if (e.kind === 'risk' && e.risk === 'stake') for (let k = i - 1; k >= i - 2 && take(k); k--);
  });
  return out;
}
