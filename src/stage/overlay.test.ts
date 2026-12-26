import { describe, expect, it } from 'vitest';
import { Caller } from './overlay';

const run = (c: Caller, seconds: number) => {
  const seen: string[] = [];
  for (let t = 0; t < seconds; t += 0.05) {
    c.update(0.05);
    const s = c.now?.line.text;
    if (s && seen.at(-1) !== s) seen.push(s);
  }
  return seen;
};

describe('大字一次只说一句', () => {
  it('一样要紧的排队，前一句够看清了才换', () => {
    const c = new Caller();
    c.say({ text: '甲' });
    c.say({ text: '乙' });
    expect(c.now!.line.text).toBe('甲');
    expect(run(c, 0.9)).toEqual(['甲']);
    expect(run(c, 4)).toEqual(['甲', '乙']);
    expect(c.now).toBeNull();
  });

  it('更要紧的顶掉正在说的，但也要先让人看上一眼', () => {
    const c = new Caller();
    c.say({ text: '清波', prio: 1, hold: 3 });
    c.say({ text: '老板来了', prio: 3 });
    expect(run(c, 0.6)).toEqual(['清波']);
    expect(run(c, 0.3)).toEqual(['清波', '老板来了']);
  });

  it('排得太长、等得太久的就不说了；可有可无的不排队', () => {
    const c = new Caller();
    c.say({ text: '一', prio: 3, hold: 3 });
    for (const text of ['二', '三', '四']) c.say({ text, prio: 1 });
    c.say({ text: '闲话', prio: 0 });
    expect(run(c, 8)).toEqual(['一', '二', '三']);
    c.say({ text: '一', prio: 3, hold: 9 });
    c.say({ text: '二', prio: 3 });
    c.clear();
    expect(run(c, 1)).toEqual([]);
  });
});
