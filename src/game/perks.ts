import type { KindId } from './kinds';

export type PerkId =
  | 'lucky' | 'jump' | 'interest' | 'thrift' | 'refund' | 'heart' | 'fever' | 'charge' | 'word' | 'last' | 'opening' | 'bigfish' | 'single' | 'set' | 'shine' | 'crit'
  | 'snack' | 'drink' | 'promo' | 'chill' | 'bulk' | 'daily' | 'fresh' | 'ice';

export interface PerkDef {
  id: PerkId;
  name: string;
  desc: string;
  /** 只有带了这种货架才会出 */
  kind?: KindId;
  /** 能拿几次 */
  max: number;
}

export const PERKS: Record<PerkId, PerkDef> = {
  lucky: { id: 'lucky', name: '厂家直供', desc: '进货有 20% 机会直接来精品', max: 2 },
  jump: { id: 'jump', name: '神来之手', desc: '合成时有 15% 机会连跳一级', max: 2 },
  interest: { id: 'interest', name: '钱生钱', desc: '每波结束，手上每 ¥40 多给 ¥8，最多 ¥40', max: 1 },
  thrift: { id: 'thrift', name: '老主顾价', desc: '进货涨价慢一半', max: 1 },
  refund: { id: 'refund', name: '原价回收', desc: '拆货架退全款，货位随便换', max: 1 },
  heart: { id: 'heart', name: '好评返场', desc: '马上回 2 点口碑', max: 3 },
  fever: { id: 'fever', name: '大促加时', desc: '大促多持续 3 秒', max: 2 },
  charge: { id: 'charge', name: '人气王', desc: '大促攒得快四成', max: 1 },
  word: { id: 'word', name: '口口相传', desc: '买够的顾客会种草，身边的人也算买了一截', max: 2 },
  last: { id: 'last', name: '临门一脚', desc: '快走到门口的顾客，多买六成', max: 1 },
  opening: { id: 'opening', name: '开门红', desc: '每波头 6 秒，出货快七成', max: 1 },
  bigfish: { id: 'bigfish', name: '大客户经理', desc: '推车客和大老板多买四成', max: 2 },
  single: { id: 'single', name: '独一份', desc: '店里只有一件的货架，卖力 +70%', max: 1 },
  set: { id: 'set', name: '连锁成排', desc: '同一种有三件以上，每件 +40%', max: 1 },
  shine: { id: 'shine', name: '金碧辉煌', desc: '黄金货架再快三成，带动四周', max: 1 },
  crit: { id: 'crit', name: '爆款体质', desc: '所有货架都有 12% 机会爆单', max: 2 },
  snack: { id: 'snack', name: '零食狂欢', desc: '零食架爆单变五倍', kind: 'snack', max: 1 },
  drink: { id: 'drink', name: '第二瓶半价', desc: '饮料架多招呼一位', kind: 'drink', max: 2 },
  promo: { id: 'promo', name: '满地红', desc: '堆头波及范围 +45%', kind: 'promo', max: 1 },
  chill: { id: 'chill', name: '冰到不想走', desc: '被冰过的顾客，多买三成五', kind: 'chill', max: 1 },
  bulk: { id: 'bulk', name: '整箱搬走', desc: '仓储架出货快四成', kind: 'bulk', max: 2 },
  daily: { id: 'daily', name: '薄利多销', desc: '日用架赚的翻倍', kind: 'daily', max: 1 },
  fresh: { id: 'fresh', name: '试吃上瘾', desc: '试吃能叠两倍高', kind: 'fresh', max: 1 },
  ice: { id: 'ice', name: '见者有份', desc: '冰棍多传三位', kind: 'ice', max: 1 },
};
export const PERK_IDS = Object.keys(PERKS) as PerkId[];
