import { create } from 'zustand';
import { Battle, type BattleSave, type Offer } from './battle';
import { act } from './bots';
import { KIND_IDS, KINDS, SIGS, type GuestKind, type KindId } from './kinds';
import { endlessDef, levelDef, LEVELS } from './levels';
import { BOON_IDS, type BoonId } from './perks';
import { claimQuest } from './quests';
import { createRng, dailySeed } from './rng';
import { canUse, DECK_SIZE, DECOR, decorNow, getSave, helpFor, patchSave, RANK_MAX, rankPrice, reached, readRun, rescueFor, writeRun } from './save';

export type Screen = 'menu' | 'battle' | 'result';
export type Mode = 'level' | 'daily' | 'endless';

export interface Result {
  won: boolean;
  stars: number;
  wave: number;
  waves: number;
  tickets: number;
  /** 破纪录 */
  record: boolean;
  best: number;
  /** 新解锁的货架 */
  unlock: KindId | null;
  decor: string | null;
  /** 最后没招呼好的是谁、还差几成 */
  left: number;
  /** 下一局街坊帮衬多少 */
  help: number;
  /** 连输三次以后，下一局开局白送的那件黄金货架（点一下就变身）；没有是 null */
  rescue: KindId | null;
  /** 输了以后，下一局开局三选一的帮手 */
  boons: BoonId[];
  /** 今天第一次打每日：连着第几天、多给几张券 */
  streak: { days: number; tickets: number } | null;
  /** 最后走掉的那位还差几成 */
  short: { kind: GuestKind; part: number } | null;
}

interface Store {
  screen: Screen;
  mode: Mode;
  level: number;
  /** 正在打的这一局；画面和界面直接读它 */
  battle: Battle | null;
  result: Result | null;
  paused: boolean;
  speed: 1 | 2;
  music: boolean;
  toast: string | null;
  /** 手里拎着东西时，底部面板换成“拖到这里拆掉” */
  holding: { from: number; refund: number } | null;
  /** 存档变了，让读存档的界面重画 */
  tick: number;

  setLevel: (n: number) => void;
  start: (mode: Mode, level?: number, boon?: BoonId) => void;
  retry: (boon?: BoonId) => void;
  /** 领首页第几个目标 */
  claim: (slot: number) => number;
  finish: () => void;
  /** 接着打存下来的那一局，接回来是暂停的；接不上返回 false */
  resume: () => boolean;
  /** 存下来的那一局不要了，按中途退出结账 */
  dropRun: () => void;
  toMenu: () => void;
  setPaused: (p: boolean) => void;
  toggleSpeed: () => void;
  toggleMusic: () => void;
  toggleDeck: (k: KindId) => void;
  rankUp: (k: KindId) => boolean;
  setHolding: (h: Store['holding']) => void;
  showToast: (m: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/** 带得动的那几种；不够就用能用的补上 */
export function deckNow(level = 0): KindId[] {
  const usable = KIND_IDS.filter((k) => canUse(k, level));
  const own = getSave().deck.filter((k) => usable.includes(k));
  for (const k of usable) if (own.length < DECK_SIZE && !own.includes(k)) own.push(k);
  return own.slice(0, DECK_SIZE);
}

/** 首页背后自己在打的那一局 */
export function demoBattle(seed: number, level: number): Battle {
  const def = { ...levelDef(level), hard: 1.1, waves: 30, coins: 420 };
  const b = new Battle({ def, seed, deck: ['snack', 'chill', 'fresh', 'bulk'] });
  const rng = createRng(seed);
  for (let i = 0; i < 40; i++) act(b, 'skilled', rng.next());
  return b;
}

/** 每日四种货架：保证有一种能打一片、有一种专治大单，免得哪天根本没法打 */
export function dailyDeck(seed: number): KindId[] {
  const rng = createRng(seed ^ 0x77);
  const wide = rng.pick(['promo', 'ice'] as const);
  const heavy = rng.pick(['bulk', 'fresh', 'snack'] as const);
  const rest = rng.shuffle(KIND_IDS.filter((k) => k !== wide && k !== heavy)).slice(0, DECK_SIZE - 2);
  return rng.shuffle([wide, heavy, ...rest]);
}

const dayOf = (seed: number) => Math.round(Date.UTC(Math.floor(seed / 10000), Math.floor(seed / 100) % 100 - 1, seed % 100) / 86400000);

/** 连着打每日几天了：昨天打过就加一，断一天退一步，不清零 */
export function nextStreak(last: number, today: number, streak: number): number {
  if (!last || !streak) return 1;
  const gap = dayOf(today) - dayOf(last);
  return gap <= 1 ? streak + 1 : Math.max(1, streak + 1 - 2 * (gap - 1));
}

/** 一局打完，把数攒进首页目标和图鉴 */
function bank(b: Battle, waves: number) {
  const s = getSave();
  const add = { served: b.served, merges: b.merges, waves, ...b.stats };
  const counts = { ...s.counts };
  for (const k of Object.keys(add) as (keyof typeof add)[]) counts[k] = (counts[k] ?? 0) + add[k];
  const dex = { ...s.dex };
  const seen = (k: KindId, tier: number, sig: boolean) => (dex[k] = { tier: Math.max(dex[k]?.tier ?? 0, tier), sig: sig || !!dex[k]?.sig });
  // 中途拆掉的也算见过
  for (const k of KIND_IDS) if (b.book[k]) seen(k, b.book[k].tier, b.book[k].sig);
  for (const x of b.bays) if (x) seen(x.kind, x.tier, x.sig);
  patchSave({ counts, dex });
}

/** 存下来的那一局 */
interface Run {
  v: 1;
  mode: Mode;
  level: number;
  battle: BattleSave;
}
const MODES: Mode[] = ['level', 'daily', 'endless'];

let known: { raw: string | null; run: Run | null } = { raw: null, run: null };
function run(): Run | null {
  const raw = readRun();
  if (raw === known.raw) return known.run;
  let out: Run | null = null;
  try {
    const d = JSON.parse(raw ?? 'null') as Run | null;
    const n = d?.battle?.wave;
    if (d?.v === 1 && MODES.includes(d.mode) && Number.isInteger(d.level) && d.level >= 1 && d.level <= LEVELS.length && typeof n === 'number' && n >= 1) out = d;
  } catch {
    // 坏了就当没有
  }
  known = { raw, run: out };
  return out;
}
const defOf = (mode: Mode, level: number, seed: number) => (mode === 'level' ? levelDef(level) : endlessDef(seed, mode === 'daily'));

/** 有没有打到一半的局。首页用它问“接着打？” */
export function savedRun(): { mode: Mode; level: number; wave: number; name: string } | null {
  const r = run();
  return r && { mode: r.mode, level: r.level, wave: r.battle.wave as number, name: defOf(r.mode, r.level, Number(r.battle.seed) || 0).name };
}

/** 把眼前这一局存下来。还没开门的不存 */
function keep(mode: Mode, level: number, b: Battle) {
  if (b.over || b.wave < 1) return;
  writeRun(JSON.stringify({ v: 1, mode, level, battle: b.save() } satisfies Run));
}
const watch = (mode: Mode, level: number, b: Battle) => {
  b.onMark = () => keep(mode, level, b);
};

/** 真打过一场才有券、才算今天打过每日：输了至少撑过一波，自己退至少撑过三波 */
const fairOf = (b: Battle, done: number) => b.phase === 'won' || (b.phase === 'lost' ? done >= 1 : done >= 3);

/** 结账：给券、记纪录、攒目标。返回结算页要讲的事 */
function checkout(b: Battle, mode: Mode, level: number): Result {
  b.onMark = null;
  writeRun(null);
  const s = getSave();
  const won = b.phase === 'won';
  const done = won ? b.wave : Math.max(0, b.wave - 1);
  const decor = decorNow();
  const before = reached();
  const fair = fairOf(b, done);
  // 闯关输了多给一点：每输一局都离下一次升级近一步，但不会比打赢还多。自己退的只按波数算
  let tickets = !fair ? 0 : b.phase === 'lost' ? done * (mode === 'level' ? 3 : 2) + 5 : done * 2;
  if (mode === 'level' && !won) tickets = Math.min(tickets, b.def.waves * 2 + 5);
  let record = false;
  let best = 0;
  let unlock: KindId | null = null;
  let streak: Result['streak'] = null;
  if (mode === 'level') {
    best = s.stars[level] ?? 0;
    patchSave({ fails: { ...s.fails, [level]: won ? 0 : (s.fails[level] ?? 0) + (done >= 2 || b.over ? 1 : 0) } });
    if (won) tickets += 6 + Math.max(0, b.stars - best) * 14;
    if (b.stars > best) {
      patchSave({ stars: { ...s.stars, [level]: b.stars } });
      record = true;
    }
    if (won && reached() > before) unlock = KIND_IDS.find((k) => KINDS[k].from === reached()) ?? null;
    if (unlock && s.deck.length < DECK_SIZE) patchSave({ deck: [...s.deck, unlock] });
  } else if (mode === 'endless') {
    best = s.endless;
    if (done > best) {
      record = true;
      patchSave({ endless: done });
    }
  } else {
    const today = s.daily.seed === b.seed;
    best = today ? s.daily.wave : 0;
    const days = today ? s.daily.streak : nextStreak(s.daily.seed, b.seed, s.daily.streak);
    if (!today && fair) {
      streak = { days, tickets: 10 + 5 * Math.min(6, days) };
      tickets += streak.tickets;
    }
    if (done > best && (fair || today)) record = true;
    // 点进去就退的不算打过，今天还能再来
    if (fair || today) patchSave({ daily: { seed: b.seed, wave: Math.max(done, best), streak: days } });
  }
  bank(b, done);
  patchSave({ tickets: getSave().tickets + tickets });
  const now = decorNow();
  return { won, stars: b.stars, wave: b.wave, waves: b.def.waves, tickets, record, best, unlock, decor: now > decor ? DECOR[now - 1].name : null, left: b.guests.length, help: mode === 'level' && !won ? helpFor(level) : 0, rescue: mode === 'level' && !won ? rescueFor(level, b.deck) : null,
    boons: mode === 'level' && !won ? createRng((Math.random() * 0xffffffff) >>> 0).shuffle([...BOON_IDS]).slice(0, 3) : [],
    streak, short: b.lastLeak && { kind: b.lastLeak.kind, part: b.lastLeak.short } };
}

/** 营业到一半就走：该记的纪录、该给的券照样算 */
function settle(get: () => Store) {
  const { screen, battle } = get();
  if (screen !== 'battle' || !battle) return;
  if (battle.phase !== 'won' && battle.served === 0) writeRun(null);
  else get().finish();
}

export const useStore = create<Store>((set, get) => ({
  screen: 'menu',
  mode: 'level',
  level: Math.min(reached(), LEVELS.length),
  battle: null,
  result: null,
  paused: false,
  speed: 1,
  music: getSave().music,
  toast: null,
  holding: null,
  tick: 0,

  setLevel(level) {
    set({ level });
  },

  start(mode, level = get().level, boon) {
    settle(get);
    // 还有一局没打完就开新的：旧的先结账
    if (run()) get().dropRun();
    const seed = mode === 'level' ? level * 1000 : mode === 'daily' ? dailySeed() : (Math.random() * 0xffffffff) >>> 0;
    const def = defOf(mode, level, seed);
    let deck = deckNow(mode === 'endless' ? LEVELS.length : level);
    let ranks = getSave().ranks;
    if (mode === 'daily') {
      // 每日挑战人人一样：同一间店、同四种货架，不算熟练度
      deck = dailyDeck(seed);
      ranks = Object.fromEntries(deck.map((k) => [k, 3]));
    }
    // 顾客每次一样，方便背板；货和本事每次重抽，局局不同
    const battle = new Battle({ def, seed, deck, ranks, luck: mode === 'daily' ? seed : (Math.random() * 0xffffffff) >>> 0, extra: mode === 'level' ? helpFor(level) : 0, boon: mode === 'level' ? boon : undefined, rescue: (mode === 'level' && rescueFor(level, deck)) || undefined });
    watch(mode, level, battle);
    set({ screen: 'battle', mode, level, battle, result: null, paused: false, holding: null });
    patchSave({ runs: getSave().runs + 1 });
  },

  retry(boon) {
    get().start(get().mode, get().level, boon);
  },

  claim(slot) {
    const n = claimQuest(slot);
    if (n) set({ tick: get().tick + 1 });
    return n;
  },

  resume() {
    const r = run();
    if (!r) return false;
    const b = Battle.load(defOf(r.mode, r.level, Number(r.battle.seed) || 0), r.battle);
    if (!b) {
      // 接不上（改过版、存坏了）：别让首页一直问
      writeRun(null);
      set({ tick: get().tick + 1 });
      return false;
    }
    watch(r.mode, r.level, b);
    set({ screen: 'battle', mode: r.mode, level: r.level, battle: b, result: null, paused: true, holding: null });
    return true;
  },

  dropRun() {
    const r = run();
    if (!r) return;
    const b = Battle.load(defOf(r.mode, r.level, Number(r.battle.seed) || 0), r.battle);
    if (b && b.served > 0) checkout(b, r.mode, r.level);
    writeRun(null);
    set({ tick: get().tick + 1 });
  },

  finish() {
    const { battle: b, mode, level, screen } = get();
    if (!b || screen !== 'battle') return;
    const result = checkout(b, mode, level);
    set({ screen: 'result', paused: false, holding: null, tick: get().tick + 1, result });
  },

  toMenu() {
    settle(get);
    const { mode, level, battle } = get();
    const next = mode === 'level' && battle?.phase === 'won' ? Math.min(LEVELS.length, Math.max(level, Math.min(level + 1, reached()))) : level;
    set({ screen: 'menu', battle: null, result: null, paused: false, holding: null, level: next });
  },

  setPaused(paused) {
    set({ paused });
  },
  toggleSpeed() {
    set({ speed: get().speed === 1 ? 2 : 1 });
  },
  toggleMusic() {
    const music = !get().music;
    set({ music });
    patchSave({ music });
  },

  toggleDeck(k) {
    const { level } = get();
    const deck = deckNow(level);
    if (!canUse(k, level)) {
      get().showToast(`打到第 ${KINDS[k].from} 关就能用`);
      return;
    }
    if (deck.includes(k)) {
      const others = KIND_IDS.filter((q) => canUse(q, level)).length > deck.length;
      get().showToast(others ? '点一种没带的，就把它换进来' : '现在只有这几种能带');
      return;
    } else {
      // 满了就把最早带的那种换下来
      patchSave({ deck: [...(deck.length >= DECK_SIZE ? deck.slice(1) : deck), k] });
    }
    set({ tick: get().tick + 1 });
  },

  rankUp(k) {
    const s = getSave();
    const rank = s.ranks[k] ?? 0;
    const price = rankPrice(rank);
    if (rank >= RANK_MAX || s.tickets < price || !canUse(k, get().level)) return false;
    patchSave({ tickets: s.tickets - price, ranks: { ...s.ranks, [k]: rank + 1 } });
    set({ tick: get().tick + 1 });
    return true;
  },

  setHolding(holding) {
    set({ holding });
  },

  showToast(toast) {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast });
    toastTimer = setTimeout(() => {
      set({ toast: null });
      toastTimer = null;
    }, 1700);
  },
}));

// 切到后台、关页面、来电话：当场存一份
if (typeof document !== 'undefined') {
  const hide = () => {
    const { screen, battle, mode, level } = useStore.getState();
    if (screen === 'battle' && battle) keep(mode, level, battle);
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && hide());
  window.addEventListener('pagehide', hide);
}

/** 边玩边教：同时只说一句，没做过才说，做到了就不再提。前五关每关只多教一件事 */
export interface Coach {
  id: string;
  text: string;
  /** 指着哪儿：卡片 / 从货位拖到货位 / 开门按钮 / 大促 / 地上一处（格子坐标，bay 是离它最近的货位）/ 货架 */
  at: { card: number } | { drag: [number, number] } | { call: true } | { sale: true } | { floor: { x: number; y: number }; bay: number } | { bay: number } | null;
}

export function coachOf(b: Battle, level: number, mode: Mode): Coach | null {
  if (b.over || b.halted) return null;
  const { seen, stars } = getSave();
  const fresh = (id: string) => !seen.includes(id);
  // 变身哪一局都可能第一次碰到
  if (fresh('sig')) {
    const bay = b.bays.findIndex((_, i) => b.ripe(i));
    if (bay >= 0) return { id: 'sig', text: `点它，变身成${SIGS[b.bays[bay]!.kind].name}`, at: { bay } };
  }
  if (mode !== 'level' || level > 6) return null;
  const own = b.bays.flatMap((s, i) => (s ? [i] : []));
  const afford = (o: Offer) => b.priceOf(o) <= b.coins;
  // 第 1 关：合成
  if (level === 1 && !stars[1]) {
    if (b.merges === 0 && fresh('merge')) {
      const a = own.find((i) => b.twins(i).length);
      if (a !== undefined) return { id: 'merge', text: '把两件一样的拖到一起', at: { drag: [a, b.twins(a)[0]] } };
      const same = b.offers.findIndex((o) => afford(o) && own.some((i) => b.bays[i]!.kind === o.kind));
      const pair = b.offers.findIndex((o, i) => afford(o) && b.offers.some((q, j) => j !== i && q.kind === o.kind));
      const i = same >= 0 ? same : own.length ? b.offers.findIndex(afford) : pair;
      if (i >= 0) return { id: own.length ? 'buy2' : 'buy', text: same >= 0 ? '再进一件一样的' : own.length ? '再进一件，凑成一对' : '点卡片，进一件货架', at: { card: i } };
    }
    if (b.wave === 0 && own.length && fresh('call')) return { id: 'call', text: '货架摆好了，开门迎客', at: { call: true } };
  }
  const boss = b.guests.some((g) => g.kind === 'boss');
  if (b.fever >= b.feverNeed) {
    if (fresh('sale')) return { id: 'sale', text: '大促攒满了，点它', at: { sale: true } };
    // 第 5 关：大促留给大老板
    if (level === 5 && fresh('boss')) {
      if (boss) return { id: 'boss', text: '大老板进门了，放大促', at: { sale: true } };
      if (b.phase === 'wave' && b.waveT < 14 && b.preview(b.wave).some((g) => g.kind === 'boss')) return { id: 'hold', text: '大促先留着，等大老板', at: null };
    }
  }
  if (level === 1 && b.wave <= 3 && fresh('tips')) {
    const tip = b.tips.find((p) => p.t < 2.8);
    if (tip) {
      const far = (i: number) => Math.hypot(b.def.map.bays[i].x + 1 - tip.x, b.def.map.bays[i].y + 0.5 - tip.y);
      const bay = b.bays.reduce((n, _, i) => (far(i) < far(n) ? i : n), 0);
      return { id: 'tips', text: '手指扫过小费，归你', at: { floor: { x: tip.x, y: tip.y }, bay } };
    }
  }
  // 第 2 关：吆喝
  if (level >= 2 && level <= 4 && b.wave >= 1 && b.shoutT <= 0 && fresh('shout')) {
    const near = own.find((i) => b.guests.some((g) => Math.hypot(g.x - b.def.map.bays[i].x - 1, g.y - b.def.map.bays[i].y - 0.5) < 2.4));
    if (near !== undefined) return { id: 'shout', text: '点货架吆喝，猛出一阵货', at: { bay: near } };
  }
  // 第 3 关：街坊小单
  if (level === 3 && b.order && b.phase === 'wave' && b.waveT < 6 && fresh('order')) return { id: 'order', text: '看上面小单，做成有好处', at: null };
  // 第 4 关：提前叫下一波。招呼得过来才劝
  if (level >= 4 && b.phase === 'wave' && b.canCall && b.hearts === b.heartsMax && b.guests.length <= 4 && fresh('early')) return { id: 'early', text: '忙得过来？提前叫有钱拿', at: { call: true } };
  return null;
}

export function markSeen(id: string) {
  const { seen } = getSave();
  if (!seen.includes(id)) patchSave({ seen: [...seen, id] });
}
