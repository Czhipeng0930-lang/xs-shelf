import type { Battle } from '../game/battle';
import { GUESTS, KIND_IDS, KINDS, SIGS, TIER_NAME, type GuestKind, type KindId, type Tier } from '../game/kinds';
import { LEVELS, levelDef, SHOP_NAME, type Theme } from '../game/levels';
import { PERK_IDS, PERKS, RISK_IDS, RISKS, type PerkId, type RiskId } from '../game/perks';
import { getSave, reached } from '../game/save';
import type { Twist } from '../game/levels';
import { bossOf, canHard, GEM_FROM, hasCrown, perkFrom, perkOpen, riskFrom, riskOpen, twistOf } from './coming';
import { PERK_FACE, RISK_FACE } from './hints';
import type { IconId } from './icons';

/** 图鉴和“下一样新东西”：什么时候开、见过没有、怎么应付 */

export interface Unlock {
  /** 打到第几关才有 */
  from: number;
  name: string;
  icon: IconId;
}
/** 往后还没开的，近的在前；同一关开好几样，挑最值得说的那样 */
export function unlocks(): Unlock[] {
  const list: Unlock[] = KIND_IDS.map((k) => ({ from: KINDS[k].from, name: KINDS[k].name, icon: 'shelf' }));
  list.push({ from: GEM_FROM, name: '合出璀璨', icon: 'spark' });
  // 老玩家的本事一直开着，不拿“再过几关”去说他已经有的
  list.push(...PERK_IDS.filter((p) => !PERKS[p].kind && !perkOpen(p)).map((p): Unlock => ({ from: perkFrom(p), name: PERKS[p].name, icon: PERK_FACE[p]?.[0] ?? 'one' })));
  list.push(...RISK_IDS.filter((r) => !riskOpen(r)).map((r): Unlock => ({ from: riskFrom(r), name: RISKS[r].name, icon: RISK_FACE[r] })));
  list.push({ from: 6, name: '无尽营业', icon: 'loop' });
  for (const l of [6, 11, 16]) list.push({ from: l, name: SHOP_NAME[levelDef(l).theme], icon: 'door' });
  const now = reached();
  return list.filter((u) => u.from > now).sort((x, y) => x.from - y.from);
}
/** “再过 2 关：生鲜台”。全开了就是 null */
export function nextUnlock(): (Unlock & { text: string }) | null {
  const u = unlocks()[0];
  return u ? { ...u, text: `再过 ${u.from - reached()} 关：${u.name}` } : null;
}

// ---------- 见过没有 ----------
const has = (id: string) => getSave().seen.includes(id);
/** 本事、冒险牌摆到眼前过就算见过；记在存档的 seen 里 */
export const perkKey = (p: PerkId | RiskId) => `p-${p}`;
export const perkSeen = (p: PerkId | RiskId) => has(perkKey(p));
/** 过了有他的那一关，也算见过：老存档没记过谁和谁 */
export const guestSeen = (k: GuestKind) => k === 'normal' || has(`met-${k}`) || LEVELS.some((l) => getSave().stars[l.id] && l.cast.includes(k));
export const bossSeen = (t: Theme) => has(`met-boss-${t}`) || LEVELS.some((l) => l.theme === t && getSave().stars[l.id] && l.cast.includes('boss'));

/** 碰上了怎么应付：带什么货架都做得到的 */
export const ANSWER: Record<GuestKind, string> = {
  normal: '一样的尽快合，腾出货位接着铺',
  fast: '拐角他路过两回，在那儿多摆几件',
  kid: '先多铺几件，别急着全合掉',
  cart: '要大件：早点合出旗舰',
  picky: '早点合出旗舰，仓储架也行',
  naughty: '别押宝一件，弄乱了吆喝一声',
  star: '他走近时，吆喝他身边的货架',
  boss: '大促留着，等他进门再放',
};

export const THEMES: Theme[] = ['corner', 'fresh', 'bulk', 'flagship'];
export interface BossCard {
  theme: Theme;
  name: string;
  text: string;
  answer: string;
}
const chinese = (s: string) => /[一-鿿]/.test(s);
/** 这家店的老板：是谁、什么脾气、怎么应付。规则里没有四位老板，就还是那一位大老板 */
export function bossCard(theme: Theme): BossCard {
  const b = bossOf(theme);
  if (!b) return { theme, name: GUESTS.boss.name, text: GUESTS.boss.tip, answer: ANSWER.boss };
  return { theme, name: b.name, text: b.desc, answer: chinese(b.trick) ? b.trick : ANSWER.boss };
}

/** 顾客怎么称呼：老板按店叫，别的照旧 */
export const nameOf = (k: GuestKind, theme: Theme) => (k === 'boss' ? bossCard(theme).name : GUESTS[k].name);

export interface TwistCard extends Twist {
  levels: number[];
  /** 有哪一关能打了，就看得见写的是什么 */
  open: boolean;
  crowns: number;
}
/** 二十关的附加规矩，一样的归到一起 */
export function twists(): TwistCard[] {
  const out = new Map<string, TwistCard>();
  for (const { id } of LEVELS) {
    const t = twistOf(id);
    if (!t) continue;
    const c = out.get(t.id) ?? { ...t, levels: [], open: false, crowns: 0 };
    c.levels.push(id);
    c.open ||= canHard(id);
    if (hasCrown(id)) c.crowns++;
    out.set(t.id, c);
  }
  return [...out.values()];
}

// ---------- 每日成绩单 ----------
export interface Hero {
  kind: KindId;
  tier: Tier;
  sig: boolean;
}
/** 收摊时店里最拿得出手的三件：变过身的 > 等级高的 > 卖得多的。第一件站中间 */
export function heroes(b: Battle): Hero[] {
  return b.bays
    .flatMap((s) => (s ? [s] : []))
    .sort((x, y) => Number(y.sig) - Number(x.sig) || y.tier - x.tier || y.sold - x.sold)
    .slice(0, 3)
    .map(({ kind, tier, sig }) => ({ kind, tier, sig }));
}
/** 成绩单上那句话：靠什么撑的、倒在谁手里。全是这一局真发生的 */
export function dailyLine(b: Battle): string {
  const top = heroes(b)[0];
  const by = top && (top.sig ? SIGS[top.kind].name : top.tier >= 3 ? `${TIER_NAME[top.tier - 1]}${KINDS[top.kind].name}` : '');
  const end = b.lastLeak ? nameOf(b.lastLeak.kind, b.def.theme) : '';
  if (by && end) return `全靠${by}撑场，最后没留住${end}`;
  if (by) return `全靠${by}撑场`;
  if (!end) return '今天先练到这儿';
  return b.wave <= 3 ? `摊子还没支开，就放跑了${end}` : `一路硬撑，最后没留住${end}`;
}
