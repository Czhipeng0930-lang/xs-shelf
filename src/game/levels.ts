import { GUESTS, MAX_TIER, type GuestKind, type Tier } from './kinds';
import { snake, type ShopMap } from './maps';
import { createRng } from './rng';
import type { Theme } from './types';

export type { Theme };

/** 这一批来谁、来几位、隔多久一位 */
export interface Group {
  kind: GuestKind;
  n: number;
  gap: number;
  /** 上一批最后一位之后隔多久 */
  wait: number;
}
export type Wave = Group[];

export interface LevelDef {
  id: number;
  name: string;
  theme: Theme;
  map: ShopMap;
  waves: number;
  /** 顾客要得有多多（整关的倍率） */
  hard: number;
  /** 每过一波涨多少 */
  grow: number;
  /** 会来哪些人，越往后越杂 */
  cast: GuestKind[];
  coins: number;
  hearts: number;
  /** 大老板要得有多多（倍率）；头一回见的老板好说话 */
  boss: number;
  /** 中场大考那一波（老板关是头一位老板那一波）比平常多要几成；厂家来之前都要过这一关 */
  test: number;
  /** 压轴那一波每位要平常的几成；不给就是 CURVE.last。半路太陡的关，把难处挪到压轴 */
  last?: number;
  /** 打法提示，开门前和输了以后都给看 */
  hint: string;
  /** 货架最高合到几级：头五关到黄金，第 6 关起能合璀璨 */
  maxTier: Tier;
  /** 顾客付钱的倍率。头几关最高只到黄金，钱太多就早早满店黄金、没事可做 */
  pay?: number;
  /** 难一档的附加规矩；普通局没有 */
  twist?: TwistId;
}

/** 难一档：每关一条附加规矩，逼人换打法，不只是要得更多 */
export type TwistId = 'crowd' | 'whale' | 'stay' | 'hasty' | 'norent' | 'twin' | 'slowsale' | 'picky' | 'mess' | 'mute' | 'broke' | 'hearts' | 'tests';
export interface Twist {
  id: TwistId;
  name: string;
  /** 十六个字以内 */
  desc: string;
}
export const TWISTS: Record<TwistId, Twist> = {
  crowd: { id: 'crowd', name: '人山人海', desc: '人多一半，挤成一团' },
  whale: { id: 'whale', name: '大单专场', desc: '人少一半，每位都是大单' },
  stay: { id: 'stay', name: '落地生根', desc: '摆下就不能挪，只能合' },
  hasty: { id: 'hasty', name: '全是急性子', desc: '人人走得快两成半' },
  norent: { id: 'norent', name: '旺铺停租', desc: '旺铺租不到，货位更紧' },
  twin: { id: 'twin', name: '老板成双', desc: '压轴多来一位老板' },
  slowsale: { id: 'slowsale', name: '人气难攒', desc: '大促攒得慢一倍' },
  picky: { id: 'picky', name: '人人挑剔', desc: '人人看不上小件，快合大件' },
  mess: { id: 'mess', name: '捣蛋鬼串门', desc: '每一波都混进两个捣蛋鬼' },
  mute: { id: 'mute', name: '嗓子哑了', desc: '吆喝要歇两倍久' },
  broke: { id: 'broke', name: '清波没赏钱', desc: '清波不给钱，提前叫给双份' },
  hearts: { id: 'hearts', name: '漏不起', desc: '口碑只有 2 点' },
  tests: { id: 'tests', name: '大考两回', desc: '中场大考要来两回' },
};
/** 哪一关用哪一条、要得有平常几倍多：有的规矩本身就够狠，反而少要一点。没有求情，熟练的过五六成，普通的两三成 */
export const HARD: [TwistId, number][] = [
  ['crowd', 3.5], ['stay', 1.02], ['hasty', 1], ['norent', 0.88], ['twin', 0.92],
  ['slowsale', 1.2], ['picky', 0.79], ['whale', 0.95], ['mess', 1.4], ['mute', 1],
  ['broke', 1.2], ['crowd', 2], ['norent', 0.84], ['stay', 1.15], ['slowsale', 0.85],
  ['hearts', 1], ['tests', 1.18], ['whale', 0.92], ['hasty', 1.2], ['twin', 1],
];
export const twistOf = (level: number): Twist => TWISTS[HARD[Math.max(1, Math.min(HARD.length, level)) - 1][0]];

const A = snake(2, 2, false);
const B = snake(2, 3, true);
const C = snake(3, 2, false);
const D = snake(2, 4, false, [[0, 60], [7, 60]]);
const D2 = snake(2, 4, true, [[0, 60]]);
const E = snake(3, 3, false, [[2, 45], [3, 45]]);
const F = snake(3, 3, true, [[0, 50], [4, 60]]);
const F2 = snake(3, 3, true, [[0, 50], [4, 60], [8, 60]]);
const G = snake(2, 5, true, [[1, 60], [3, 70]]);
const G2 = snake(2, 5, false, [[0, 60], [4, 80], [9, 60]]);
const H = snake(3, 4, false, [[0, 80], [11, 80]]);

type Row = [name: string, map: ShopMap, waves: number, hard: number, grow: number, cast: GuestKind[], hint: string];

const ROWS: [Theme, Row[]][] = [
  ['corner', [
    ['开张第一天', A, 5, 55, 1.42, ['normal', 'kid'], '两件一样的货架拖到一起，就能合成更高级的'],
    ['放学时间', B, 6, 135, 1.42, ['normal', 'kid', 'fast'], '孩子扎堆来，堆头一扔一大片'],
    ['下班高峰', C, 7, 121, 1.32, ['normal', 'kid', 'fast'], '跑得快的靠饮料架，冷柜能让人走慢'],
    ['第一辆推车', D2, 8, 39.5, 1.55, ['normal', 'fast', 'cart'], '推车客要得多，仓储架专挑大单送'],
    ['大老板来了', E, 8, 57.5, 1.52, ['normal', 'kid', 'fast', 'cart', 'boss'], '大促留到大老板进门再放'],
  ]],
  ['fresh', [
    ['社区早市', D, 9, 84.5, 1.45, ['normal', 'kid', 'fast', 'cart'], '货位不够就租，旺铺留给最能卖的'],
    ['挑剔的主顾', E, 9, 48.5, 1.48, ['normal', 'fast', 'picky'], '挑剔客看不上小件，要大件或高级货架'],
    ['周末大采购', F, 9, 51.5, 1.41, ['normal', 'picky', 'kid', 'cart'], '刚到的生鲜台专治推车客，越吃越想买'],
    ['捣蛋鬼出没', D, 9, 41.2, 1.41, ['normal', 'fast', 'naughty', 'cart'], '别把宝全押在一件货架上，它会被弄乱'],
    ['双份老板', E, 9, 68.5, 1.41, ['normal', 'cart', 'kid', 'naughty', 'boss'], '生鲜台专治大老板，越吃越想买'],
  ]],
  ['bulk', [
    ['仓库开放日', G, 9, 59.1, 1.40, ['normal', 'kid', 'cart', 'picky'], '通道很长，让人走慢的冷柜更值钱'],
    ['直播带货', F2, 9, 101, 1.40, ['normal', 'fast', 'star', 'kid'], '主播走到哪儿，就吆喝哪儿的货架'],
    ['整车整车买', H, 9, 66.1, 1.40, ['normal', 'cart', 'picky', 'star', 'kid'], '地方大，前后两头都要摆上货架'],
    ['一团乱', G, 10, 31.1, 1.47, ['fast', 'naughty', 'kid', 'star'], '卖得快的多摆几件，乱了一件还有别的'],
    ['大老板团建', F, 9, 87.2, 1.40, ['normal', 'cart', 'kid', 'naughty', 'boss'], '三位老板，大促要省着用'],
  ]],
  ['flagship', [
    ['旗舰店试业', F, 9, 78.5, 1.39, ['normal', 'fast', 'cart', 'picky', 'star'], '碰上“钱生钱”早点挑，越早越赚'],
    ['黄金时段', H, 10, 49.4, 1.39, ['kid', 'fast', 'star', 'naughty'], '冰棍一支招呼三位，人越多越好用'],
    ['贵客云集', G2, 9, 70, 1.39, ['cart', 'picky', 'star', 'normal'], '先攒一件黄金货架，再铺开'],
    ['全城疯抢', G, 10, 39.9, 1.39, ['kid', 'fast', 'cart', 'naughty', 'star'], '提前叫下一波有钱拿，但别贪'],
    ['最后的考验', H, 10, 41, 1.39, ['normal', 'fast', 'cart', 'picky', 'naughty', 'star', 'boss'], '大促留给大老板，黄金货架摆旺铺'],
  ]],
];

export const SHOP_NAME: Record<Theme, string> = { corner: '街角便利店', fresh: '社区生鲜店', bulk: '仓储大卖场', flagship: '黄金旗舰店' };

const BOSS: Record<number, number> = { 5: 0.15, 10: 1.5, 15: 3.6, 20: 1.7 };

/** 中场大考有多紧：来的人好招呼的关给多点，难缠的给少点。目标是普通玩家四成上下会在这儿丢口碑 */
const TEST: Record<number, number> = { 1: 1, 2: 1, 3: 1.7, 4: 1.9, 5: 1.35, 7: 1.8, 8: 2, 9: 1.7, 10: 0.6, 11: 1.25, 12: 1.38, 13: 1.4, 15: 0.5, 16: 2, 18: 1.6, 19: 1.8, 20: 1 };

const LAST: Record<number, number> = { 8: 0.85, 9: 1.1, 11: 0.85, 13: 0.9, 16: 0.95, 18: 1 };
const PAY: Record<number, number> = { 2: 0.95, 3: 0.85, 4: 0.95, 5: 1.05 };

export const LEVELS: LevelDef[] = ROWS.flatMap(([theme, rows], t) =>
  rows.map(([name, map, waves, hard, grow, cast, hint], i) => ({
    id: t * 5 + i + 1, name, theme, map, waves, hard, grow, cast, hint, boss: BOSS[t * 5 + i + 1] ?? 1, test: TEST[t * 5 + i + 1] ?? 1.5, pay: PAY[t * 5 + i + 1] ?? 1, last: LAST[t * 5 + i + 1],
    coins: ([0, 140, 120][t * 5 + i] || 90) + t * 15, hearts: 5, maxTier: (t ? MAX_TIER : 4) as Tier,
  })),
);

/** 难一档的关：同一间店、同一批人，加一条规矩，要得也多一点 */
export function harder(def: LevelDef, id: TwistId, more: number): LevelDef {
  const map = id === 'norent' ? bare(def.map) : def.map;
  return { ...def, map, twist: id, hard: def.hard * more, hearts: id === 'hearts' ? 2 : def.hearts };
}
/** 同一间店，租位都不在了 */
const bares = new Map<ShopMap, ShopMap>();
function bare(map: ShopMap): ShopMap {
  let out = bares.get(map);
  if (!out) bares.set(map, (out = { ...map, bays: map.bays.filter((b) => b.rent === 0) }));
  return out;
}
const hards = new Map<number, LevelDef>();

export function levelDef(id: number, hard = false): LevelDef {
  const n = Math.max(1, Math.min(LEVELS.length, id));
  if (!hard) return LEVELS[n - 1];
  let out = hards.get(n);
  if (!out) hards.set(n, (out = harder(LEVELS[n - 1], ...HARD[n - 1])));
  return out;
}

/** 无尽的松紧：起步、每波涨多少、十二波以后越涨越凶；老板五波一位，要得比闯关少 */
export const ENDLESS = { hard: 6, grow: 1.27, bend: 1.003, boss: 0.62 };

/** 无尽和每日用的大店：波数没有上限 */
export function endlessDef(seed: number, daily: boolean): LevelDef {
  const rng = createRng(seed ^ 0x5bd1);
  const map = daily ? [E, F, G, H][rng.int(4)] : H;
  const theme = daily ? (['corner', 'fresh', 'bulk', 'flagship'] as const)[rng.int(4)] : 'flagship';
  return { id: 0, name: daily ? '每日挑战' : '无尽营业', theme, map, waves: 999, hard: ENDLESS.hard, grow: ENDLESS.grow, boss: 1, test: 1, cast: ['normal', 'kid', 'fast', 'cart', 'picky', 'naughty', 'star', 'boss'], hint: '撑得越久越好', coins: 120, hearts: 5, maxTier: MAX_TIER };
}

/** 第 w 波（从 1 数）来哪些人。同一关同一个种子，来的人永远一样，可以背板 */
export function waveOf(def: LevelDef, seed: number, w: number): Wave {
  let seen = made.get(def);
  if (!seen) made.set(def, (seen = new Map()));
  const key = `${seed}/${w}`;
  let out = seen.get(key);
  if (!out) {
    if (seen.size > 200) seen.clear();
    seen.set(key, (out = draw(def, seed, w)));
  }
  return out;
}
const made = new WeakMap<LevelDef, Map<string, Wave>>();
const heads = (w: Wave) => w.reduce((n, g) => n + g.n, 0);

function draw(def: LevelDef, seed: number, w: number): Wave {
  let out = plan(def, seed, w);
  // 压轴那一波不能清一色全是挑剔客：手再好也没得挑。最小的那一拨换成街坊
  if (w === def.waves) {
    const fussy = out.filter((g) => g.kind === 'picky');
    if (fussy.length > 2) {
      const least = fussy.reduce((x, y) => (y.n < x.n ? y : x));
      out = out.map((g) => (g === least ? { ...g, kind: 'normal', n: Math.round(g.n * 1.5), gap: g.gap * 0.76 } : g));
    }
  }
  // 压轴那一波，人一定是全场最多的：不够就再来一群跟着凑热闹的
  if (w === def.waves) {
    let most = 0;
    for (let i = 1; i < w; i++) most = Math.max(most, heads(waveOf(def, seed, i)));
    const more = Math.max(3, Math.ceil(most * 1.1) - heads(out));
    const kind = def.cast.includes('kid') ? 'kid' : def.cast.includes('normal') ? 'normal' : 'fast';
    const gap = kind === 'kid' ? 0.35 : 0.7;
    // 夹在队伍中间进来，和老板走在一起
    const at = Math.max(1, out.length - 1);
    out.splice(at, 0, { kind, n: more, gap, wait: 0.3 });
    const after = out[at + 1];
    if (after) out[at + 1] = { ...after, wait: after.wait - more * gap * 0.75 };
    if (def.twist === 'twin') out.push({ kind: 'boss', n: 1, gap: 2, wait: 3 });
  }
  if (def.twist === 'mess' && w > 1) out.push({ kind: 'naughty', n: 2, gap: 1.5, wait: 0.3 });
  // 人多一半：进门也密一点；孩子本来就多，少加些。人少一半：隔得开一点
  if (def.twist === 'crowd') out = out.map((g) => (g.kind === 'boss' ? g : { ...g, n: Math.ceil(g.n * (g.kind === 'kid' ? 1.3 : 1.5)), gap: g.gap * 0.72 }));
  if (def.twist === 'whale') out = out.map((g) => (g.kind === 'boss' ? g : { ...g, n: Math.ceil(g.n / 2), gap: g.gap * 1.8 }));
  return out;
}

function plan(def: LevelDef, seed: number, w: number): Wave {
  const rng = createRng((seed ^ Math.imul(def.id * 97 + w, 0x9e3779b1)) >>> 0);
  const out: Wave = [];
  const size = 1 + Math.min(1.1, w * 0.06);
  // 压轴那一波人最多
  const last = w === def.waves ? 1.2 : 1;
  const add = (kind: GuestKind, share: number, wait = 0.6) => {
    const base = { normal: 9, fast: 9, kid: 20, cart: 3.4, picky: 6, naughty: 5, star: 1, boss: 1 }[kind];
    const gap = { normal: 0.95, fast: 0.7, kid: 0.32, cart: 1.8, picky: 1.25, naughty: 1.5, star: 1.2, boss: 2 }[kind];
    out.push({ kind, n: Math.max(1, Math.round(base * share * (kind === 'star' || kind === 'boss' ? 1 : size * last))), gap: gap / Math.min(1.45, size * 0.86), wait });
  };
  const others = def.cast.filter((k) => k !== 'normal' && k !== 'boss');
  // 新面孔按顺序露脸，先单独见一面，再混着来
  const known = others.slice(0, Math.max(0, Math.min(others.length, w - 1)));
  const has = def.cast.includes('boss');
  const endless = def.waves > 100;
  const boss = has && (endless ? w % 5 === 0 : w === def.waves || midBoss(def, w));
  if (boss) {
    add(known.length ? rng.pick(known) : 'normal', 0.5);
    add('boss', 1, 1);
    if (def.id === 15 && w === def.waves) add('boss', 1, 3);
    add(known.length ? rng.pick(known) : 'normal', 0.5, 1.5);
    return out;
  }
  if (known.length === 0) {
    add('normal', 1);
    return out;
  }
  const debut = w - 2 < others.length ? others[w - 2] : null;
  const main = debut ?? rng.pick(def.cast.includes('normal') ? ['normal' as const, ...known] : known);
  const side = rng.pick(def.cast.includes('normal') ? ['normal' as const, ...known] : known);
  // 主播总带着一群人来，不会自己一个人逛
  const crowd = known.filter((k) => k !== 'star');
  const fans = () => (def.cast.includes('normal') || !crowd.length ? 'normal' : rng.pick(crowd));
  add(main, debut ? 0.7 : 0.65);
  if (main === 'star') add(fans(), 0.6, 0.3);
  if (w === def.waves || rng.next() < 0.35) add(crowd.length ? rng.pick(crowd) : 'normal', 0.45, 0.4);
  if (side !== 'star' || main !== 'star') add(side, 0.5, 0.8);
  if (side === 'star' || (main === 'star' && out.length < 3)) add(fans(), 0.5, 0.3);
  return out;
}

/** 各种顾客有多难招呼：跑得快、挑剔、会捣乱的更费劲 */
const BOTHER: Record<GuestKind, number> = { normal: 1, fast: 1.5, kid: 1, cart: 0.95, picky: 1.45, naughty: 2, star: 2, boss: 1 };

/** 难一档的“人多一半”“人少一半”：每位要的跟着少、跟着多。老板不变 */
export const shareOf = (def: LevelDef, kind: GuestKind): number => (kind === 'boss' ? 1 : def.twist === 'crowd' ? (kind === 'kid' ? 1 / 1.3 : 1 / 1.5) : def.twist === 'whale' ? 2 : 1);

/** 这一波来的人比平常费劲，每位就少要一点；省劲就多要一点。免得半路冒出一波特别狠的 */
export function evenOf(def: LevelDef, wave: Wave, w: number): number {
  const load = wave.reduce((n, g) => n + g.n * shareOf(def, g.kind) * GUESTS[g.kind].hp * BOTHER[g.kind], 0);
  const usual = (wave.some((g) => g.kind === 'boss') ? 22 : 11) * (1 + Math.min(1.1, w * 0.06)) * (w === def.waves ? 1.2 : 1);
  const soft = def.waves > 100 && wave.some((g) => g.kind === 'boss') ? ENDLESS.boss : 1;
  // 压轴人多，每位少要一点：难在人挤，不是干等
  return (w === def.waves ? (def.last ?? CURVE.last) : soft) * Math.max(0.7, Math.min(wave.some((g) => g.kind === 'boss') ? 1 : 1.35, (usual / load) ** 0.6));
}

/** 厂家在第几波以后来升级：正好过半，取单数，不和挑本事撞在一起 */
export const giftWave = (def: LevelDef): number => {
  const half = Math.ceil(def.waves / 2);
  return half % 2 ? half : half + 1;
};

/** 第 6 关以后的老板关，中场就来头一位老板 */
export const midBoss = (def: LevelDef, w: number) => def.id > 5 && w === Math.ceil(def.waves / 2) && def.cast.includes('boss');

/** 中场大考从第几关开始有 */
export const TEST_FROM = 3;

/** 中场大考是第几波：厂家来之前的那一波，熬过去就有奖。头两关、无尽没有；中场来头一位老板的那几关，老板就是考验，不另外报，是 0 */
export const testWave = (def: LevelDef): number => {
  const w = giftWave(def);
  return def.id < TEST_FROM || def.waves > 100 || midBoss(def, w) ? 0 : w;
};
/** 这一波是不是中场大考。难一档的“大考两回”：隔三波再来一回 */
export const isTest = (def: LevelDef, w: number): boolean => {
  const t = testWave(def);
  return t > 0 && (w === t || (def.twist === 'tests' && w === Math.min(def.waves - 1, t + 3)));
};

/** 一关之内的松紧：开头只有压轴的几成，越往后收得越快 */
export const CURVE = { early: 0.35, bend: 2, last: 0.75, first: [0.15, 0.27, 0.38, 0.52, 0.72, 0.9] };

/** 第 w 波一位普通街坊要买多少 */
export function demandOf(def: LevelDef, w: number): number {
  // 无尽越往后涨得越凶，总有撑不住的一天
  const late = def.waves > 100 ? ENDLESS.bend ** (Math.max(0, w - 12) ** 2) : 1;
  // 头两波让一让：先把摊子支起来，别一开门就输在手气上
  // 一关之内先松后紧：前半场练摊，最后几波才见真章
  const p = def.waves > 100 ? 1 : (w - 1) / Math.max(1, def.waves - 1);
  const ease = (CURVE.first[w - 1] ?? 1) * (CURVE.early + (1 - CURVE.early) * p ** CURVE.bend);
  return 26 * def.hard * Math.pow(def.grow, w - 1) * late * ease * (def.waves <= 100 && (w === giftWave(def) || isTest(def, w)) && def.id >= TEST_FROM ? def.test : 1);
}
