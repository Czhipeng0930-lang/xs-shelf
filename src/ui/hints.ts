import type { Battle } from '../game/battle';
import { KINDS, SIGS } from '../game/kinds';
import { PERKS, type BoonId, type PerkId, type RiskId } from '../game/perks';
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
  const own = b.bays.flatMap((s) => (s ? [s] : []));
  const same = (n: number) => own.filter((s) => own.filter((q) => q.kind === s.kind).length >= n).length;
  const fits = (n: number, no: string): Hint => (n > 0 ? { tone: 'good', text: `店里有 ${n} 件用得上` } : { tone: 'dim', text: no });
  switch (p) {
    case 'single': return fits(own.length - same(2), '眼下没有独一件的');
    case 'set': return same(3) ? fits(same(3), '') : same(2) ? { tone: 'good', text: '再摆一件就成排' } : { tone: 'dim', text: '要先凑三件一样的' };
    case 'small': return fits(own.filter((s) => s.tier <= 2).length, '店里没有小件了');
    case 'shine': return fits(own.filter((s) => s.tier >= 4).length, '先合出一件黄金');
    case 'cash': return { tone: b.coins >= 40 ? 'good' : 'dim', text: `手上 ¥${b.coins}，现在加 ${Math.min(5, Math.floor(b.coins / 40)) * 8}%` };
    case 'heart': return { tone: 'good', text: `口碑 ${b.hearts} 回到 ${Math.min(b.heartsMax, b.hearts + 2)}` };
    case 'bigfish': return b.def.cast.includes('cart') || b.def.cast.includes('boss') ? { tone: 'good', text: '这一局会来大客户' } : { tone: 'dim', text: '这一关没有大客户' };
    default: return b.has(p) > 0 ? { tone: 'good', text: '已有一层，再叠上去' } : null;
  }
}
