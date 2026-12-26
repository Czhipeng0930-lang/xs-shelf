import type { KindId } from './kinds';

export type PerkId =
  | 'lucky' | 'jump' | 'interest' | 'thrift' | 'refund' | 'heart' | 'fever' | 'charge' | 'word' | 'last' | 'opening' | 'bigfish' | 'single' | 'set' | 'shine' | 'crit'
  | 'sweep' | 'relay' | 'burst' | 'small' | 'rush' | 'cash' | 'echo'
  | 'snack' | 'drink' | 'promo' | 'chill' | 'bulk' | 'daily' | 'fresh' | 'ice';

export interface PerkDef {
  id: PerkId;
  name: string;
  desc: string;
  /** 只有带了这种货架才会出 */
  kind?: KindId;
  /** 能拿几次 */
  max: number;
  /** 打到第几关才进池子；不写就是一开始就有 */
  from?: number;
}

export const PERKS: Record<PerkId, PerkDef> = {
  lucky: { id: 'lucky', name: '厂家直供', desc: '新摆的货架，四成机会直接是精品', max: 2 },
  jump: { id: 'jump', name: '神来之手', desc: '合成有两成机会连跳一级，到黄金为止', max: 2 },
  interest: { id: 'interest', name: '钱生钱', desc: '清一波多 ¥50，手上每 ¥40 再多 ¥20，最多到 ¥150', max: 1 },
  thrift: { id: 'thrift', name: '老主顾价', desc: '进货涨价慢一半，每进一件送一次换一批', max: 1 },
  refund: { id: 'refund', name: '清仓甩卖', desc: '合掉、拆掉时，剩货当场分给四周的人', max: 1, from: 19 },
  heart: { id: 'heart', name: '好评返场', desc: '口碑上限加 6 并回满，不漏人再回 1 点', max: 2 },
  fever: { id: 'fever', name: '大促加时', desc: '大促多 4 秒，其间照样攒人气，合成一次再延 2 秒', max: 2 },
  charge: { id: 'charge', name: '人气王', desc: '大促攒三成就能放，开场那一抢只剩六成', max: 1 },
  word: { id: 'word', name: '口口相传', desc: '有人买够，旁边的人也跟着买一截', max: 2 },
  last: { id: 'last', name: '临门一脚', desc: '快走到门口的人，对他卖得快一倍', max: 1 },
  opening: { id: 'opening', name: '开门红', desc: '每波头 12 秒，全店卖得快一倍', max: 1 },
  bigfish: { id: 'bigfish', name: '大客户经理', desc: '对推车客和大老板，卖得有两倍半快', max: 2 },
  single: { id: 'single', name: '独一份', desc: '同一种只摆一件的货架，卖得有四倍快', max: 1, from: 17 },
  set: { id: 'set', name: '连锁成排', desc: '同一种有三件以上，每件卖得快五成', max: 1 },
  shine: { id: 'shine', name: '金碧辉煌', desc: '黄金以上卖得快两成，四周也跟着快', max: 1 },
  crit: { id: 'crit', name: '爆款体质', desc: '除了冷柜，每件都多一成机会爆单', max: 2 },
  sweep: { id: 'sweep', name: '眼疾手快', desc: '每扫一份小费，全店卖得快一阵', max: 1 },
  relay: { id: 'relay', name: '接力吆喝', desc: '吆喝后卖得更快更久，还传给上下左右', max: 1, from: 16 },
  burst: { id: 'burst', name: '合成酬宾', desc: '每次合成，全店卖得快一倍，3 秒', max: 1 },
  small: { id: 'small', name: '小店精神', desc: '没到黄金的货架，卖得有 3.6 倍快', max: 1 },
  rush: { id: 'rush', name: '连轴转', desc: '提前叫下一波，全店卖得快一倍，12 秒', max: 1, from: 14 },
  cash: { id: 'cash', name: '财大气粗', desc: '手上每 ¥30，全店卖得快 7%，最多 35%', max: 1, from: 18 },
  echo: { id: 'echo', name: '返场大促', desc: '马上攒满一场；每放一场，立刻攒回六成', max: 1, from: 12 },
  snack: { id: 'snack', name: '零食狂欢', desc: '零食架爆单变四倍半', kind: 'snack', max: 1 },
  drink: { id: 'drink', name: '第二瓶半价', desc: '饮料架多招呼一位', kind: 'drink', max: 2 },
  promo: { id: 'promo', name: '满地红', desc: '堆头波及范围 +60%', kind: 'promo', max: 1 },
  chill: { id: 'chill', name: '冰到不想走', desc: '正冰着的顾客，全店对他卖得快一成半', kind: 'chill', max: 1 },
  bulk: { id: 'bulk', name: '整箱搬走', desc: '仓储架卖得快三成半', kind: 'bulk', max: 2 },
  daily: { id: 'daily', name: '薄利多销', desc: '日用架赚的翻倍', kind: 'daily', max: 1 },
  fresh: { id: 'fresh', name: '试吃上瘾', desc: '试吃能叠两倍高', kind: 'fresh', max: 1 },
  ice: { id: 'ice', name: '见者有份', desc: '冰棍多传两位', kind: 'ice', max: 1 },
};
export const PERK_IDS = Object.keys(PERKS) as PerkId[];

/** 冒险：给点代价，换一样狠的。想稳就不碰 */
export type RiskId = 'dare' | 'stake' | 'boast' | 'loan';
export interface RiskDef {
  id: RiskId;
  name: string;
  gain: string;
  cost: string;
  /** 掉几点口碑 */
  hearts: number;
  /** 打到第几关才会出这张 */
  from: number;
}
export const RISKS: Record<RiskId, RiskDef> = {
  dare: { id: 'dare', name: '三样全要', gain: '上面三项本事一起拿', cost: '掉 2 点口碑，下回没得挑', hearts: 2, from: 5 },
  stake: { id: 'stake', name: '押上招牌', gain: '最高级的两件货架各升一级', cost: '掉 1 点口碑', hearts: 1, from: 5 },
  boast: { id: 'boast', name: '放出话去', gain: '伺候好了，连挑两项本事', cost: '下一波多来一位更难缠的大老板', hearts: 0, from: 13 },
  loan: { id: 'loan', name: '先赊一批', gain: '马上到手一笔钱，本事照挑', cost: '后面进货都贵一成', hearts: 0, from: 15 },
};
export const RISK_IDS = Object.keys(RISKS) as RiskId[];

/** 输了以后，下一局开局先挑一样帮手 */
export type BoonId = 'cash' | 'shelf' | 'perk' | 'voice' | 'heart' | 'price';
export const BOONS: Record<BoonId, { name: string; desc: string }> = {
  cash: { name: '街坊凑钱', desc: '开局多 ¥60，每清一波再多 ¥15' },
  shelf: { name: '老店转让', desc: '开局就摆好一件旗舰货架' },
  perk: { name: '老师傅带路', desc: '开局先送一项专属本事，头一回不再挑' },
  voice: { name: '大嗓门', desc: '这一局吆喝卖得更快更久，歇得也短' },
  heart: { name: '老街坊撑腰', desc: '这一局多 2 点口碑' },
  price: { name: '批发市场', desc: '头 10 次进货都半价' },
};
export const BOON_IDS = Object.keys(BOONS) as BoonId[];
