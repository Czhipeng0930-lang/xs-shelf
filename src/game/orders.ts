import { TIER_NAME, type Tier } from './kinds';
import type { Rng } from './rng';

/** 街坊小单：隔一阵来一张，做成了马上有像样的好处。第一关没有 */
export type OrderKind = 'merge' | 'serve' | 'tips' | 'streak' | 'shout' | 'gold';
export type RewardKind = 'coins' | 'voice' | 'card' | 'fever' | 'lift';

export interface Order {
  id: number;
  kind: OrderKind;
  need: number;
  have: number;
  reward: RewardKind;
  /** 还剩几秒，过时换下一张；life 是一共给多久，画进度条用 */
  t: number;
  life: number;
  /** reward 是 coins 时给多少 */
  coins: number;
  /** reward 是 card 时白送几级的卡 */
  tier?: Tier;
}

export const orderText = (o: Order): string =>
  ({
    merge: `合成 ${o.need} 次`,
    serve: `招呼 ${o.need} 位顾客`,
    tips: `扫 ${o.need} 份小费`,
    streak: `连着招呼 ${o.need} 位`,
    shout: `吆喝 ${o.need} 次`,
    gold: '合出一件旗舰以上的',
  })[o.kind];

export const rewardText = (o: Order): string => ({ coins: `¥${o.coins}`, voice: '下次吆喝加倍', card: `白送${TIER_NAME[(o.tier ?? 2) - 1]}卡`, fever: '大促攒一半', lift: '一件货架升一级' })[o.reward];

/** 出单时店里的情形：第几波、这一波还剩几位、上一张是什么、合得成吗、合得出旗舰吗 */
export interface Scene {
  wave: number;
  crowd: number;
  last: OrderKind | null;
  merge: boolean;
  gold: boolean;
  /** 上一张过时了，这张要简单的 */
  easy: boolean;
}

/** 都是十几二十秒的活，只出眼下做得成的：人少就少要几位，手上没钱就不叫人合成 */
export function drawOrder(rng: Rng, id: number, { wave, crowd, last, merge, gold, easy }: Scene): Order {
  const part = (k: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(crowd * k)));
  const pool: [OrderKind, number, number][] = [['shout', 1, 14]];
  if (merge) pool.push(['merge', 2, 20]);
  if (crowd >= 5) pool.push(['serve', part(0.5, 3, 14), 18], ['tips', part(0.45, 3, 12), 18]);
  if (wave >= 2 && crowd >= 12) pool.push(['streak', part(0.35, 5, 10), 18]);
  if (gold) pool.push(['gold', 1, 20], ['gold', 1, 20]);
  // 头一张和没做成以后的那一张最简单：喊一嗓子
  const rest = pool.filter(([k]) => k !== last && k !== 'shout');
  const [kind, need, life] = !last || easy || !rest.length ? pool[0] : rng.pick(rest);
  // 白升一级只给难做的那两种，别的单给钱、给卡、给一嗓子大的
  const hard = kind === 'gold' || kind === 'streak';
  const reward = rng.pick<RewardKind>(hard ? ['lift', 'lift', 'card'] : ['coins', 'voice', 'card', 'fever']);
  return { id, kind, need, have: 0, reward, t: life, life, coins: 25 + wave * 8, tier: wave >= 6 ? 3 : 2 };
}
