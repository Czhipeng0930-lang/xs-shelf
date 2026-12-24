import { describe, expect, it } from 'vitest';
import { lean, Rig } from './rig';

describe('自动镜头', () => {
  it('平时稳稳看全店，走到门口的人会把镜头轻轻带过去', () => {
    const far = lean([{ x: 3, z: 3, k: 0.95 }]);
    const near = lean([{ x: 3, z: 3, k: 0.05 }]);
    expect(far.x).toBeGreaterThan(near.x);
    expect(far.x).toBeLessThan(1.4);
    expect(far.zoom).toBeLessThan(1.1);
  });

  it('凑近看一眼就自己退回来', () => {
    const r = new Rig();
    r.focus({ x: 2, z: 1, zoom: 1.7 }, 0.9);
    let top = 1;
    for (let i = 0; i < 200; i++) top = Math.max(top, r.update(1 / 60, { x: 0, z: 0, zoom: 1 }).zoom);
    expect(top).toBeGreaterThan(1.5);
    expect(r.cur.zoom).toBeLessThan(1.05);
    expect(r.busy).toBe(false);
  });

  it('手指按着的时候画面一动不动', () => {
    const r = new Rig();
    r.still = true;
    r.focus({ x: 2, z: 1, zoom: 1.7 }, 1);
    for (let i = 0; i < 60; i++) r.update(1 / 60, { x: 3, z: 3, zoom: 1.2 });
    expect(r.cur).toEqual({ x: 0, z: 0, zoom: 1 });
  });
});
