import { Battle, RULES } from '../game/battle';
import { GUESTS, KINDS, SIGS, TIER_NAME, type GuestKind, type KindId } from '../game/kinds';
import { levelDef, LEVELS, SHOP_NAME, type Theme } from '../game/levels';
import { PERKS, type BoonId, type PerkId, type RiskId } from '../game/perks';
import { coverage } from '../game/maps';
import { canUse } from '../game/save';
import { useStore } from '../game/store';
import { bossOf } from './coming';
import type { IconId, Tone } from './icons';

type Face = [IconId, Tone];

/** 每项本事一个图标一种颜色：黄的管钱，橙的管卖得快，绿的管货架，蓝的管顾客，红的管口碑 */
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

/** 挑了以后店里变成什么样：抄一份店，让规则真挑一次，再去读数。同一刻只算一次 */
const peeks = new WeakMap<Battle, { key: string; got: Map<PerkId | '', Battle | null> }>();
function peek(b: Battle, p: PerkId | ''): Battle | null {
  const key = `${b.wave}/${b.perks.length}/${b.coins}/${b.hearts}`;
  let seen = peeks.get(b);
  if (seen?.key !== key) peeks.set(b, (seen = { key, got: new Map() }));
  let c = seen.got.get(p);
  if (c === undefined) {
    c = Battle.load(b.def, b.save());
    if (c && p) {
      c.phase = 'perk';
      c.choice = [p];
      c.risk = null;
      c.pick(0);
    }
    seen.got.set(p, c);
  }
  return c;
}
/** 清一波、提前叫能拿多少 */
const clearPay = (b: Battle | null) => {
  if (!b) return 0;
  b.phase = 'wave';
  return b.callBonus;
};

/** 这项本事和眼下的店有什么关系，一眼看懂 */
export function hintOf(b: Battle, p: PerkId): Hint | null {
  const { kind } = PERKS[p];
  if (kind) {
    const note = b.noteOf(p);
    if (note === 'now') return { tone: 'sig', text: `挑了马上能变身：${SIGS[kind].name}` };
    if (note === 'soon') return { tone: 'sig', text: `合到旗舰就能变身：${SIGS[kind].name}` };
    const own = b.bays.filter((s) => s?.kind === kind).length;
    return own ? { tone: 'good', text: `店里有 ${own} 件用得上` } : { tone: 'dim', text: `店里眼下没有${KINDS[kind].name}` };
  }
  const fits = (n: number, no: string): Hint => (n > 0 ? { tone: 'good', text: `店里有 ${n} 件用得上` } : { tone: 'dim', text: no });
  switch (p) {
    case 'single': return fits(helped(b, p), '眼下每种都不止一件');
    case 'set': return b.bays.some((s) => s && b.bays.filter((q) => q?.kind === s.kind).length === 2) && !helped(b, p) ? { tone: 'good', text: '再摆一件就成排' } : fits(helped(b, p), '得先摆三件同一种的');
    case 'small': return fits(b.smallCount, '店里都是黄金以上了');
    case 'shine': return fits(helped(b, p), '得先合出一件黄金');
    case 'cash': {
      const now = Math.round(b.cashBonus * 100);
      return { tone: now > 0 ? 'good' : 'dim', text: `手上 ¥${b.coins}，现在加 ${now}%` };
    }
    case 'heart': {
      const c = peek(b, p);
      if (!c) return null;
      return { tone: 'good', text: b.hearts < b.heartsMax ? `口碑从 ${b.hearts} 点回到 ${c.hearts} 点` : `口碑上限从 ${b.heartsMax} 点变 ${c.heartsMax} 点` };
    }
    case 'interest': {
      const n = clearPay(peek(b, p)) - clearPay(peek(b, ''));
      return n > 0 ? { tone: 'good', text: `照手上的钱，清一波多 ¥${n}` } : null;
    }
    case 'charge': {
      const c = peek(b, p);
      return c && { tone: 'good', text: `招呼 ${Math.ceil(c.feverNeed)} 位左右就能放一场` };
    }
    case 'fever': {
      const c = peek(b, p);
      return c && { tone: 'good', text: `一场从 ${b.feverLong} 秒变 ${c.feverLong} 秒` };
    }
    case 'bigfish': return b.def.cast.includes('cart') || b.def.cast.includes('boss') ? { tone: 'good', text: '这一关真有大客户来' } : { tone: 'dim', text: '这一关不来大客户' };
    default: return b.has(p) > 0 ? { tone: 'good', text: '已经有一层，还能再叠' } : null;
  }
}

/** 每种顾客漏掉时怎么补救：不管带的是什么货架都做得到 */
const CURE: Record<GuestKind, string> = {
  normal: '一样的尽快合成，别攒着',
  fast: '他走得快，在拐角多摆几件',
  kid: '孩子一来一群，先多铺几件再合',
  cart: '他要得多，快合出旗舰',
  picky: '他嫌小件，快合出旗舰',
  naughty: '货架乱了，吆喝一声就理好',
  star: '主播走近时，吆喝他身边的货架',
  boss: '大促留到大老板进门再放',
};

/** 哪种货架治哪种顾客，该怎么用；排在前面的更对路 */
const MATCH: Record<GuestKind, [KindId, string][]> = {
  normal: [],
  fast: [['drink', '多摆饮料架，他跑多快都跟得上'], ['chill', '他路过的地方摆件冷柜，走不快']],
  kid: [['promo', '摆件促销堆头，一扔一大片'], ['ice', '摆件冰柜，一根冰棍传着吃']],
  cart: [['bulk', '摆件仓储架，专挑大单送'], ['fresh', '摆件生鲜台，越试吃越想买']],
  picky: [['bulk', '摆件仓储架，大箱子他不挑']],
  naughty: [],
  star: [['chill', '摆件冷柜，主播身边的人也走不快']],
  boss: [['fresh', '生鲜台摆在他路过的地方，大促也留着'], ['bulk', '仓储架专挑老板送，大促也留着']],
};

/**
 * 漏了这种人该怎么办：照输的那一刻店里的样子说一句，只说真缺的、真闲着的。
 * 先说点一下就有用的（变身、大促、快递），再说缺哪种货架，再说钱和嗓子闲着，最后才说等级和位置。
 * 不给 b 就读刚打完的那一局；没有局面时只能照带的货架说个大概。
 */
export function cureOf(guest: GuestKind, deck: KindId[], b: Battle | null = useStore.getState().battle): string {
  const plan = guest === 'boss' ? undefined : MATCH[guest].find(([k]) => deck.includes(k))?.[1];
  return b && b.bays.some(Boolean) ? missOf(b, guest, deck) : plan || CURE[guest];
}

/** 输的那一刻最该改的一件事 */
function missOf(b: Battle, guest: GuestKind, deck: KindId[]): string {
  const { bays } = b;
  const name = (i: number) => KINDS[bays[i]!.kind].name;
  const full = (i: number) => TIER_NAME[bays[i]!.tier - 1] + name(i);
  const own = bays.flatMap((s, i) => (s ? [i] : []));
  const top = (list: number[]) => list.reduce((x, y) => (bays[y]!.tier > bays[x]!.tier ? y : x));
  const ripe = own.find((i) => b.ripe(i));
  if (ripe !== undefined) return `${name(ripe)}能变身了，还没点它`;
  if (b.fever >= b.feverNeed && b.saleIdle >= 4) return `大促攒满 ${Math.floor(b.saleIdle)} 秒没放，别攥着`;
  if (b.parcel) return '地上的快递还没拆，白放着';
  // 治得住他的货架：没摆、太小，都比别的要紧
  const cures = MATCH[guest].map(([k]) => k).filter((k) => deck.includes(k));
  const placed = own.filter((i) => cures.includes(bays[i]!.kind));
  if (cures.length && !placed.length) return `${GUESTS[guest].name}要靠${KINDS[cures[0]].name}，这局没摆`;
  const pairs = own.filter((i) => b.twins(i).length > 0);
  if (pairs.length) return `两件${full(top(pairs))}还没合到一起`;
  if (guest === 'boss' && b.lastLeak?.bored) return `他吃腻了${KINDS[b.lastLeak.bored].name}，换一种对他吆喝`;
  if (placed.length && bays[top(placed)]!.tier < 3) return `${name(top(placed))}才${TIER_NAME[bays[top(placed)]!.tier - 1]}，先合到旗舰`;
  const cards = b.offers.filter((o) => b.priceOf(o) <= b.coins);
  const room = b.free().length > 0;
  if (cards.some((o) => room || own.some((i) => bays[i]!.kind === o.kind && bays[i]!.tier === o.tier && o.tier < b.maxTier))) return `手上还有 ¥${b.coins} 没花，够再进货`;
  if (b.shoutT <= 0 && b.shoutIdle >= 8) return `嗓子闲了 ${Math.floor(b.shoutIdle)} 秒，记得多吆喝`;
  if (cards.some((o) => b.stockSpot(o.kind) >= 0)) return `还有 ¥${b.coins}，到顶的货架能补货猛卖`;
  const lock = b.rented.findIndex((x, i) => !x && b.def.map.bays[i].rent <= b.coins);
  if (lock >= 0) return `旺铺还空着，¥${b.def.map.bays[lock].rent} 就能租`;
  // 对路的货架够大了，却摆在够不着几步路的角落
  if (placed.length && b.twist?.id !== 'stay') {
    const reach = (i: number) => coverage(b.def.map, i, 2.4) * (b.prime(i) ? RULES.prime : 1);
    const at = top(placed);
    // 好位子早被一样大的占着，换了也白换：只看空着的、或者摆着小件的
    if (reach(at) < 0.7 * Math.max(0, ...bays.map((s, i) => (b.rented[i] && (!s || s.tier < bays[at]!.tier) ? reach(i) : 0)))) return `${name(at)}摆偏了，挪到更好的货位`;
  }
  const messy = own.find((i) => bays[i]!.stun > 0);
  if (messy !== undefined) return `${name(messy)}停着没理，吆喝它就好`;
  const low = own.reduce((x, y) => (bays[y]!.tier < bays[x]!.tier ? y : x));
  if (bays[low]!.tier < 3) return `${name(low)}还只是${TIER_NAME[bays[low]!.tier - 1]}，先把它升上去`;
  if (bays[top(own)]!.tier < 4) return '还没有一件黄金，先合出来';
  if (!own.some((i) => bays[i]!.sig)) return '一件都没变身，专属本事早点挑';
  return b.phase === 'won' ? '货架够好了，吆喝和大促再赶早一点' : b.endless ? `撑到第 ${b.wave} 波，货架已经够好了` : `倒在第 ${b.wave} 波，挑个帮手再来`;
}

export interface Fit {
  bring: KindId;
  guest: GuestKind;
  theme: Theme;
}
/** 这一关来的人里，手上这四种最治不住谁、该换上哪种；漏得多的先看。only 是只看真漏过的 */
export function fitOf(b: Battle, level: number, deck = b.deck, only = false): Fit | null {
  const lost = (g: GuestKind) => (b.leaks[g] ?? 0) * GUESTS[g].hearts;
  for (const guest of [...b.def.cast].sort((x, y) => lost(y) - lost(x))) {
    if ((only && !lost(guest)) || !MATCH[guest].length || MATCH[guest].some(([k]) => deck.includes(k))) continue;
    const bring = MATCH[guest].find(([k]) => canUse(k, level))?.[0];
    if (bring) return { bring, guest, theme: b.def.theme };
  }
  return null;
}

/** 换上 bring，该换下谁：先留住下一局唯一治得住某种顾客的，剩下的里头挑这一局卖得最少的 */
export function dropFor(b: Battle, level: number, bring: KindId, deck: KindId[]): KindId {
  const { cast } = levelDef(level);
  const needed = (k: KindId) => cast.some((g) => {
    const good = MATCH[g].map(([x]) => x);
    return good.includes(k) && !good.includes(bring) && !good.some((x) => x !== k && deck.includes(x));
  });
  const list = deck.filter((k) => k !== bring);
  const free = list.filter((k) => !needed(k));
  return [...(free.length ? free : list)].sort((x, y) => (b.sold[x] ?? 0) - (b.sold[y] ?? 0))[0];
}

/** 新货架到手，一句话说它治谁 */
export const BEATS: Record<KindId, string> = {
  snack: '什么人都招呼得来',
  drink: '专治跑得快的',
  promo: '专治扎堆来的',
  chill: '让人走慢，谁都跑不掉',
  bulk: '专治推车客，一箱管饱',
  daily: '边卖边多赚钱，四周也卖得快',
  fresh: '专治推车客和大老板',
  ice: '人一扎堆，冰棍传着卖',
};

/** 下一关有什么新鲜的：头一回来的人 > 换了新店 > 老板又来了 > 那一关的名字 */
export function aheadOf(level: number): { guest: GuestKind | null; who?: Theme; text: string } | null {
  if (level >= LEVELS.length) return null;
  const next = levelDef(level + 1);
  const met = new Set(LEVELS.slice(0, level).flatMap((l) => l.cast));
  const face = next.cast.find((k) => !met.has(k) && k !== 'boss');
  const who = face && GUESTS[face].name;
  if (face && who) return { guest: face, text: next.name.includes(who) ? `下一关：${next.name}` : `下一关「${next.name}」：${who}来了` };
  if (next.theme !== levelDef(level).theme) return { guest: null, text: `下一关换新店：${SHOP_NAME[next.theme]}` };
  if (next.cast.includes('boss')) return { guest: 'boss', who: next.theme, text: `下一关「${next.name}」：${bossOf(next.theme)?.name ?? '大老板'}上门` };
  return { guest: next.cast.at(-1)!, text: `下一关：${next.name}` };
}

/** 连眼前这一波在内还差几波。求情页和结算页数法一样 */
export const wavesLeft = (wave: number, waves: number) => Math.max(1, waves - wave + 1);
