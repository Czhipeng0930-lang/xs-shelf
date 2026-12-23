import { FIXTURE_IDS, LEVELS } from './catalog';
import { GIFT_ID } from './engine';
import { getSave, saveAlbum } from './persistence';
import type { FixtureTypeId, Level, Placement } from './types';

/** 图鉴：八种货架，每种四级，共 32 张。只换装饰，不影响赚钱，分享出去的店照样能重放 */
export const ALBUM_TYPES = FIXTURE_IDS.filter((t) => t !== 'checkout');
export const ALBUM_SIZE = ALBUM_TYPES.length * LEVELS.length;

export const DECOR = [
  { need: 6, name: '店里挂彩旗' },
  { need: 12, name: '门口绑气球' },
  { need: 20, name: '门口请来招财猫' },
  { need: 32, name: '门口铺红毯' },
] as const;

export const albumKey = (typeId: FixtureTypeId, level: Level) => `${typeId}:${level}`;

const ALL = new Set(ALBUM_TYPES.flatMap((t) => LEVELS.map((l) => albumKey(t, l))));

export function albumSet(): Set<string> {
  return new Set(getSave().album.filter((k) => ALL.has(k)));
}

/** 集到几张，店面该有几样装饰 */
export function decorOf(count: number): number {
  return DECOR.filter((d) => count >= d.need).length;
}

export function decorNow(): number {
  return decorOf(albumSet().size);
}

/** 店里现在有的都记进图鉴；刚好够到下一档装饰时返回那一档的名字 */
export function collect(placements: Placement[]): string | null {
  const before = decorNow();
  // 升到第几级，前面几级也都见过了；开局送的那件只算它自己
  const keys = placements.flatMap((p) => LEVELS.filter((l) => l === p.level || (l < p.level && p.id !== GIFT_ID)).map((l) => albumKey(p.typeId, l))).filter((k) => ALL.has(k));
  if (saveAlbum(keys) === 0) return null;
  const after = decorNow();
  return after > before ? DECOR[after - 1].name : null;
}
