import type { Rng } from './rng';

/** 街坊小单：营业时一直挂着一张，做成了马上有好处，再换下一张 */
export type OrderKind = 'merge' | 'serve' | 'tips' | 'streak' | 'shout' | 'gold' | 'clean';
export type RewardKind = 'coins' | 'voice' | 'card' | 'fever';

export interface Order {
  id: number;
  kind: OrderKind;
  need: number;
  have: number;
  reward: RewardKind;
  /** reward 是 coins 时给多少 */
  coins: number;
}

export const orderText = (o: Order): string =>
  ({
    merge: `合成 ${o.need} 次`,
    serve: `招呼 ${o.need} 位顾客`,
    tips: `扫 ${o.need} 份小费`,
    streak: `连着招呼 ${o.need} 位`,
    shout: `吆喝 ${o.need} 次`,
    gold: '合出一件更高级的',
    clean: '这一波一位不漏',
  })[o.kind];

export const rewardText = (o: Order): string => ({ coins: `¥${o.coins}`, voice: '马上能吆喝', card: '来张精品卡', fever: '大促攒两成' })[o.reward];

/** 单子按进度出：前面是小活，后面越来越讲究 */
export function drawOrder(rng: Rng, id: number, wave: number, last: OrderKind | null): Order {
  const pool: [OrderKind, number][] = [
    ['merge', wave < 3 ? 1 : 2],
    ['serve', 8 + Math.min(16, wave)],
    ['tips', 6 + Math.min(10, wave)],
    ['shout', wave < 4 ? 1 : 2],
  ];
  if (wave >= 2) pool.push(['streak', 6 + Math.min(14, wave)]);
  if (wave >= 3) pool.push(['clean', 1], ['gold', 1]);
  const [kind, need] = rng.pick(pool.filter(([k]) => k !== last));
  const reward = rng.pick<RewardKind>(['coins', 'coins', 'voice', 'card', 'fever']);
  return { id, kind, need, have: 0, reward, coins: 8 + wave * 3 };
}
