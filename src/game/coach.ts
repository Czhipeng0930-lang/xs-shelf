import type { Battle, Offer } from './battle';
import { SIGS, type GuestKind } from './kinds';
import { getSave, patchSave } from './save';
import type { Mode } from './store';

/**
 * 边玩边教。屏幕上同一时刻只有一句话在教人，先后是：新顾客露脸 > 该做还没做的事 > 街坊小单。
 * 第 1 关只主动教进货、合成、开门；往后一局只添一样，自己已经会了的跳过：
 * 扫小费、吆喝（2 起）、大促（3 起）、提前叫（4 起）、大促留给老板（5）。
 * 都是等上三秒左右还没动手才开口，说一会儿就歇，从不停下营业。
 * 挑本事、冒险牌、厂家升级、变身、拆快递是碰上了才讲：头一回碰上时说一句，做过一次就不再说。
 */
export interface Coach {
  id: string;
  text: string;
  /** 指着哪儿：卡片 / 从货位拖到货位 / 开门按钮 / 大促 / 地上一处（格子坐标，bay 是离它最近的货位）/ 货架 */
  at: { card: number } | { drag: [number, number] } | { call: true } | { sale: true } | { floor: { x: number; y: number }; bay: number } | { bay: number } | null;
}

/** 地上的快递箱。规则方的 b.parcel 合进来以后，这个函数换成直接读 b.parcel */
export const parcelOf = (b: Battle): { x: number; y: number; t: number } | null => (b as { parcel?: { x: number; y: number; t: number } | null }).parcel ?? null;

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
  /** 第几关起、一局打了多少秒以后，提一句可以开两倍速 */
  fastLevel: 15,
  fastAfter: 240,
} as const;

/** 开张头几步：一直挂到做完为止 */
const BASIC = ['buy', 'buy2', 'merge', 'full', 'call'];
/** 等得短一点的：第一张卡片马上指；凑一对两秒，照着做八秒内合出头一件；先别放大促，晚了就没用；人多、有快递都是一会儿的事 */
const SOON: Record<string, number> = { buy: 0, buy2: 2, merge: 2, hold: 0, sale: 1, boss: 0.6, parcel: 0.4 };
/** 碰上了才讲的，不占“一局只教一样”的名额 */
const CHANCE = ['sig', 'parcel', 'fast'];

interface Memo {
  id: string;
  since: number;
  last: number;
  /** 这一局教的是哪一样 */
  taught: string;
  wave: number;
  face: GuestKind | null;
  /** 上回看的时候，地上的快递还能留几秒；0 是没有 */
  parcel: number;
}
const memos = new WeakMap<Battle, Memo>();
function memoOf(b: Battle): Memo {
  let m = memos.get(b);
  if (!m) memos.set(b, (m = { id: '', since: 0, last: -9, taught: '', wave: 0, face: null, parcel: 0 }));
  return m;
}

const learned = (id: string) => getSave().seen.includes(id);

export function markSeen(id: string) {
  if (!learned(id)) patchSave({ seen: [...getSave().seen, id] });
}

/** 第 1 关没有小单；往后只要规则发了单，就一定看得见，不能背着玩家给奖 */
export const orderOpen = (level: number, mode: Mode) => mode !== 'level' || level > 1;

/** 停下来等玩家拿主意的时候，头一回碰上要说的那一句 */
export interface Moment {
  id: 'perk' | 'risk' | 'gift';
  text: string;
}
/** 挑本事、冒险牌、厂家升级：头一回各说一句，一次只说一句。以前就过了第 2 关的，早都见过了 */
export function momentOf(b: Battle): Moment | null {
  const fresh = (id: string) => !learned(id) && !getSave().stars[2];
  if (b.phase === 'gift') return fresh('gift') ? { id: 'gift', text: '点一件货架，挑大的划算' } : null;
  if (b.phase !== 'perk') return null;
  if (fresh('perk')) return { id: 'perk', text: '三样挑一样，管一整局' };
  return b.risk && fresh('risk') ? { id: 'risk', text: '有得也有赔，不敢就挑上面的' } : null;
}

/** 这一波老板要来、还没进门：大促先攥在手里 */
export const bossSoon = (b: Battle) => b.phase === 'wave' && b.waveT < 14 && !b.guests.some((g) => g.kind === 'boss') && b.preview(b.wave).some((g) => g.kind === 'boss');

/** 快递是点开的还是等没了：还剩好一会儿就不见了，那就是点开了 */
export function watchParcel(b: Battle) {
  const m = memoOf(b);
  const now = parcelOf(b)?.t ?? 0;
  if (!now && m.parcel > 1.2 && b.phase === 'wave') markSeen('parcel');
  m.parcel = now;
}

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
  if (age % (COACH.show + COACH.rest) >= COACH.show) {
    // 两倍速只提一次，不爱用就算了
    if (c.id === 'fast') markSeen('fast');
    return null;
  }
  if (!CHANCE.includes(c.id)) m.taught = lesson(c.id);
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
  // 变身、快递哪一局都可能第一次碰到
  if (!learned('sig')) {
    const bay = b.bays.findIndex((_, i) => b.ripe(i));
    if (bay >= 0) return { id: 'sig', text: `点它，变身成${SIGS[b.bays[bay]!.kind].name}`, at: { bay } };
  }
  const nearest = (x: number, y: number) => {
    const far = (i: number) => Math.hypot(b.def.map.bays[i].x + 1 - x, b.def.map.bays[i].y + 0.5 - y);
    return b.bays.reduce((n, _, i) => (far(i) < far(n) ? i : n), 0);
  };
  const box = parcelOf(b);
  if (box && !learned('parcel')) return { id: 'parcel', text: '快递到了，点一下拆开', at: { floor: { x: box.x, y: box.y }, bay: nearest(box.x, box.y) } };
  const slow = (mode === 'level' && level >= COACH.fastLevel && b.wave >= 2) || b.t >= COACH.fastAfter;
  const fast: Coach | null = slow && b.phase === 'wave' && !learned('fast') ? { id: 'fast', text: '嫌慢？点右上角，快一倍', at: null } : null;
  if (mode !== 'level' || level > 6) return fast;
  const own = b.bays.flatMap((s, i) => (s ? [i] : []));
  if (level === 1 && !stars[1]) return basics(b, own);
  if (level === 1) return null;
  return lessonOf(b, level, own, fresh, nearest) ?? fast;
}

/** 第 2 到 6 关，一关添一样 */
function lessonOf(b: Battle, level: number, own: number[], fresh: (id: string) => boolean, nearest: (x: number, y: number) => number): Coach | null {
  const boss = b.guests.some((g) => g.kind === 'boss');
  if (b.fever >= b.feverNeed) {
    // 第 5 关：大促留给大老板
    if (level === 5 && fresh('boss')) {
      if (boss && b.saleNow) return { id: 'boss', text: '大老板进门了，放大促', at: { sale: true } };
      if (bossSoon(b)) return { id: 'hold', text: '大促先留着，等大老板', at: null };
    }
    // 按钮上写着“等人多了再放”的时候，这里不能催人放
    if (level >= 3 && b.saleNow && !bossSoon(b) && fresh('sale')) return { id: 'sale', text: '人正多，快放大促', at: { sale: true } };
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
    return { id: 'tips', text: '手指扫过小费，拿得更多', at: { floor: { x: tip.x, y: tip.y }, bay: nearest(tip.x, tip.y) } };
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
