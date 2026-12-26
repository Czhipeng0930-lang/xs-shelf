import { KIND_IDS, KINDS, type KindId } from './kinds';
import { LEVELS } from './levels';
import { PERKS, RISKS, type PerkId, type RiskId } from './perks';
import type { Quest, StatId } from './quests';

const STAT_IDS: StatId[] = ['served', 'merges', 'tips', 'golds', 'sigs', 'bosses', 'orders', 'waves'];

const KEY = 'xs-shelf-merge-v1';
/** 打到一半的那一局单独存，坏了也不连累主存档 */
const RUN_KEY = 'xs-shelf-run-v1';

export interface SaveData {
  v: 1;
  music: boolean;
  /** 哪些小提示看过了 */
  seen: string[];
  /** 每一关拿过几颗星 */
  stars: Record<number, number>;
  tickets: number;
  ranks: Partial<Record<KindId, number>>;
  deck: KindId[];
  endless: number;
  /** streak 连着几天打过每日挑战；断一天只退一步，不清零 */
  daily: { seed: number; wave: number; streak: number };
  /** 历来攒下的数：招呼了几位、合成几次…… */
  counts: Partial<Record<StatId, number>>;
  /** 首页挂着的三个目标 */
  quests: Quest[];
  /** 图鉴：每种货架最高到过几级、有没有变过身 */
  dex: Partial<Record<KindId, { tier: number; sig: boolean }>>;
  runs: number;
  /** 这一关连着输了几次，过了就清掉；输得多，街坊开局多帮衬点钱 */
  fails: Record<number, number>;
  /** 过了难一档的关，一关一顶皇冠 */
  crowns: Record<number, true>;
  /** 第 7 版第四轮以前就打过第 10 关的老玩家：后来才上锁的本事、冒险牌全开着，不从他手里拿走 */
  veteran: boolean;
}

export const DECK_SIZE = 4;
export const RANK_MAX = 10;

const empty = (): SaveData => ({ v: 1, music: true, seen: [], stars: {}, tickets: 0, ranks: {}, deck: ['snack', 'drink', 'promo'], endless: 0, daily: { seed: 0, wave: 0, streak: 0 }, counts: {}, quests: [], dex: {}, runs: 0, fails: {}, crowns: {}, veteran: false });
const num = (x: unknown, max = 1e9) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(max, Math.floor(x))) : 0);

function read(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (d.v !== 1) return empty();
    const out = empty();
    out.music = d.music !== false;
    out.seen = Array.isArray(d.seen) ? d.seen.filter((x) => typeof x === 'string') : [];
    for (const l of LEVELS) if (d.stars?.[l.id]) out.stars[l.id] = num(d.stars[l.id], 3);
    out.tickets = num(d.tickets);
    for (const k of KIND_IDS) if (d.ranks?.[k]) out.ranks[k] = num(d.ranks[k], RANK_MAX);
    const deck = Array.isArray(d.deck) ? [...new Set(d.deck)].filter((k): k is KindId => k in KINDS) : [];
    if (deck.length >= 3) out.deck = deck.slice(0, DECK_SIZE);
    out.endless = num(d.endless);
    out.daily = { seed: num(d.daily?.seed), wave: num(d.daily?.wave), streak: num(d.daily?.streak, 9999) };
    for (const k of STAT_IDS) if (d.counts?.[k]) out.counts[k] = num(d.counts[k]);
    if (Array.isArray(d.quests)) out.quests = d.quests.filter((q) => STAT_IDS.includes(q?.stat) && num(q.need) > 0).map((q) => ({ stat: q.stat, need: num(q.need) }));
    for (const k of KIND_IDS) if (d.dex?.[k]) out.dex[k] = { tier: num(d.dex[k]!.tier, 5), sig: d.dex[k]!.sig === true };
    out.runs = num(d.runs);
    for (const l of LEVELS) if (d.fails?.[l.id]) out.fails[l.id] = num(d.fails[l.id], 99);
    for (const l of LEVELS) if (d.crowns?.[l.id] === true && out.stars[l.id]) out.crowns[l.id] = true;
    // 老存档里没有皇冠这一项
    out.veteran = d.crowns === undefined ? far(out.stars) > 10 : d.veteran === true;
    return out;
  } catch {
    return empty();
  }
}

let cache: SaveData | null = null;
/** cache 是照哪一段文字读出来的：别的标签页改过存档，这里就对不上，要重新读 */
let from: string | null = null;

function rawSave(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return from;
  }
}

export function getSave(): SaveData {
  const raw = rawSave();
  if (!cache || raw !== from) {
    cache = read();
    from = raw;
  }
  return cache;
}

export function patchSave(p: Partial<SaveData>) {
  cache = { ...getSave(), ...p };
  try {
    const raw = JSON.stringify(cache);
    localStorage.setItem(KEY, raw);
    from = raw;
  } catch {
    // 无痕模式写不进去时，本次打开期间仍然有效
  }
}

/** 打到一半的那一局，原样是一段文字；没有就是 null */
export function readRun(): string | null {
  try {
    return localStorage.getItem(RUN_KEY);
  } catch {
    return null;
  }
}
export function writeRun(raw: string | null) {
  try {
    if (raw === null) localStorage.removeItem(RUN_KEY);
    else localStorage.setItem(RUN_KEY, raw);
  } catch {
    // 写不进去就只是接不上，不影响眼前这一局
  }
}

/** 别的标签页动了存档（主存档或半局）就叫一声，好让界面重画 */
export function onOtherTab(f: () => void) {
  if (typeof window !== 'undefined') window.addEventListener('storage', (e) => (e.key === null || e.key === KEY || e.key === RUN_KEY) && f());
}

/** 测试用：重新从本地存储读 */
export function reloadSave() {
  cache = null;
}

export const totalStars = () => Object.values(getSave().stars).reduce((a, b) => a + b, 0);

/** 试玩页会先设 __openAll，所有关卡和货架直接能用；正式网站不设 */
const openAll = () => '__openAll' in globalThis;

/** 照这些星星，打到第几关了 */
function far(stars: Record<number, number>): number {
  let n = 1;
  while (n < LEVELS.length && stars[n]) n++;
  return n;
}
/** 打到第几关了 */
export const reached = (): number => far(getSave().stars);

/** 这一关能不能打难一档：先过了普通的 */
export const canHard = (level: number): boolean => openAll() || (getSave().stars[level] ?? 0) > 0;
export const totalCrowns = (): number => Object.keys(getSave().crowns).length;

/** 管本事、冒险牌开没开的那个“打到第几关”。试玩页跳到哪一关就按那一关算 */
export const reachOf = (level = 0): number => (getSave().veteran ? LEVELS.length : Math.max(reached(), openAll() ? level : 0));
/** 这项本事、这张冒险牌进池子了没有 */
export const perkOpen = (p: PerkId, level = 0): boolean => (PERKS[p].from ?? 0) <= reachOf(level);
export const riskOpen = (r: RiskId, level = 0): boolean => RISKS[r].from <= reachOf(level);

export const canEnter = (level: number) => openAll() || level <= reached();
/** 某种货架能不能用：按打到的关数解锁。试玩页可以跳关，跳到哪一关就按那一关算 */
export const canUse = (k: KindId, level = 0) => KINDS[k].from <= Math.max(reached(), openAll() ? level : 0);
export const endlessOpen = () => openAll() || reached() > 5;

/** 同一关连输几次，帮忙一次比一次多：头一次给钱，第二次再借一件旗舰，第三次起送一件能变身的黄金 */
const HELP = [0, 60, 90, 120];
export const helpFor = (level: number) => HELP[Math.min(HELP.length - 1, getSave().fails[level] ?? 0)];
/** 新货架不从零练起：一解锁就有带着的那几种的平均等级，换上它不吃亏 */
export const starterRank = (deck: KindId[]) => Math.floor(deck.reduce((n, k) => n + (getSave().ranks[k] ?? 0), 0) / Math.max(1, deck.length));
/** 连输这么多次，换一种帮法：开局送一件点一下就能变身的黄金货架 */
export const RESCUE_AT = 3;
/** 送哪种：带着的里头最扛得住的。没到那一步是 null */
export function rescueFor(level: number, deck: KindId[]): KindId | null {
  return (getSave().fails[level] ?? 0) < RESCUE_AT ? null : sturdy(deck);
}
/** 连输两次：开局借一件旗舰，也是最扛得住的那种。没到、或者已经送黄金了是 null */
export function lendFor(level: number, deck: KindId[]): KindId | null {
  return (getSave().fails[level] ?? 0) === RESCUE_AT - 1 ? sturdy(deck) : null;
}
function sturdy(deck: KindId[]): KindId | null {
  const order: KindId[] = ['bulk', 'fresh', 'snack', 'ice', 'promo', 'drink', 'chill', 'daily'];
  return order.find((k) => deck.includes(k)) ?? null;
}

export const rankPrice = (rank: number) => 20 + rank * 15;

/** 集星换店面装饰 */
export const DECOR = [
  { need: 6, name: '店里挂彩旗' },
  { need: 15, name: '门口绑气球' },
  { need: 30, name: '门口请来招财猫' },
  { need: 50, name: '门口铺红毯' },
] as const;
export const decorNow = () => DECOR.filter((d) => totalStars() >= d.need).length;
