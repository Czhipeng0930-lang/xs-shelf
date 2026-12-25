import type { KindId } from '../game/kinds';

/**
 * 八种货架各自的颜色。旗舰、黄金的顶棚、灯箱、底座都从这里取：
 * 颜色认种类，材质和头顶认等级（旗舰细铜边，黄金整身粗金框加皇冠）。
 */
export interface Tone {
  /** 旗舰的大面：沉一点 */
  three: string;
  /** 黄金的大面：亮一点 */
  four: string;
  /** 底座、暗面 */
  dark: string;
  /** 仓储架是黄黑相间的警示条，别的都是整色 */
  stripe?: string;
}

export const TONES: Record<KindId, Tone> = {
  snack: { three: '#d95a14', four: '#f5711a', dark: '#7a2f0a' },
  drink: { three: '#1c67bd', four: '#1f7fe6', dark: '#0f3767' },
  promo: { three: '#c92c2a', four: '#e8352f', dark: '#6e1518' },
  chill: { three: '#1690a8', four: '#18a9c6', dark: '#0b4c5c' },
  bulk: { three: '#d99a1c', four: '#f0ac1a', dark: '#3d2d1f', stripe: '#3d2d1f' },
  daily: { three: '#7d49c4', four: '#9156e6', dark: '#43257a' },
  fresh: { three: '#368a2c', four: '#45a838', dark: '#1a4f18' },
  ice: { three: '#6d86e8', four: '#849cff', dark: '#33439c' },
};
