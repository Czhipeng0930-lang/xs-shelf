import { create } from 'zustand';
import { Battle, type Offer } from './battle';
import { act } from './bots';
import { KIND_IDS, KINDS, type KindId } from './kinds';
import { endlessDef, levelDef, LEVELS } from './levels';
import { createRng, dailySeed } from './rng';
import { canUse, DECK_SIZE, DECOR, decorNow, getSave, helpFor, patchSave, RANK_MAX, rankPrice, reached } from './save';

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
  start: (mode: Mode, level?: number) => void;
  retry: () => void;
  finish: () => void;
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

  start(mode, level = get().level) {
    const seed = mode === 'level' ? level * 1000 : mode === 'daily' ? dailySeed() : (Math.random() * 0xffffffff) >>> 0;
    const def = mode === 'level' ? levelDef(level) : endlessDef(seed, mode === 'daily');
    let deck = deckNow(mode === 'endless' ? LEVELS.length : level);
    let ranks = getSave().ranks;
    if (mode === 'daily') {
      // 每日挑战人人一样：同一间店、同四种货架，不算熟练度
      deck = createRng(seed ^ 0x77).shuffle([...KIND_IDS]).slice(0, DECK_SIZE);
      ranks = Object.fromEntries(deck.map((k) => [k, 3]));
    }
    // 顾客每次一样，方便背板；货和本事每次重抽，局局不同
    const battle = new Battle({ def, seed, deck, ranks, luck: mode === 'daily' ? seed : (Math.random() * 0xffffffff) >>> 0, extra: mode === 'level' ? helpFor(level) : 0 });
    set({ screen: 'battle', mode, level, battle, result: null, paused: false, holding: null });
    patchSave({ runs: getSave().runs + 1 });
  },

  retry() {
    get().start(get().mode, get().level);
  },

  finish() {
    const { battle: b, mode, level } = get();
    if (!b) return;
    const s = getSave();
    const won = b.phase === 'won';
    const done = won ? b.wave : Math.max(0, b.wave - 1);
    const decor = decorNow();
    const before = reached();
    // 闯关输了多给一点：每输一局都离下一次升级近一步
    let tickets = done * (mode === 'level' && !won ? 3 : 2) + (won ? 0 : 5);
    let record = false;
    let best = 0;
    let unlock: KindId | null = null;
    if (mode === 'level') {
      best = s.stars[level] ?? 0;
      patchSave({ fails: { ...s.fails, [level]: won ? 0 : (s.fails[level] ?? 0) + 1 } });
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
      best = s.daily.seed === b.seed ? s.daily.wave : 0;
      if (done > best) {
        record = true;
        patchSave({ daily: { seed: b.seed, wave: done } });
      }
    }
    patchSave({ tickets: getSave().tickets + tickets });
    const now = decorNow();
    set({
      screen: 'result',
      paused: false,
      holding: null,
      tick: get().tick + 1,
      result: { won, stars: b.stars, wave: b.wave, waves: b.def.waves, tickets, record, best, unlock, decor: now > decor ? DECOR[now - 1].name : null, left: b.guests.length, help: mode === 'level' && !won ? helpFor(level) : 0 },
    });
  },

  toMenu() {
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
      if (deck.length <= 3) {
        get().showToast('至少带三种');
        return;
      }
      patchSave({ deck: deck.filter((q) => q !== k) });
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


/** 新手第一局一步步带：每次只说一件事，做到了就换下一件 */
export interface Coach {
  id: string;
  text: string;
  /** 指着哪儿：卡片 / 从货位拖到货位 / 开门按钮 / 货架 / 大促 */
  at: { card: number } | { drag: [number, number] } | { call: true } | { bay: number } | { sale: true } | null;
}

export function coachOf(b: Battle, level: number, mode: Mode): Coach | null {
  if (mode !== 'level' || level > 2 || b.over || b.halted) return null;
  const own = b.bays.flatMap((s, i) => (s ? [i] : []));
  const afford = (o: Offer) => b.priceOf(o) <= b.coins;
  if (level === 1 && !getSave().stars[1]) {
    if (b.merges === 0) {
      const a = own.find((i) => b.twins(i).length);
      if (a !== undefined) return { id: 'merge', text: '两件一样的拖到一起，合成更高级的', at: { drag: [a, b.twins(a)[0]] } };
      const same = b.offers.findIndex((o) => afford(o) && own.some((i) => b.bays[i]!.kind === o.kind));
      const pair = b.offers.findIndex((o, i) => afford(o) && b.offers.some((q, j) => j !== i && q.kind === o.kind));
      const i = same >= 0 ? same : own.length ? b.offers.findIndex(afford) : pair;
      if (i >= 0) return { id: own.length ? 'buy2' : 'buy', text: same >= 0 ? '再进一件一样的' : own.length ? '再进一件，凑成一对' : '点一下卡片，进一件货架', at: { card: i } };
    }
    if (b.wave === 0) return { id: 'call', text: '货架摆好了，开门迎客', at: { call: true } };
    if (b.wave >= 1 && !getSave().seen.includes('shout') && b.shoutT <= 0 && own.length) {
      const near = own.find((i) => b.guests.some((g) => Math.hypot(g.x - b.def.map.bays[i].x - 1, g.y - b.def.map.bays[i].y - 0.5) < 2.4));
      if (near !== undefined) return { id: 'shout', text: '顾客到跟前了，点货架吆喝，出货猛一阵', at: { bay: near } };
    }
  }
  if (b.fever >= b.feverNeed && !getSave().seen.includes('sale')) return { id: 'sale', text: '大促攒满了，忙不过来就点它', at: { sale: true } };
  return null;
}

export function markSeen(id: string) {
  const { seen } = getSave();
  if (!seen.includes(id)) patchSave({ seen: [...seen, id] });
}
