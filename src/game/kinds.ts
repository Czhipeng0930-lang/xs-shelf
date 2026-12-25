import type { FixtureTypeId, Level } from './types';

/** 八种货架，各有各的招呼法 */
export type KindId = 'snack' | 'drink' | 'promo' | 'chill' | 'bulk' | 'daily' | 'fresh' | 'ice';

export interface KindDef {
  id: KindId;
  name: string;
  /** 一句话说清它厉害在哪 */
  role: string;
  /** 升到旗舰多出来的本事 */
  star: string;
  model: FixtureTypeId;
  variant: number;
  color: string;
  price: number;
  power: number;
  every: number;
  range: number;
  /** 从第几关起能用 */
  from: number;
}

export const KINDS: Record<KindId, KindDef> = {
  snack: { id: 'snack', name: '零食架', role: '均衡，偶尔爆单打三倍', star: '爆单更勤', model: 'double-gondola', variant: 0, color: '#ff8a2a', price: 20, power: 10, every: 0.8, range: 2.5, from: 1 },
  drink: { id: 'drink', name: '饮料架', role: '出货飞快，专治跑得快的', star: '一次招呼两位', model: 'endcap', variant: 0, color: '#35a7ff', price: 20, power: 5, every: 0.36, range: 2.2, from: 1 },
  promo: { id: 'promo', name: '促销堆头', role: '一扔一片，专治扎堆的', star: '波及范围更大', model: 'promo-display', variant: 0, color: '#ff4d4d', price: 26, power: 7.5, every: 1.15, range: 2.4, from: 1 },
  chill: { id: 'chill', name: '冷柜', role: '冰爽一下，附近的人走慢', star: '减速更狠', model: 'upright-chiller', variant: 0, color: '#58d6f0', price: 24, power: 5.2, every: 1.3, range: 2.3, from: 2 },
  bulk: { id: 'bulk', name: '仓储架', role: '慢但管饱，专治推车和挑剔客', star: '大单加得更多', model: 'warehouse-rack', variant: 0, color: '#f0a63a', price: 34, power: 26, every: 2.3, range: 3.3, from: 4 },
  daily: { id: 'daily', name: '日用架', role: '每卖几件多赚 3 块，带快左右邻居', star: '赚得更多', model: 'single-wall', variant: 2, color: '#a675ff', price: 22, power: 6.6, every: 0.9, range: 2.3, from: 6 },
  fresh: { id: 'fresh', name: '生鲜台', role: '越试吃越想买，专治大客户', star: '叠得更高', model: 'wood-display', variant: 0, color: '#6fce3f', price: 30, power: 6.7, every: 0.7, range: 2.3, from: 9 },
  ice: { id: 'ice', name: '冰柜', role: '冰棍传着吃，一人传三人', star: '多传两位', model: 'island-freezer', variant: 0, color: '#7c9bff', price: 28, power: 9.3, every: 1, range: 2.4, from: 12 },
};
export const KIND_IDS = Object.keys(KINDS) as KindId[];

/**
 * 招牌货架：旗舰以上，再加上这种货架的专属本事，就能变身。一种只能有一件。
 * 每种变身换一套打法，不只是加数。
 * power 是变身以后卖力再乘多少：花样本身不够猛的多给一点。
 */
export const SIGS: Record<KindId, { name: string; desc: string; power: number }> = {
  snack: { name: '爆米花机', desc: '爆单时爆米花四溅，旁边的人都接到', power: 1.12 },
  drink: { name: '畅饮喷泉', desc: '一次多招呼四位', power: 1.35 },
  promo: { name: '抢购台', desc: '砸中的地方留下抢购圈，路过的都要买', power: 1.05 },
  chill: { name: '冰雪屋', desc: '每冒三次冷气，圈里的人定住一会儿', power: 1.2 },
  bulk: { name: '整车批发', desc: '一箱砸下来，后面四位跟着分', power: 1.05 },
  daily: { name: '会员柜台', desc: '左右邻居再快五成，赚的钱变三倍', power: 1.25 },
  fresh: { name: '试吃专场', desc: '吃上瘾的会带着旁边的人一起上瘾', power: 1.25 },
  ice: { name: '冰淇淋车', desc: '一路传下去，传八位都不减量', power: 1.3 },
};
export const SIG_TIER = 3;

export type Tier = 1 | 2 | 3 | 4 | 5;
export const TIER_NAME = ['普通', '精品', '旗舰', '黄金', '璀璨黄金'] as const;
/** 两件合一件，卖力是原来的 2.5 倍多，还腾出一个货位 */
export const TIER_POWER = [1, 2.55, 6.6, 17, 44] as const;
export const MAX_TIER: Tier = 5;
/** 第五级还是黄金的样子，光更强 */
export const looksOf = (t: Tier): Level => Math.min(4, t) as Level;

export type GuestKind = 'normal' | 'fast' | 'kid' | 'cart' | 'picky' | 'naughty' | 'star' | 'boss';

export interface GuestDef {
  name: string;
  tip: string;
  hp: number;
  speed: number;
  /** 每件货要被他挑掉多少（按这一波的基准需求算） */
  armor: number;
  coins: number;
  hearts: number;
}

export const GUESTS: Record<GuestKind, GuestDef> = {
  normal: { name: '街坊', tip: '普通顾客', hp: 1, speed: 1.35, armor: 0, coins: 1, hearts: 1 },
  fast: { name: '赶时间', tip: '跑得快，要得少', hp: 0.7, speed: 2.4, armor: 0, coins: 1, hearts: 1 },
  kid: { name: '放学娃', tip: '一来一大群', hp: 0.36, speed: 1.6, armor: 0, coins: 0.4, hearts: 1 },
  cart: { name: '推车客', tip: '要得多，走得慢', hp: 3.6, speed: 1.08, armor: 0, coins: 2.6, hearts: 1 },
  picky: { name: '挑剔客', tip: '小件看不上，要大件或高级货架', hp: 1.4, speed: 1.3, armor: 0.2, coins: 1.5, hearts: 1 },
  naughty: { name: '捣蛋鬼', tip: '路过会弄乱货架，停摆几秒', hp: 1.3, speed: 1.7, armor: 0, coins: 1.4, hearts: 1 },
  star: { name: '带货主播', tip: '身边的人都走得更快', hp: 2, speed: 1.35, armor: 0, coins: 2, hearts: 1 },
  boss: { name: '大老板', tip: '要得特别多，走了掉 3 点口碑', hp: 11, speed: 0.8, armor: 0.1, coins: 12, hearts: 3 },
};
