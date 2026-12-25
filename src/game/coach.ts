import type { Battle, Offer } from './battle';
import { SIGS, type GuestKind } from './kinds';
import { getSave, patchSave } from './save';
import type { Mode } from './store';

/**
 * 边玩边教。屏幕上同一时刻只有一句话在教人，先后是：新顾客露脸 > 该做还没做的事 > 街坊小单。
 * 第 1 关只教进货、合成、开门；往后一局只添一样，自己已经会了的跳过：
 * 扫小费、吆喝（2 起）、大促（3 起）、提前叫（4 起）、大促留给老板（5）。
 * 都是等上三秒左右还没动手才开口，说一会儿就歇，从不停下营业。
 */
export interface Coach {
  id: string;
  text: string;
  /** 指着哪儿：卡片 / 从货位拖到货位 / 开门按钮 / 大促 / 地上一处（格子坐标，bay 是离它最近的货位）/ 货架 */
  at: { card: number } | { drag: [number, number] } | { call: true } | { sale: true } | { floor: { x: number; y: number }; bay: number } | { bay: number } | null;
}

export const COACH = {
  /** 该做的事摆在那儿多久没动手才提醒 */
  wait: 3,
  /** 一句话挂多久、歇多久再说一遍 */
  show: 7,
  rest: 10,
  /** 中间断开这么久以内，算同一件事 */
  gap: 1.5,
  /** 新顾客露脸几秒 */
  face: 3.4,
} as const;

/** 开张头几步：一直挂到做完为止 */
const BASIC = ['buy', 'buy2', 'merge', 'full', 'call'];
/** 等得短一点的：第一张卡片马上指；凑一对两秒，照着做八秒内合出头一件；先别放大促，晚了就没用 */
const SOON: Record<string, number> = { buy: 0, buy2: 2, merge: 2, hold: 0 };

interface Memo {
  id: string;
  since: number;
  last: number;
  /** 这一局教的是哪一样 */
  taught: string;
  wave: number;
  face: GuestKind | null;
}
const memos = new WeakMap<Battle, Memo>();
function memoOf(b: Battle): Memo {
  let m = memos.get(b);
  if (!m) memos.set(b, (m = { id: '', since: 0, last: -9, taught: '', wave: 0, face: null }));
  return m;
}

const learned = (id: string) => getSave().seen.includes(id);

export function markSeen(id: string) {
  if (!learned(id)) patchSave({ seen: [...getSave().seen, id] });
}

/** 吆喝教过了，小单才露面：头一张小单常常就是“吆喝 1 次” */
export const orderOpen = (level: number, mode: Mode) => mode !== 'level' || level > 6 || (level > 1 && learned('shout'));

/** 这一波开门时该介绍谁：没打过照面的，或者大老板。第 1 关不介绍，先把合成学会 */
export function newcomerOf(b: Battle, level: number, mode: Mode): GuestKind | null {
  if (b.phase !== 'wave' || (mode === 'level' && level === 1)) return null;
  const m = memoOf(b);
  if (m.wave !== b.wave) {
    // 上一波介绍过的，撑过来了才算认识；倒在那一波，下回再介绍一次
    if (m.face) markSeen(`met-${m.face}`);
    m.wave = b.wave;
    const now = b.preview(b.wave).map((g) => g.kind);
    m.face = now.includes('boss') ? 'boss' : now.find((k) => k !== 'normal' && !learned(`met-${k}`)) ?? null;
  }
  return b.waveT <= COACH.face ? m.face : null;
}

/** 现在该对玩家说哪句；没话说就是 null */
export function coachOf(b: Battle, level: number, mode: Mode): Coach | null {
  if (b.over || b.halted || newcomerOf(b, level, mode)) return null;
  const c = wantOf(b, level, mode);
  if (!c) return null;
  const m = memoOf(b);
  if (c.id !== m.id || b.t - m.last > COACH.gap) {
    m.id = c.id;
    m.since = b.t;
  }
  m.last = b.t;
  const age = b.t - m.since - (SOON[c.id] ?? COACH.wait);
  if (age < 0) return null;
  if (BASIC.includes(c.id)) return c;
  // 说一会儿、歇一会儿，不一直占着地方
  if (age % (COACH.show + COACH.rest) >= COACH.show) return null;
  if (c.id !== 'sig') m.taught = lesson(c.id);
  return c;
}

/** “先留着”和“放大促”是同一课 */
const lesson = (id: string) => (id === 'hold' ? 'boss' : id);

/** 眼下最该做、又还没做过的那件事 */
function wantOf(b: Battle, level: number, mode: Mode): Coach | null {
  const { stars } = getSave();
  const { taught } = memoOf(b);
  // 一局只教一样；第 5 关留给大老板
  const fresh = (id: string) => !learned(id) && (!taught || taught === id) && (id === 'boss' || level !== 5 || learned('boss'));
  // 变身哪一局都可能第一次碰到
  if (!(mode === 'level' && level === 1) && !learned('sig')) {
    const bay = b.bays.findIndex((_, i) => b.ripe(i));
    if (bay >= 0) return { id: 'sig', text: `点它，变身成${SIGS[b.bays[bay]!.kind].name}`, at: { bay } };
  }
  if (mode !== 'level' || level > 6) return null;
  const own = b.bays.flatMap((s, i) => (s ? [i] : []));
  if (level === 1 && !stars[1]) return basics(b, own);
  if (level === 1) return null;

  const boss = b.guests.some((g) => g.kind === 'boss');
  if (b.fever >= b.feverNeed) {
    // 第 5 关：大促留给大老板
    if (level === 5 && fresh('boss')) {
      if (boss) return { id: 'boss', text: '大老板进门了，放大促', at: { sale: true } };
      if (b.phase === 'wave' && b.waveT < 14 && b.preview(b.wave).some((g) => g.kind === 'boss')) return { id: 'hold', text: '大促先留着，等大老板', at: null };
    }
    if (level >= 3 && fresh('sale')) return { id: 'sale', text: '大促攒满了，点它', at: { sale: true } };
  }
  // 第 2 关先教小费，已经会扫了就教吆喝；第 3 关先等大促学会
  if ((level === 2 ? learned('tips') : level > 3 || learned('sale')) && b.wave >= 1 && b.shoutT <= 0 && fresh('shout')) {
    const { bays } = b.def.map;
    const near = own.find((i) => b.guests.some((g) => Math.hypot(g.x - bays[i].x - 1, g.y - bays[i].y - 0.5) < 2.4));
    if (near !== undefined) return { id: 'shout', text: '点货架吆喝，猛出一阵货', at: { bay: near } };
  }
  // 指一份还能躺一会儿的，手伸过去来得及
  const tip = level < 4 && fresh('tips') ? b.tips.find((p) => p.t < 2.8) : undefined;
  if (tip) {
    const far = (i: number) => Math.hypot(b.def.map.bays[i].x + 1 - tip.x, b.def.map.bays[i].y + 0.5 - tip.y);
    const bay = b.bays.reduce((n, _, i) => (far(i) < far(n) ? i : n), 0);
    return { id: 'tips', text: '手指扫过小费，拿得更多', at: { floor: { x: tip.x, y: tip.y }, bay } };
  }
  // 第 4 关：提前叫下一波。招呼得过来才劝
  if (level >= 4 && b.phase === 'wave' && b.canCall && b.hearts === b.heartsMax && b.guests.length <= 4 && fresh('early')) return { id: 'early', text: '忙得过来？提前叫有钱拿', at: { call: true } };
  return null;
}

/** 第 1 关：进货、合成、开门 */
function basics(b: Battle, own: number[]): Coach | null {
  const twin = own.find((i) => b.twins(i).length);
  if (b.merges === 0 && !learned('merge')) {
    if (twin !== undefined) return { id: 'merge', text: '把两件一样的拖到一起', at: { drag: [twin, b.twins(twin)[0]] } };
    const afford = (o: Offer) => b.priceOf(o) <= b.coins;
    const same = b.offers.findIndex((o) => afford(o) && own.some((i) => b.bays[i]!.kind === o.kind));
    const pair = b.offers.findIndex((o, i) => afford(o) && b.offers.some((q, j) => j !== i && q.kind === o.kind));
    const i = same >= 0 ? same : own.length ? b.offers.findIndex(afford) : pair;
    if (i >= 0) return { id: own.length ? 'buy2' : 'buy', text: same >= 0 ? '再进一件一样的' : own.length ? '再进一件，凑成一对' : '点卡片，进一件货架', at: { card: i } };
  }
  if (b.wave === 0) return own.length && !learned('call') ? { id: 'call', text: '货架摆好了，开门迎客', at: { call: true } } : null;
  if (twin !== undefined && !b.free().length && b.merges < 3) return { id: 'full', text: '货位满了，一样的拖一起', at: { drag: [twin, b.twins(twin)[0]] } };
  return null;
}
