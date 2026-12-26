import { describe, expect, it } from 'vitest';
import { Battle } from '../game/battle';
import { playBot } from '../game/bots';
import { playHuman } from '../game/human';
import { GUESTS, KIND_IDS, KINDS, TIER_NAME, type GuestKind, type KindId } from '../game/kinds';
import { levelDef } from '../game/levels';
import { cureOf } from './hints';

const kindIn = (text: string): KindId | undefined => KIND_IDS.find((k) => text.includes(KINDS[k].name));

/** 这句话说的那件事，照输的那一刻看是不是真的。认不出来的句子返回 null */
function real(b: Battle, text: string): boolean | null {
  const own = b.bays.filter((s) => s !== null);
  const kind = kindIn(text);
  const mine = own.filter((s) => s.kind === kind);
  if (text.includes('这局没摆')) return !!kind && b.deck.includes(kind) && mine.length === 0;
  if (text.includes('还没点它')) return b.bays.some((s, i) => s?.kind === kind && b.ripe(i));
  if (text.includes('大促攒满')) return b.fever >= b.feverNeed;
  if (text.includes('快递')) return b.parcel !== null;
  if (text.includes('还没合到一起')) return TIER_NAME.some((n, t) => text.includes(n) && t + 1 < b.maxTier && mine.filter((s) => s.tier === t + 1).length >= 2);
  if (text.includes('吃腻了')) return b.def.theme === 'fresh' && own.some((s) => s.kind !== kind);
  if (text.includes('先合到旗舰')) return mine.length > 0 && Math.max(...mine.map((s) => s.tier)) < 3;
  if (text.includes('没花')) return b.offers.some((o) => b.priceOf(o) <= b.coins && (b.free().length > 0 || own.some((s) => s.kind === o.kind && s.tier === o.tier && s.tier < b.maxTier)));
  if (text.includes('嗓子')) return b.shoutT <= 0;
  if (text.includes('旺铺')) return b.rented.some((x, i) => !x && b.def.map.bays[i].rent <= b.coins);
  if (text.includes('摆偏')) return mine.length > 0;
  if (text.includes('停着没理')) return mine.some((s) => s.stun > 0);
  if (text.includes('把它升上去')) return mine.some((s) => s.tier < 3);
  if (text.includes('一件黄金')) return !own.some((s) => s.tier >= 4);
  if (text.includes('没变身')) return !own.some((s) => s.sig);
  if (text.includes('补货')) return own.some((s) => s.tier >= b.maxTier) && b.offers.some((o) => b.priceOf(o) <= b.coins);
  if (text.includes('挑个帮手')) return own.some((s) => s.sig) && own.every((s) => s.tier >= 3);
  return null;
}

describe('输了的那句建议', () => {
  it('照输的那一刻说，不劝人去做已经做了的事', () => {
    let lost = 0;
    let bad = 0;
    const said = new Map<string, number>();
    for (const level of [2, 4, 5, 7, 9, 10, 13, 15, 18, 20]) for (let seed = 1; seed <= 24; seed++) {
      const own = KIND_IDS.filter((k) => KINDS[k].from <= level);
      const deck = [...new Set([0, 3, 6, 1, 4, 7, 2, 5].map((i) => own[(i + seed) % own.length]))].slice(0, 4);
      const base = levelDef(level);
      const set = { def: { ...base, hard: base.hard * 1.25 }, seed: level * 1000, deck };
      const b = seed % 3 ? playHuman(set, seed) : playBot(set, 'casual', seed);
      if (b.phase !== 'lost') continue;
      lost++;
      const worst = (Object.keys(b.leaks) as GuestKind[]).sort((x, y) => b.leaks[y]! * GUESTS[y].hearts - b.leaks[x]! * GUESTS[x].hearts)[0];
      const text = cureOf(worst, deck, b);
      expect(text.length, text).toBeLessThanOrEqual(22);
      const ok = real(b, text);
      expect(ok, `认不出：${text}`).not.toBeNull();
      if (!ok) bad++;
      const key = text.replace(/\d+/g, 'N').replace(new RegExp(KIND_IDS.map((k) => KINDS[k].name).join('|'), 'g'), 'X').replace(new RegExp(TIER_NAME.join('|'), 'g'), 'T');
      said.set(key, (said.get(key) ?? 0) + 1);
    }
    expect(lost).toBeGreaterThan(100);
    expect(bad / lost).toBeLessThan(0.05);
    // 不能翻来覆去一句话
    expect(said.size).toBeGreaterThanOrEqual(5);
    expect(Math.max(...said.values()) / lost).toBeLessThan(0.6);
  }, 60_000);

  it('没有局面时照带的货架说个大概', () => {
    expect(cureOf('cart', ['bulk', 'snack', 'drink'], null)).toContain('仓储架');
    expect(cureOf('boss', ['bulk', 'fresh', 'drink'], null)).not.toMatch(/仓储架|生鲜台/);
  });
});
