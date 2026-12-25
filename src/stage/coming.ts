import { RULES, type BattleEvent } from '../game/battle';

/** 旺铺多卖几成，写在牌子上 */
export function primeText(): string {
  const more = Math.round((RULES.prime - 1) * 10);
  return more === 10 ? '多卖一倍' : `多卖 ${more} 成`;
}

/**
 * 这一批事件里，哪几次升级是白送的（小单、老板夸奖、冒险牌）。白送的动静要比自己合的小。
 * 规则在同一拍里把“为什么送”和 merge 挨着发出来，照这个认。快递的升级不发 merge。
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
    if (e.kind === 'praise') take(i + 1, e.bay);
    else if (e.kind === 'order' && e.order.reward === 'lift') take(i - 1);
    else if (e.kind === 'risk' && e.risk === 'stake') for (let k = i - 1; k >= i - 2 && take(k); k--);
  });
  return out;
}
