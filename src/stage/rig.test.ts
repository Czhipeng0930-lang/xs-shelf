import { describe, expect, it } from 'vitest';
import { aimAt, damp, MANUAL_REST, Rig, TAP_REST, ZOOM_MAX, ZOOM_MIN } from './rig';

const half = { x: 3.5, z: 4.5 };
const run = (r: Rig, t: number, want: Parameters<Rig['update']>[1]) => {
  let moved = 0;
  for (let i = 0; i < t * 60; i++) if (r.update(1 / 60, want)) moved++;
  return moved;
};

describe('自动镜头', () => {
  it('只有一件缺货时推近，散得很开时拉远', () => {
    expect(aimAt([{ x: 2, z: 1, weight: 3 }], half)).toEqual({ x: 2, z: 1, zoom: ZOOM_MAX });
    const wide = aimAt([{ x: -3, z: -4, weight: 3 }, { x: 3, z: 4, weight: 3 }], half);
    expect(wide.zoom).toBeLessThan(1.25);
    expect(Math.abs(wide.x)).toBeLessThan(0.01);
    expect(aimAt([], half).zoom).toBe(ZOOM_MIN);
  });

  it('慢慢靠近目标，不冲过头，速度有上限', () => {
    const r = new Rig();
    let last = 0;
    let fastest = 0;
    for (let i = 0; i < 600; i++) {
      r.update(1 / 60, { x: 3, z: 0, zoom: 1.4 });
      expect(r.cur.x).toBeGreaterThanOrEqual(last - 1e-9);
      expect(r.cur.x).toBeLessThanOrEqual(3 + 1e-9);
      fastest = Math.max(fastest, (r.cur.x - last) * 60);
      last = r.cur.x;
    }
    expect(r.cur.x).toBeCloseTo(3, 1);
    expect(fastest).toBeLessThan(2);
  });

  it('手指拖动以后歇几秒再接手，点货架只稳住一小会儿', () => {
    const r = new Rig();
    r.manual();
    expect(run(r, MANUAL_REST - 0.1, { x: 1, z: 1, zoom: 1.2 })).toBe(0);
    expect(run(r, 0.5, { x: 1, z: 1, zoom: 1.2 })).toBeGreaterThan(0);
    r.tap();
    expect(run(r, TAP_REST - 0.05, { x: 1, z: 1, zoom: 1.2 })).toBe(0);
  });

  it('关掉以后完全不动，也不会有特写', () => {
    const r = new Rig();
    r.on = false;
    r.focus({ x: 1, z: 1, zoom: 2 }, 1);
    expect(r.busy).toBe(false);
    expect(run(r, 1, { x: 1, z: 1, zoom: 1.2 })).toBe(0);
  });

  it('特写到时间就回去，手指一碰立刻打断', () => {
    const r = new Rig();
    r.focus({ x: 2, z: 2, zoom: 1.8 }, 1);
    run(r, 0.9, null);
    expect(r.cur.zoom).toBeGreaterThan(1.5);
    r.manual();
    expect(r.busy).toBe(false);
    // 手刚离开的几秒里，新的特写也不抢画面；歇够了才行
    r.focus({ x: 0, z: 0, zoom: 2 }, 1);
    expect(r.busy).toBe(false);
    run(r, MANUAL_REST + 0.1, null);
    r.focus({ x: 0, z: 0, zoom: 2 }, 1);
    expect(r.busy).toBe(true);
  });

  it('帧率忽高忽低也不发散', () => {
    let x = 0;
    let v = 0;
    for (const dt of [0.05, 0.001, 0.05, 0.05, 0.016, 0.05, 0.05, 0.05]) [x, v] = damp(x, 10, v, 0.3, 50, dt);
    expect(x).toBeGreaterThan(0);
    expect(x).toBeLessThanOrEqual(10);
  });
});
