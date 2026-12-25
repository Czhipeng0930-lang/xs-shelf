import { describe, expect, it } from 'vitest';
import { between, GIFT_GUARD, grabOf, isTap, overOf, parcelHit, stale } from './gesture';

describe('点、拖、扫分得清', () => {
  it('手抖不算拖：没挪出 24 像素，或者很快的一下，都是点', () => {
    for (let a = 0; a < 16; a++) {
      const far = Math.hypot(Math.cos(a) * 11, Math.sin(a) * 11);
      expect(isTap(120, far)).toBe(true);
      expect(isTap(900, far)).toBe(true);
      // 画面上也一直算在原来那格
      expect(overOf(far, 5, 2)).toBe(5);
    }
    expect(isTap(180, 40)).toBe(true);
  });

  it('真的拖出去才换位，快快一划也行', () => {
    expect(isTap(600, 30)).toBe(false);
    expect(isTap(160, 90)).toBe(false);
    expect(overOf(60, 5, 2)).toBe(2);
    expect(overOf(60, 5, null)).toBe(null);
  });

  it('按在地上是扫，按在货架上是拿；硬币贴着手指时先捡硬币', () => {
    const p = { shelf: false, locked: false, coin: Infinity, gift: false };
    expect(grabOf(p)).toBe('sweep');
    expect(grabOf({ ...p, shelf: true })).toBe('shelf');
    expect(grabOf({ ...p, shelf: true, coin: 30 })).toBe('shelf');
    expect(grabOf({ ...p, shelf: true, coin: 12 })).toBe('sweep');
    expect(grabOf({ ...p, locked: true })).toBe('pad');
    expect(grabOf({ ...p, shelf: true, coin: 12, gift: true })).toBe('shelf');
  });

  it('快递箱：够得着的一圈不小于 48 像素；真点在货架上的，除非正点着箱子，都还给货架', () => {
    expect(parcelHit(24, false)).toBe(true);
    expect(parcelHit(24, true)).toBe(false);
    expect(parcelHit(10, true)).toBe(true);
    expect(parcelHit(40, false)).toBe(false);
    expect(parcelHit(Infinity, false)).toBe(false);
  });

  it('按着的时候换了阶段，松手不作数；摆货变营业不影响', () => {
    expect(stale('wave', 'gift', 5000)).toBe(true);
    expect(stale('gift', 'gift', GIFT_GUARD - 1)).toBe(true);
    expect(stale('gift', 'gift', GIFT_GUARD + 1)).toBe(false);
    expect(stale('ready', 'wave', 0)).toBe(false);
    expect(stale('wave', 'down', 0)).toBe(true);
  });

  it('划得再快，中间的点也补得上', () => {
    const p = between({ x: 0, y: 0 }, { x: 5, y: 0 }, 0.4);
    expect(p.at(-1)).toEqual({ x: 5, y: 0 });
    let last = 0;
    for (const q of p) {
      expect(q.x - last).toBeLessThanOrEqual(0.4 + 1e-9);
      last = q.x;
    }
    expect(between({ x: 1, y: 1 }, { x: 1, y: 1 }, 0.4)).toEqual([{ x: 1, y: 1 }]);
  });
});
