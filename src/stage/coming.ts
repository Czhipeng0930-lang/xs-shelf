import { RULES, type Battle, type BattleEvent, type Guest } from '../game/battle';
import * as kindsMod from '../game/kinds';
import { KINDS, MAX_TIER, type KindId, type Tier } from '../game/kinds';
import type { Theme } from '../game/levels';

/**
 * 薄薄一层转接：第四轮的规则（难一档、璀璨后开、快递挑货架、四位老板、吆喝提示）从别的分支来。
 * 规则在就照规则，不在就按老样子。合进来以后，除了 primeText、freeMerges、trickWord，都能换成直接引用。
 */
interface Rules {
  maxTier?: Tier;
  shoutTip?: boolean;
  canUnpack?(bay: number): boolean;
  unpack(bay?: number): boolean;
}
const rules = (b: Battle) => b as unknown as Rules;

/** 最高能合到几级 */
export const maxTierOf = (b: Battle): Tier => rules(b).maxTier ?? MAX_TIER;
/** 要不要在货架上指给他看：现在该喊哪件 */
export const shoutTip = (b: Battle): boolean => rules(b).shoutTip ?? (b.def.id === 2 || b.def.id === 3);
/** 快递能不能给这件升级 */
export const canUnpack = (b: Battle, bay: number): boolean => {
  const s = b.bays[bay];
  return rules(b).canUnpack?.(bay) ?? (!!s && s.tier < Math.min(RULES.parcelTier, maxTierOf(b)));
};
/** 点一下 = 不给 bay；拖到哪件上就是哪件 */
export const unpackTo = (b: Battle, bay?: number): boolean => (bay === undefined ? rules(b).unpack() : rules(b).unpack(bay));

/** 这一局打的是不是难一档；s 是 useStore.getState() */
export const isHard = (s: object): boolean => {
  const { hard, mode } = s as { hard?: boolean; mode?: string };
  return hard === true && mode === 'level';
};

/** 这家店的老板叫什么 */
export const bossName = (t: Theme): string =>
  (kindsMod as { BOSSES?: Record<Theme, { name: string }> }).BOSSES?.[t].name ?? { corner: '房东太太', fresh: '美食评委', bulk: '包工头', flagship: '大股东' }[t];

/** 老板使招：corner 封住 bay（后面跟一条 stun），fresh 吃腻了 shelf，bulk 喊来 n 位，flagship 抽走 coins */
export interface Trick {
  who: Theme;
  x: number;
  y: number;
  bay?: number;
  shelf?: KindId;
  n?: number;
  coins?: number;
}
export const trickOf = (e: BattleEvent): Trick | null => ((e as { kind: string }).kind === 'trick' ? (e as unknown as Trick) : null);
/** 使招那一刻冒出来的一句短话 */
export const trickWord = (t: Trick): string =>
  ({ corner: '贴封条！吆喝能撕', fresh: `吃腻${t.shelf ? KINDS[t.shelf].name : ''}了`, bulk: '兄弟们，来！', flagship: `抽走 ¥${t.coins ?? 0}` })[t.who];
/** 老板脚边一直挂着的小字：腻了哪种、攥着你多少钱。没有就是 null */
export const bossNote = (g: Guest): string | null => {
  const { bored, held } = g as { bored?: KindId | null; held?: number };
  return bored ? `腻了${KINDS[bored].name}` : held ? `攥着 ¥${held}` : null;
};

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
