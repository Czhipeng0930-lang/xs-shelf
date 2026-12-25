import type { Rng } from './rng';

/** 街坊小单：营业时一直挂着一张，做成了马上有好处，再换下一张 */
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

export const rewardText = (o: Order): string => ({ coins: `¥${o.coins}`, voice: '马上能吆喝', card: '来张精品卡', fever: '大促攒两成', lift: '一件货架升一级' })[o.reward];

/** 出单时店里的情形：第几波、这一波还剩几位、上一张是什么、合得成吗、合得出旗舰吗 */
export interface Scene {
  wave: number;
  crowd: number;
  last: OrderKind | null;
  merge: boolean;
  gold: boolean;
  /** 上一张过时了，这张要简单的 */
  easy: boolean;
  /** 第一关：还没教过吆喝，不出吆喝的单 */
  first?: boolean;
}

/** 都是十来秒的小活，只出眼下做得成的：人少就少要几位，手上没钱就不叫人合成 */
export function drawOrder(rng: Rng, id: number, { wave, crowd, last, merge, gold, easy, first }: Scene): Order {
  const part = (k: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(crowd * k)));
  const pool: [OrderKind, number, number][] = [first ? ['serve', 2, 14] : ['shout', 1, 14]];
  if (merge) pool.push(['merge', 1, 14]);
  if (crowd >= 3) pool.push(['serve', part(0.35, 2, 9), 14], ['tips', part(0.35, 2, 10), 14]);
  if (wave >= 2 && crowd >= 14) pool.push(['streak', part(0.25, 4, 8), 12]);
  if (gold) pool.push(['gold', 1, 18], ['gold', 1, 18]);
  // 头一张最简单：喊一嗓子；第一关是招呼两位
  const rest = pool.filter(([k]) => k !== last);
  const [kind, need, life] = (wave === 1 && !last) || easy || !rest.length ? pool[0] : rng.pick(rest);
  const reward = rng.pick<RewardKind>(['coins', 'lift', 'voice', 'card', 'fever', 'lift']);
  return { id, kind, need, have: 0, reward, t: life, life, coins: 8 + wave * 3 };
}
