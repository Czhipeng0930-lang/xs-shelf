import type { Action, GameMode } from './types';

const KEY = 'xs-shelf-3d-v1';

export interface SavedRun {
  mode: GameMode;
  stage: number;
  seed: number;
  actions: Action[];
}

/** 闯关按关存，每日挑战和自由经营各一局 */
export type RunKey = `chapter-${number}` | 'daily' | 'endless';
export function runKey(mode: GameMode, stage: number): RunKey {
  return mode === 'chapter' ? `chapter-${stage}` : mode;
}

export interface SaveData {
  v: 1;
  helpSeen: boolean;
  musicOn: boolean;
  /** 自动镜头；没设过就跟着系统的“减弱动态效果” */
  autoCam: boolean;
  /** 每一关、每种玩法各存一局，互不覆盖 */
  runs: Partial<Record<RunKey, SavedRun>>;
  /** 每一关的最好成绩 */
  best: Record<string, { revenue: number; stars: number }>;
  /** 货架图鉴：摆出来过的「种类:等级」 */
  album: string[];
}

const empty = (): SaveData => ({ v: 1, helpSeen: false, musicOn: true, autoCam: defaultCam(), runs: {}, best: {}, album: [] });

function isRun(r: unknown): r is SavedRun {
  const q = r as SavedRun | null;
  return !!q && typeof q === 'object' && Array.isArray(q.actions) && typeof q.seed === 'number' && typeof q.stage === 'number';
}

function defaultCam() {
  return typeof matchMedia === 'undefined' || !matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function read(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const d = JSON.parse(raw) as Partial<SaveData>;
    if (d.v !== 1) return empty();
    const runs: SaveData['runs'] = {};
    // 第 1、2 版只有一格闯关存档，按里面写的关号搬过来
    for (const r of Object.values((d.runs ?? {}) as Record<string, unknown>)) if (isRun(r)) runs[runKey(r.mode, r.stage)] ??= r;
    return { v: 1, helpSeen: d.helpSeen === true, musicOn: d.musicOn !== false, autoCam: typeof d.autoCam === 'boolean' ? d.autoCam : defaultCam(), runs, best: d.best && typeof d.best === 'object' ? d.best : {}, album: Array.isArray(d.album) ? [...new Set(d.album.filter((x) => typeof x === 'string'))] : [] };
  } catch {
    return empty();
  }
}

let cache: SaveData | null = null;

/** 当前存档。始终是最新的一份，不会停在打开网页那一刻 */
export function getSave(): SaveData {
  cache ??= read();
  return cache;
}

function write() {
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    // 无痕模式等写不进去时，本次打开期间仍然有效
  }
}

/** 只改传进来的字段；菜单里开关音乐、看别人的店都不会碰到自己的进度 */
export function patchSave(p: Partial<Pick<SaveData, 'helpSeen' | 'musicOn' | 'autoCam'>>) {
  cache = { ...getSave(), ...p };
  write();
}

export function saveRun(run: SavedRun) {
  const s = getSave();
  cache = { ...s, runs: { ...s.runs, [runKey(run.mode, run.stage)]: run } };
  write();
}

export function saveBest(key: string, revenue: number, stars: number) {
  const s = getSave();
  const old = s.best[key];
  if (old && old.revenue >= revenue && old.stars >= stars) return;
  cache = { ...s, best: { ...s.best, [key]: { revenue: Math.max(revenue, old?.revenue ?? 0), stars: Math.max(stars, old?.stars ?? 0) } } };
  write();
}

/** 记下新见到的货架，返回这次多了几张 */
export function saveAlbum(keys: string[]): number {
  const s = getSave();
  const album = [...new Set([...s.album, ...keys])];
  const more = album.length - s.album.length;
  if (more > 0) {
    cache = { ...s, album };
    write();
  }
  return more;
}

/** 测试用：重新从本地存储读 */
export function reloadSave() {
  cache = null;
}
