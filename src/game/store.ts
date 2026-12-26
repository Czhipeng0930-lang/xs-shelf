import { create } from 'zustand';
import { Battle, type BattleSave } from './battle';
import { act } from './bots';
import { KIND_IDS, KINDS, type GuestKind, type KindId } from './kinds';
import { endlessDef, levelDef, LEVELS } from './levels';
import { BOON_IDS, PERK_IDS, PERKS, RISK_IDS, RISKS, type BoonId, type PerkId, type RiskId } from './perks';
import { orderOpen } from './coach';
import { claimQuest } from './quests';
import { createRng, dailySeed } from './rng';
import { canHard, canUse, DECK_SIZE, DECOR, decorNow, getSave, helpFor, lendFor, onOtherTab, patchSave, RANK_MAX, rankPrice, reached, reachOf, readRun, rescueFor, starterRank, writeRun } from './save';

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
  /** 新解锁的本事、冒险牌：下一局起进池子 */
  unlockPerk: PerkId | null;
  unlockRisk: RiskId | null;
  /** 这一局打的是难一档；crown 是头一回过，得了皇冠 */
  hard: boolean;
  crown: boolean;
  decor: string | null;
  /** 最后没招呼好的是谁、还差几成 */
  left: number;
  /** 下一局街坊帮衬多少 */
  help: number;
  /** 连输三次以后，下一局开局白送的那件黄金货架（点一下就变身）；没有是 null */
  rescue: KindId | null;
  /** 连输两次以后，下一局开局先借一件旗舰货架，是哪种；没有是 null */
  lend: KindId | null;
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
  /** 正在打的（刚打完的）是不是难一档 */
  hard: boolean;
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
  /** hard 只对闯关有用：开这一关的难一档，没过普通的就还是普通 */
  start: (mode: Mode, level?: number, hard?: boolean, boon?: BoonId) => void;
  /** 再来一局，难度不变 */
  retry: (boon?: BoonId) => void;
  /** 领首页第几个目标 */
  claim: (slot: number) => number;
  finish: () => void;
  /** 接着打存下来的那一局，接回来是暂停的；接不上返回 false */
  resume: () => boolean;
  /** 存下来的那一局不要了，按中途退出结账；返回得了几张券（没开张的是 0），首页好说一声 */
  dropRun: () => number;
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
  // 手机日期往回调过：不算新的一天
  if (gap <= 0) return streak;
  return gap === 1 ? streak + 1 : Math.max(1, streak + 1 - 2 * (gap - 1));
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
  /** 难一档；老的半局没有这一项 */
  hard?: boolean;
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
const defOf = (mode: Mode, level: number, seed: number, hard = false) => (mode === 'level' ? levelDef(level, hard) : endlessDef(seed, mode === 'daily'));

/**
 * 有没有打到一半的局。首页用它问“接着打？”
 * day：每日挑战是哪一天的（YYYYMMDD），别的玩法是 null；old：那是以前某天的每日，不是今天的。
 */
export function savedRun(): { mode: Mode; level: number; wave: number; name: string; day: number | null; old: boolean; hard: boolean } | null {
  const r = run();
  if (!r) return null;
  const seed = Number(r.battle.seed) || 0;
  const daily = r.mode === 'daily';
  return { mode: r.mode, level: r.level, wave: r.battle.wave as number, name: defOf(r.mode, r.level, seed).name, day: daily ? seed : null, old: daily && seed !== dailySeed(), hard: r.mode === 'level' && r.hard === true };
}

/** 把眼前这一局存下来。还没开门的不存 */
function keep(mode: Mode, level: number, b: Battle) {
  if (b.over || b.wave < 1) return;
  writeRun(JSON.stringify({ v: 1, mode, level, hard: b.hard, battle: b.save() } satisfies Run));
}
const watch = (mode: Mode, level: number, b: Battle) => {
  b.onMark = () => keep(mode, level, b);
};

/** 真打过一场才有券、才算今天打过每日：输了至少撑过一波，自己退至少撑过三波 */
const fairOf = (b: Battle, done: number) => b.phase === 'won' || (b.phase === 'lost' ? done >= 1 : done >= 3);

/** 头一回过难一档，多给几张券 */
const CROWN_TICKETS = 30;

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
  // 安慰的那几张也按撑过的波数给，最多 5 张：过一波就故意输，不能比好好打还赚
  let tickets = !fair ? 0 : b.phase === 'lost' ? done * (mode === 'level' ? 3 : 2) + Math.min(5, done) : done * 2;
  if (mode === 'level' && !won) tickets = Math.min(tickets, b.def.waves * 2 + 5);
  let record = false;
  let best = 0;
  let unlock: KindId | null = null;
  let unlockPerk: PerkId | null = null;
  let unlockRisk: RiskId | null = null;
  let crown = false;
  let streak: Result['streak'] = null;
  if (mode === 'level') {
    best = s.stars[level] ?? 0;
    // 难一档输赢都不动普通那档的帮衬
    if (!b.hard) patchSave({ fails: { ...s.fails, [level]: won ? 0 : (s.fails[level] ?? 0) + (done >= 2 || b.over ? 1 : 0) } });
    if (b.hard && won && !s.crowns[level]) {
      crown = true;
      tickets += CROWN_TICKETS;
      patchSave({ crowns: { ...s.crowns, [level]: true } });
    }
    if (won) tickets += 6 + Math.max(0, b.stars - best) * 14;
    if (b.stars > best) {
      patchSave({ stars: { ...s.stars, [level]: b.stars } });
      record = true;
    }
    if (won && reached() > before) {
      unlock = KIND_IDS.find((k) => KINDS[k].from === reached()) ?? null;
      // 老玩家早都开着，不再说一遍
      if (!s.veteran) {
        unlockPerk = PERK_IDS.find((p) => PERKS[p].from === reached()) ?? null;
        unlockRisk = RISK_IDS.find((r) => RISKS[r].from === reached()) ?? null;
      }
    }
    if (unlock) patchSave({ ranks: { ...s.ranks, [unlock]: Math.max(s.ranks[unlock] ?? 0, starterRank(b.deck)) } });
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
    // 只有比上次更新的一天才算新的一天：来回改手机日期领不到连打奖
    const fresh = fair && b.seed > s.daily.seed;
    if (!today && fresh) {
      streak = { days, tickets: 10 + 5 * Math.min(6, days) };
      tickets += streak.tickets;
    }
    if (done > best && (fresh || today)) record = true;
    // 点进去就退的不算打过，今天还能再来
    if (fresh || today) patchSave({ daily: { seed: b.seed, wave: Math.max(done, best), streak: days } });
  }
  bank(b, done);
  patchSave({ tickets: getSave().tickets + tickets });
  const now = decorNow();
  const easy = mode === 'level' && !won && !b.hard;
  return { won, stars: b.stars, wave: b.wave, waves: b.def.waves, tickets, record, best, unlock, unlockPerk, unlockRisk, hard: b.hard, crown, decor: now > decor ? DECOR[now - 1].name : null, left: b.guests.length, help: easy ? helpFor(level) : 0, rescue: easy ? rescueFor(level, b.deck) : null, lend: easy ? lendFor(level, b.deck) : null,
    boons: mode === 'level' && !won ? createRng((Math.random() * 0xffffffff) >>> 0).shuffle(BOON_IDS.filter((x) => x !== 'cash' || b.def.twist !== 'broke')).slice(0, 3) : [],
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
  hard: false,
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

  start(mode, level = get().level, hard = false, boon) {
    settle(get);
    hard = hard && mode === 'level' && canHard(level);
    const half = savedRun();
    // 今天的每日打到一半，再点每日就是接着打；昨天的先结账，开今天的
    if (mode === 'daily' && half?.mode === 'daily' && !half.old && get().resume()) return;
    // 还有一局没打完就开新的：旧的先结账，得了券说一声
    if (half) {
      const n = get().dropRun();
      if (n) get().showToast(`${half.old ? '昨天的每日' : '没打完的那局'}结账了，得 ${n} 张券`);
    }
    const seed = mode === 'level' ? level * 1000 : mode === 'daily' ? dailySeed() : (Math.random() * 0xffffffff) >>> 0;
    const def = defOf(mode, level, seed, hard);
    let deck = deckNow(mode === 'endless' ? LEVELS.length : level);
    let ranks = getSave().ranks;
    if (mode === 'daily') {
      // 每日挑战人人一样：同一间店、同四种货架，不算熟练度
      deck = dailyDeck(seed);
      ranks = Object.fromEntries(deck.map((k) => [k, 3]));
    }
    // 顾客每次一样，方便背板；货和本事每次重抽，局局不同
    const battle = new Battle({ def, seed, deck, ranks, luck: mode === 'daily' ? seed : (Math.random() * 0xffffffff) >>> 0, extra: mode === 'level' && !hard ? helpFor(level) : 0, orders: orderOpen(level, mode), boon: mode === 'level' ? boon : undefined, lend: (mode === 'level' && !hard && lendFor(level, deck)) || undefined, rescue: (mode === 'level' && !hard && rescueFor(level, deck)) || undefined, reach: mode === 'daily' ? LEVELS.length : Math.max(level, reachOf(level)) });
    watch(mode, level, battle);
    set({ screen: 'battle', mode, level, hard, battle, result: null, paused: false, holding: null });
    patchSave({ runs: getSave().runs + 1 });
  },

  retry(boon) {
    get().start(get().mode, get().level, get().hard, boon);
  },

  claim(slot) {
    const n = claimQuest(slot);
    if (n) set({ tick: get().tick + 1 });
    return n;
  },

  resume() {
    const r = run();
    if (!r) return false;
    const b = Battle.load(defOf(r.mode, r.level, Number(r.battle.seed) || 0, r.hard === true), r.battle);
    if (!b) {
      // 接不上（改过版、存坏了）：别让首页一直问
      writeRun(null);
      set({ tick: get().tick + 1 });
      return false;
    }
    watch(r.mode, r.level, b);
    set({ screen: 'battle', mode: r.mode, level: r.level, hard: b.hard, battle: b, result: null, paused: true, holding: null });
    return true;
  },

  dropRun() {
    const r = run();
    if (!r) return 0;
    const b = Battle.load(defOf(r.mode, r.level, Number(r.battle.seed) || 0, r.hard === true), r.battle);
    const n = b && b.served > 0 ? checkout(b, r.mode, r.level).tickets : 0;
    writeRun(null);
    set({ tick: get().tick + 1 });
    return n;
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
    const next = mode === 'level' && battle?.phase === 'won' && !battle.hard ? Math.min(LEVELS.length, Math.max(level, Math.min(level + 1, reached()))) : level;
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
    if (screen !== 'battle' || !battle) return;
    // 胜负已分、画面还没演完就切走：当场结账。不然赢的白打，输的能赖掉
    if (battle.over) useStore.getState().finish();
    else keep(mode, level, battle);
  };
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && hide());
  window.addEventListener('pagehide', hide);
}

// 另一个标签页打完了一局：这边的券、星跟着变
onOtherTab(() => useStore.setState((s) => ({ tick: s.tick + 1, music: getSave().music })));

export { coachOf, markSeen, newcomerOf, orderOpen, type Coach } from './coach';
