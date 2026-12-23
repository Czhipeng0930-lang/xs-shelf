import { create } from 'zustand';
import { FIXTURES, footprint } from './catalog';
import {
  GIFT_ID,
  canAfford,
  canOpen,
  canUpgrade,
  checkoutCount,
  moveFixture,
  newGame,
  openStore as engineOpen,
  pickPromo,
  place,
  placeContext,
  removeFixture,
  replay,
  reroll,
  starCount,
  totalDays,
  upgradeFixture,
  type GameState,
} from './engine';
import { collect } from './album';
import { canPlace, flushWall, snapToWall } from './grid';
import { getSave, patchSave, saveBest, saveRun, type RunKey, type SavedRun } from './persistence';
import { dailySeed } from './rng';
import { Rush, type DayGoal } from './rush';
import type { SharePayload } from './share';
import { STAGES, stageOpen } from './stages';
import type { Dir, FixtureTypeId, GameMode, Level, PromoId, Rot } from './types';

/** visit = 逛别人分享的店，只看不改，也不碰自己的存档 */
export type Screen = 'menu' | 'prep' | 'rush' | 'report' | 'finish' | 'visit';

/** 收银台常驻槽位的 uid */
export const CHECKOUT_UID = 0;

export interface CardRef {
  uid: number;
  typeId: FixtureTypeId;
  level: Level;
  variant: number;
}

/** 棋盘上正在确认的操作 */
export type Draft = { kind: 'place'; uid: number; x: number; y: number } | { kind: 'move'; id: string; x: number; y: number };

export interface RushResult {
  revenue: number;
  expected: number;
  served: number;
  lost: number;
  lostValue: number;
  bestCombo: number;
  restocks: number;
  saves: number;
  goals: DayGoal[];
  /** 推车大客户：有没有配齐、一共多赚多少；没来是 null */
  order: { ok: boolean; bonus: number } | null;
  bonus: number;
}

interface Store {
  screen: Screen;
  game: GameState | null;
  /** 正在营业的那一段；画面和音效直接读它 */
  rush: Rush | null;
  result: RushResult | null;
  selectedUid: number | null;
  selectedId: string | null;
  draft: Draft | null;
  rot: Rot;
  /** 玩家手动转过；只在同一面墙上保持 */
  rotPinned: boolean;
  pinnedWall: Dir | null;
  helpOpen: boolean;
  musicOn: boolean;
  /** 镜头自己跟着跑 */
  autoCam: boolean;
  speed: 1 | 2;
  toast: string | null;
  /** 图鉴刚集够一档，弹一下 */
  decorNews: string | null;
  albumOpen: boolean;
  photo: string | null;
  setAlbum: (open: boolean) => void;
  setPhoto: (src: string | null) => void;
  seenDecor: () => void;

  /** 首页背后摆哪一关的样板店 */
  menuStage: number;
  setMenuStage: (stage: number) => void;
  startGame: (mode: GameMode, stage?: number, seed?: number) => void;
  resume: (key: RunKey) => boolean;
  /** 去某一关：有没做完的就接着做，没有才新开，免得把进度盖掉 */
  goStage: (stage: number) => void;
  visit: (p: SharePayload) => void;
  pickCard: (uid: number) => void;
  rotate: () => void;
  moveDraftTo: (x: number, y: number) => void;
  /** 相对拖动：保持手指抓住的位置 */
  setDraftOrigin: (x: number, y: number) => void;
  beginMove: (id: string) => void;
  confirmDraft: () => boolean;
  cancelDraft: () => void;
  selectFixture: (id: string | null) => void;
  upgradeSelected: () => boolean;
  removeSelected: () => void;
  rerollHand: () => void;
  pick: (promo: PromoId) => void;
  startRush: () => boolean;
  finishRush: () => void;
  nextDay: () => void;
  toMenu: () => void;
  setHelp: (open: boolean) => void;
  toggleMusic: () => void;
  toggleSpeed: () => void;
  toggleCam: () => void;
  showToast: (msg: string) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

/** 最好成绩记在哪一格：闯关按关，每日按期，自由经营一格 */
export function bestKey(g: Pick<GameState, 'mode' | 'stage' | 'seed'>): string {
  return g.mode === 'chapter' ? `chapter-${g.stage}` : g.mode === 'daily' ? `daily-${g.seed}` : 'endless';
}

export function starsOf(stage: number): number {
  return getSave().best[`chapter-${stage}`]?.stars ?? 0;
}

/** 存着的这局做到第几天；做完了，或不是这个种子的（隔天的每日挑战），算 0 */
export function liveDay(run: SavedRun | undefined, seed?: number): number {
  if (!run || (seed !== undefined && run.seed !== seed)) return 0;
  const day = run.actions.filter((a) => a.kind === 'open').length + 1;
  const last = totalDays(run);
  return last > 0 && day > last ? 0 : day;
}

/** 这一关能不能进。试玩页会先设 __openAll，四关直接都能看，正式网站不设 */
export function canEnter(stage: number): boolean {
  return '__openAll' in globalThis || stageOpen(stage, starsOf);
}

/** 已经解锁的最后一关 */
export function furthestStage(): number {
  let n = 1;
  while (n < STAGES.length && stageOpen(n + 1, starsOf)) n++;
  return n;
}

function persist(g: GameState | null) {
  if (!g) return;
  saveRun({ mode: g.mode, stage: g.stage, seed: g.seed, actions: g.actions });
  const won = collect(g.placements);
  if (won) useStore.setState({ decorNews: won });
}

/** 当前选中的卡（收银台走常驻槽位） */
export function selectedCard(s: Pick<Store, 'game' | 'selectedUid'>): CardRef | null {
  const g = s.game;
  if (!g || s.selectedUid === null) return null;
  if (s.selectedUid === CHECKOUT_UID) return { uid: CHECKOUT_UID, typeId: 'checkout', level: 1, variant: 0 };
  return g.hand.find((h) => h.uid === s.selectedUid) ?? null;
}

function draftItem(s: Pick<Store, 'game' | 'draft' | 'selectedUid'>) {
  const g = s.game;
  const d = s.draft;
  if (!g || !d) return null;
  if (d.kind === 'place') return selectedCard(s);
  return g.placements.find((p) => p.id === d.id) ?? null;
}

export interface DraftPreview {
  kind: Draft['kind'];
  typeId: FixtureTypeId;
  level: Level;
  variant: number;
  x: number;
  y: number;
  rot: Rot;
  ok: boolean;
  reason: string | null;
  /** 放在这里，预估营业额变化多少 */
  gain: number;
  /** 这个位置吃到的加成，讲给玩家听 */
  tags: { label: string; value: number }[];
}

/** 草稿对应的货架形状、合法性和收益 */
export function draftPreview(s: Pick<Store, 'game' | 'draft' | 'rot' | 'selectedUid'>): DraftPreview | null {
  const g = s.game;
  const d = s.draft;
  const item = draftItem(s);
  if (!g || !d || !item) return null;
  const base = { kind: d.kind, typeId: item.typeId, level: item.level, variant: item.variant, x: d.x, y: d.y, rot: s.rot };
  const ignore = d.kind === 'move' ? g.placements.findIndex((p) => p.id === d.id) : -1;
  const check = canPlace(placeContext(g), { typeId: item.typeId, x: d.x, y: d.y, rot: s.rot }, ignore);
  if (!check.ok) return { ...base, ok: false, reason: check.reason ?? '这里放不了', gain: 0, tags: [] };
  if (d.kind === 'place') {
    const afford = canAfford(g, item.typeId, item.level);
    if (!afford.ok) return { ...base, ok: false, reason: afford.reason ?? '现在放不了', gain: 0, tags: [] };
  }
  const next = d.kind === 'place' ? place(g, item.typeId, item.level, d.x, d.y, s.rot) : moveFixture(g, d.id, d.x, d.y, s.rot);
  if (!next) return { ...base, ok: false, reason: '这里放不了', gain: 0, tags: [] };
  const id = d.kind === 'place' ? next.placements[next.placements.length - 1].id : d.id;
  const rev = next.preview.fixtures.find((f) => f.id === id);
  return { ...base, ok: true, reason: null, gain: next.lastGain, tags: (rev?.bonuses ?? []).filter((b) => b.value !== 1) };
}

/** 把点到的格子换算成货架左上角，让手指落点大致居中 */
function anchor(typeId: FixtureTypeId, rot: Rot, x: number, y: number) {
  const fp = footprint(typeId, rot);
  return { x: x - Math.floor((fp.w - 1) / 2), y: y - Math.floor((fp.h - 1) / 2) };
}

function orient(s: Pick<Store, 'game' | 'rot' | 'rotPinned' | 'pinnedWall'>, typeId: FixtureTypeId, x: number, y: number) {
  const g = s.game!;
  const snap = snapToWall(g.board, typeId, x, y, s.rot);
  if (snap.snapped && !(s.rotPinned && s.pinnedWall === snap.wall)) {
    return { x: snap.x, y: snap.y, rot: snap.rot, rotPinned: false, pinnedWall: null as Dir | null };
  }
  const a = anchor(typeId, s.rot, x, y);
  const fp = footprint(typeId, s.rot);
  return {
    x: Math.max(0, Math.min(g.board.cols - fp.w, a.x)),
    y: Math.max(0, Math.min(g.board.rows - fp.h, a.y)),
    rot: s.rot,
    rotPinned: snap.snapped ? s.rotPinned : false,
    pinnedWall: snap.snapped ? s.pinnedWall : null,
  };
}

/**
 * 选卡后先给一个说得过去的落点：隔几格看一处，挑其中收益最好的。
 * 故意不找全场最优，留给玩家自己拖。
 */
export function suggestSpot(g: GameState, card: CardRef): { x: number; y: number; rot: Rot } | null {
  const ctx = placeContext(g);
  const spots: { x: number; y: number; rot: Rot }[] = [];
  const { cols, rows } = g.board;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const snap = snapToWall(g.board, card.typeId, x, y, 0);
    const rot = snap.snapped ? snap.rot : 0;
    if (canPlace(ctx, { typeId: card.typeId, x: snap.x, y: snap.y, rot }).ok) spots.push({ x: snap.x, y: snap.y, rot });
  }
  if (card.typeId === 'checkout') {
    // 收银台放门边、背靠下面的墙，正面朝店里
    const y = rows - 1;
    for (const x of [cols - 2, 0]) if (canPlace(ctx, { typeId: 'checkout', x, y, rot: 2 }).ok) return { x, y, rot: 2 };
  }
  if (spots.length === 0) {
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (const rot of [0, 1] as Rot[]) {
      if (canPlace(ctx, { typeId: card.typeId, x, y, rot }).ok) return { x, y, rot };
    }
    return null;
  }
  let best = spots[0];
  let gain = -Infinity;
  const look = (sp: { x: number; y: number; rot: Rot }) => {
    const next = place(g, card.typeId, card.level, sp.x, sp.y, sp.rot);
    // 别建议把别人的路堵死的位置
    const v = next ? next.lastGain - (next.preview.wastedCells - g.preview.wastedCells) * 20 : -Infinity;
    if (v > gain) {
      gain = v;
      best = sp;
    }
  };
  const step = Math.max(1, Math.floor(spots.length / 7));
  for (let i = card.uid % step; i < spots.length; i += step) look(spots[i]);
  if (gain <= 0) {
    // 店里挤的时候那几处可能全是赔钱的：两个朝向都找，找到能多赚的就停
    const more: typeof spots = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) for (const rot of [0, 1] as Rot[]) {
      if (canPlace(ctx, { typeId: card.typeId, x, y, rot }).ok) more.push({ x, y, rot });
    }
    const skip = more.length % 7 === 0 ? 11 : 7;
    for (let i = 0; i < Math.min(more.length, 90) && gain <= 0; i++) look(more[(i * skip + card.uid) % more.length]);
  }
  return best;
}

const CLEAN = { selectedUid: null, selectedId: null, draft: null, rot: 0 as Rot, rotPinned: false, pinnedWall: null, rush: null, result: null };

export const useStore = create<Store>((set, get) => ({
  screen: 'menu',
  game: null,
  ...CLEAN,
  helpOpen: false,
  musicOn: getSave().musicOn,
  autoCam: getSave().autoCam,
  speed: 1,
  toast: null,
  decorNews: null,
  albumOpen: false,
  photo: null,
  menuStage: furthestStage(),

  setMenuStage(menuStage) {
    set({ menuStage });
  },

  startGame(mode, stage, seed) {
    const s = seed ?? (mode === 'daily' ? dailySeed() : (Math.random() * 0xffffffff) >>> 0);
    const game = newGame(mode, s, mode === 'chapter' ? stage : undefined);
    set({ ...CLEAN, game, screen: 'prep' });
    persist(game);
  },

  resume(key) {
    const cur = getSave().runs[key];
    if (!cur) return false;
    const game = replay(cur.mode, cur.seed, cur.actions, cur.stage);
    collect(game.placements);
    set({ ...CLEAN, game, screen: game.finished ? 'finish' : 'prep' });
    return true;
  },

  goStage(stage) {
    if (liveDay(getSave().runs[`chapter-${stage}`]) > 0) get().resume(`chapter-${stage}`);
    else get().startGame('chapter', stage);
  },

  visit(p) {
    set({ ...CLEAN, game: replay(p.mode, p.seed, p.actions, p.stage), screen: 'visit' });
  },

  pickCard(uid) {
    const s = get();
    const g = s.game;
    if (!g || s.screen !== 'prep') return;
    const card = selectedCard({ game: g, selectedUid: uid });
    if (!card) return;
    const afford = canAfford(g, card.typeId, card.level);
    if (!afford.ok) {
      s.showToast(afford.reason ?? '现在放不了');
      return;
    }
    const spot = suggestSpot(g, card);
    if (!spot) {
      s.showToast('店里塞不下了，升级货架或拆掉一件');
      return;
    }
    set({ selectedUid: uid, selectedId: null, draft: { kind: 'place', uid, x: spot.x, y: spot.y }, rot: spot.rot, rotPinned: false, pinnedWall: null });
    const pv = draftPreview(get());
    if (card.typeId !== 'checkout' && pv?.ok && pv.gain <= 0) s.showToast('店里有点挤，拖开试试，或者去升级货架');
  },

  rotate() {
    set((s) => {
      const rot = ((s.rot + 1) % 4) as Rot;
      const item = draftItem(s);
      const d = s.draft;
      if (!s.game || !d || !item) return { rot };
      const pinnedWall = flushWall(s.game.board, { typeId: item.typeId, x: d.x, y: d.y, rot: s.rot });
      const fp = footprint(item.typeId, s.rot);
      const a = anchor(item.typeId, rot, d.x + Math.floor((fp.w - 1) / 2), d.y + Math.floor((fp.h - 1) / 2));
      const f2 = footprint(item.typeId, rot);
      const x = Math.max(0, Math.min(s.game.board.cols - f2.w, a.x));
      const y = Math.max(0, Math.min(s.game.board.rows - f2.h, a.y));
      return { rot, rotPinned: true, pinnedWall, draft: { ...d, x, y } };
    });
  },

  moveDraftTo(x, y) {
    const s = get();
    const d = s.draft;
    const item = draftItem(s);
    if (!d || !s.game || !item) return;
    const o = orient(s, item.typeId, x, y);
    if (o.x === d.x && o.y === d.y && o.rot === s.rot) return;
    set({ draft: { ...d, x: o.x, y: o.y }, rot: o.rot, rotPinned: o.rotPinned, pinnedWall: o.pinnedWall });
  },

  setDraftOrigin(x, y) {
    const item = draftItem(get());
    if (!item) return;
    const fp = footprint(item.typeId, get().rot);
    get().moveDraftTo(x + Math.floor((fp.w - 1) / 2), y + Math.floor((fp.h - 1) / 2));
  },

  beginMove(id) {
    const g = get().game;
    if (!g || g.promoOffer || get().screen !== 'prep') return;
    const p = g.placements.find((q) => q.id === id);
    if (p) set({ draft: { kind: 'move', id, x: p.x, y: p.y }, rot: p.rot, rotPinned: true, pinnedWall: flushWall(g.board, p), selectedId: null, selectedUid: null });
  },

  confirmDraft() {
    const s = get();
    const g = s.game;
    const d = s.draft;
    const pv = draftPreview(s);
    if (!g || !d || !pv) return false;
    if (!pv.ok) {
      s.showToast(pv.reason ?? '这里放不了');
      return false;
    }
    const next = d.kind === 'place' ? place(g, pv.typeId, pv.level, pv.x, pv.y, s.rot) : moveFixture(g, d.id, pv.x, pv.y, s.rot);
    if (!next) return false;
    set({ game: next, draft: null, selectedUid: null, selectedId: null });
    persist(next);
    return true;
  },

  cancelDraft() {
    set({ draft: null, selectedUid: null });
  },

  selectFixture(id) {
    set({ selectedId: id, draft: null, selectedUid: null });
  },

  upgradeSelected() {
    const s = get();
    const g = s.game;
    if (!g || !s.selectedId) return false;
    const next = upgradeFixture(g, s.selectedId);
    if (!next) {
      s.showToast(canUpgrade(g, s.selectedId).reason ?? '现在升不了');
      return false;
    }
    set({ game: next });
    persist(next);
    return true;
  },

  removeSelected() {
    const s = get();
    const g = s.game;
    if (!g || !s.selectedId) return;
    const p = g.placements.find((q) => q.id === s.selectedId);
    const next = removeFixture(g, s.selectedId);
    if (!next || !p) return;
    if (p.typeId !== 'checkout') s.showToast(p.id === GIFT_ID ? '送的货架拆掉了，不退钱' : `${FIXTURES[p.typeId].name}已拆，退回 ¥${next.coins - g.coins}`);
    set({ game: next, selectedId: null, draft: null, selectedUid: null });
    persist(next);
  },

  rerollHand() {
    const g = get().game;
    const next = g && reroll(g);
    if (!next) {
      get().showToast('今天的换一批用完了');
      return;
    }
    set({ game: next, selectedUid: null, draft: null });
    persist(next);
  },

  pick(promo) {
    const g = get().game;
    const next = g && pickPromo(g, promo);
    if (!next) return;
    set({ game: next });
    persist(next);
  },

  startRush() {
    const s = get();
    const g = s.game;
    if (!g) return false;
    const check = canOpen(g);
    if (!check.ok) {
      s.showToast(check.reason ?? '还不能开业');
      if (checkoutCount(g) === 0) s.pickCard(CHECKOUT_UID);
      return false;
    }
    if (g.placements.length === checkoutCount(g) && g.hand.some((c) => canAfford(g, c.typeId, c.level).ok)) {
      s.showToast('店里还没有货架，先摆一两件');
      return false;
    }
    set({ rush: new Rush(g), screen: 'rush', draft: null, selectedId: null, selectedUid: null });
    return true;
  },

  finishRush() {
    const { rush: r, game: g } = get();
    if (!r || !g) return;
    const next = engineOpen(g, r.result);
    if (!next) return;
    const report = next.lastReport!;
    set({
      game: next,
      screen: 'report',
      result: {
        revenue: report.revenue,
        expected: report.expected,
        served: r.served,
        lost: r.lost,
        lostValue: Math.round(r.lostValue),
        bestCombo: r.bestCombo,
        restocks: r.restocks,
        saves: r.saves,
        goals: r.goals,
        order: r.orders.length ? { ok: r.orders.some((o) => o.result?.ok), bonus: r.orders.reduce((a, o) => a + (o.result?.bonus ?? 0), 0) } : null,
        bonus: r.goals.reduce((a, q) => a + (q.done ? q.reward : 0), 0),
      },
    });
    persist(next);
    saveBest(bestKey(next), next.totalRevenue, next.finished ? starCount(next) : 0);
  },

  nextDay() {
    const g = get().game;
    set({ ...CLEAN, screen: g?.finished ? 'finish' : 'prep' });
  },

  toMenu() {
    const { game, screen } = get();
    const own = screen === 'visit' ? null : game;
    set({ ...CLEAN, screen: 'menu', helpOpen: false, game: own, menuStage: !own ? furthestStage() : own.stage || 1 });
  },

  setAlbum(albumOpen) {
    set({ albumOpen });
  },

  setPhoto(photo) {
    set({ photo });
  },

  seenDecor() {
    set({ decorNews: null });
  },

  setHelp(open) {
    if (!open) patchSave({ helpSeen: true });
    set({ helpOpen: open });
  },

  toggleMusic() {
    const musicOn = !get().musicOn;
    set({ musicOn });
    patchSave({ musicOn });
  },

  toggleCam() {
    const autoCam = !get().autoCam;
    set({ autoCam });
    patchSave({ autoCam });
    get().showToast(autoCam ? '镜头会自己跟着跑，手指一拖就停' : '镜头不再自己动，双指可以缩放');
  },

  toggleSpeed() {
    set((s) => ({ speed: s.speed === 1 ? 2 : 1 }));
  },

  showToast(msg) {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: msg });
    toastTimer = setTimeout(() => {
      set({ toast: null });
      toastTimer = null;
    }, 2000);
  },
}));
