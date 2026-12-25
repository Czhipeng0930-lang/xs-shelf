import type { Battle } from '../game/battle';
import { GUESTS, KINDS, SIGS, type GuestKind, type KindId } from '../game/kinds';
import { PERKS, type BoonId, type PerkId, type RiskId } from '../game/perks';
import { canUse } from '../game/save';
import { cashBonus, smallCount } from './contract';
import type { IconId, Tone } from './icons';

type Face = [IconId, Tone];

/** 每项本事一个图标一种颜色：黄的管钱，橙的管出货，绿的管货架，蓝的管顾客，红的管口碑 */
export const PERK_FACE: Partial<Record<PerkId, Face>> = {
  lucky: ['box', 'coin'], jump: ['up', 'shop'], interest: ['ticket', 'coin'], thrift: ['tag', 'coin'], refund: ['back', 'coin'], cash: ['ticket', 'coin'],
  heart: ['heart', 'love'],
  fever: ['bolt', 'hot'], charge: ['bolt', 'hot'], echo: ['loop', 'hot'], opening: ['clock', 'hot'], crit: ['flame', 'hot'], burst: ['merge', 'hot'], rush: ['fast', 'hot'], relay: ['horn', 'hot'], sweep: ['swipe', 'hot'],
  single: ['one', 'shop'], set: ['shelf', 'shop'], shine: ['crown', 'shop'], small: ['shelf', 'shop'],
  word: ['chat', 'guest'], last: ['door', 'guest'], bigfish: ['cart', 'guest'],
};
export const BOON_FACE: Record<BoonId, Face> = {
  cash: ['ticket', 'coin'], shelf: ['shelf', 'shop'], perk: ['spark', 'shop'], voice: ['horn', 'hot'], heart: ['heart', 'love'], price: ['tag', 'coin'],
};
export const RISK_FACE: Record<RiskId, IconId> = { dare: 'flame', stake: 'up', boast: 'horn', loan: 'ticket' };

export interface Hint {
  /** sig 离变身不远；good 现在就用得上；dim 眼下用不上 */
  tone: 'sig' | 'good' | 'dim';
  text: string;
}

/** 拿了这项，有几件货架立刻变强：让规则自己算一遍，不在这里抄公式 */
function helped(b: Battle, p: PerkId): number {
  const all = () => b.bays.map((s, i) => (s ? b.powerOf(i) / b.paceOf(i) : 0));
  const before = all();
  b.perks.push(p);
  const after = all();
  b.perks.pop();
  return after.filter((v, i) => v > before[i] * 1.001).length;
}

/** 这项本事和眼下的店有什么关系，一眼看懂 */
export function hintOf(b: Battle, p: PerkId): Hint | null {
  const { kind } = PERKS[p];
  if (kind) {
    const note = b.noteOf(p);
    if (note === 'now') return { tone: 'sig', text: `挑了马上能变身：${SIGS[kind].name}` };
    if (note === 'soon') return { tone: 'sig', text: `合到旗舰就能变身：${SIGS[kind].name}` };
    const own = b.bays.filter((s) => s?.kind === kind).length;
    return own ? { tone: 'good', text: `店里有 ${own} 件用得上` } : { tone: 'dim', text: `店里还没有${KINDS[kind].name}` };
  }
  const fits = (n: number, no: string): Hint => (n > 0 ? { tone: 'good', text: `店里有 ${n} 件用得上` } : { tone: 'dim', text: no });
  switch (p) {
    case 'single': return fits(helped(b, p), '眼下没有独一件的');
    case 'set': return b.bays.some((s) => s && b.bays.filter((q) => q?.kind === s.kind).length === 2) && !helped(b, p) ? { tone: 'good', text: '再摆一件就成排' } : fits(helped(b, p), '要先摆三件同一种的');
    case 'small': return fits(smallCount(b), '店里没有旗舰以下的');
    case 'shine': return fits(helped(b, p), '先合出一件黄金');
    case 'cash': {
      const now = Math.round(cashBonus(b) * 100);
      return { tone: now > 0 ? 'good' : 'dim', text: `手上 ¥${b.coins}，现在加 ${now}%` };
    }
    case 'heart': return b.hearts < b.heartsMax ? { tone: 'good', text: `口碑现在 ${b.hearts}/${b.heartsMax}，马上回满` } : { tone: 'good', text: '口碑是满的，上限再高两格' };
    case 'bigfish': return b.def.cast.includes('cart') || b.def.cast.includes('boss') ? { tone: 'good', text: '这一局会来大客户' } : { tone: 'dim', text: '这一关不来大客户' };
    default: return b.has(p) > 0 ? { tone: 'good', text: '已有一层，再叠上去' } : null;
  }
}

/** 每种顾客漏掉时怎么补救 */
export const CURE: Record<GuestKind, string> = {
  normal: '一样的尽快合成，别攒着',
  fast: '多摆饮料架，冷柜能让人走慢',
  kid: '摆件促销堆头，一扔一大片',
  cart: '摆件仓储架，专挑大单送',
  picky: '小件只收一点，快合出旗舰',
  naughty: '货架乱了，吆喝一声就理好',
  star: '先招呼主播，人一走大家就慢了',
  boss: '大促留到大老板进门再放',
};

/** 哪种货架治哪种顾客 */
const MATCH: Record<GuestKind, KindId[]> = {
  normal: [], fast: ['drink', 'chill'], kid: ['promo', 'ice'], cart: ['bulk', 'fresh'], picky: ['bulk'], naughty: [], star: ['chill'], boss: ['fresh', 'bulk'],
};

/** 这一关来的人里，手上这四种最治不住谁、该换上哪种；漏得多的先看 */
export function fitOf(b: Battle, level: number): { bring: KindId; guest: GuestKind } | null {
  const lost = (g: GuestKind) => (b.leaks[g] ?? 0) * GUESTS[g].hearts;
  for (const guest of [...b.def.cast].sort((x, y) => lost(y) - lost(x))) {
    if (!MATCH[guest].length || MATCH[guest].some((k) => b.deck.includes(k))) continue;
    const bring = MATCH[guest].find((k) => canUse(k, level));
    if (bring) return { bring, guest };
  }
  return null;
}

/** 连眼前这一波在内还差几波。求情页和结算页数法一样 */
export const wavesLeft = (wave: number, waves: number) => Math.max(1, waves - wave + 1);
