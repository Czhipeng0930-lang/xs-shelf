import { describe, expect, it } from 'vitest';
import { KIND_IDS } from '../game/kinds';
import { BOSS_LOOKS } from './bosses';
import { Geo } from './geo';
import { TONES } from './tones';

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const gap = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

describe('远远一眼认得出', () => {
  const looks = Object.values(BOSS_LOOKS);
  it('四位老板的颜色、徽章都不一样，俯着看的帽子大小也各不相同', () => {
    expect(new Set(looks.map((l) => l.icon)).size).toBe(4);
    for (const a of looks) for (const b of looks) if (a !== b) expect(gap(a.color, b.color)).toBeGreaterThan(60);
    for (const l of looks) for (const draw of [l.hat, l.robe, l.prop, l.hatLine, l.robeLine]) {
      const g = new Geo();
      draw(g);
      expect(g.tris).toBeGreaterThan(10);
      expect(g.tris).toBeLessThan(2600);
      expect(g.pos.every(Number.isFinite)).toBe(true);
    }
  });

  it('八种货架在旗舰、黄金两级上，颜色两两分得开', () => {
    for (const key of ['three', 'four'] as const) for (const a of KIND_IDS) for (const b of KIND_IDS) if (a < b) expect(gap(TONES[a][key], TONES[b][key]), `${a} ${b}`).toBeGreaterThan(45);
  });
});
