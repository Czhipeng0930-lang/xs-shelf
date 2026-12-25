import { describe, expect, it } from 'vitest';
import { Governor, Stepper, Tempo } from './tempo';

describe('固定步长', () => {
  it('不管多少帧，一秒都走 60 步，两倍速 120 步', () => {
    for (const fps of [20, 30, 60, 90, 120]) for (const speed of [1, 2]) {
      const s = new Stepper();
      let n = 0;
      for (let i = 0; i < fps * 4; i++) n += s.take(1 / fps, speed);
      expect(Math.abs(n - 240 * speed)).toBeLessThanOrEqual(1);
    }
  });

  it('卡住很久不会一口气补回来', () => {
    expect(new Stepper().take(5)).toBeLessThanOrEqual(8);
  });
});

describe('时间快慢', () => {
  const run = (t: Tempo, seconds: number) => {
    let game = 0;
    for (let i = 0; i < Math.round(seconds * 60); i++) game += t.rate(1 / 60) / 60;
    return game;
  };

  it('顿一下、慢半拍，之后回到平常', () => {
    const t = new Tempo();
    t.hit(0.1);
    expect(run(t, 0.1)).toBeLessThan(0.02);
    expect(run(t, 0.5)).toBeGreaterThan(0.48);
    t.slow(0.5, 0.25);
    expect(run(t, 0.5)).toBeLessThan(0.3);
    expect(t.rate(1 / 60)).toBeCloseTo(1, 5);
  });

  it('同一时刻只放一个大场面，变身例外', () => {
    const t = new Tempo();
    expect(t.grab(1)).toBe(true);
    expect(t.grab(1)).toBe(false);
    expect(t.grab(1, true)).toBe(true);
    run(t, 1.1);
    expect(t.grab(1)).toBe(true);
  });

  it('减少动态效果时时间照常走', () => {
    const t = new Tempo();
    t.calm = true;
    t.hit(0.1);
    t.slow(0.5, 0.2);
    expect(t.rate(1 / 60)).toBe(1);
  });
});

describe('省画质', () => {
  it('锁 30 帧的手机：试一档没用就退回去，以后一直最高画质', () => {
    const g = new Governor(4);
    let top = 0;
    for (let i = 0; i < 60; i++) top = Math.max(top, g.feed(30));
    expect(top).toBe(1);
    expect(g.level).toBe(0);
    expect(g.locked).toBe(true);
  });

  it('真跑不动的：每降一档都有用，就一路降到流畅', () => {
    const g = new Governor(4);
    for (let i = 0; i < 60; i++) g.feed(24 * 1.3 ** g.level);
    expect(g.level).toBe(3);
    expect(g.locked).toBe(false);
  });
});
