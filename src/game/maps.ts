import type { Board } from './types';

export interface Pt {
  x: number;
  y: number;
}

export interface Bay {
  /** 货位左上角的格子，占 2×1 */
  x: number;
  y: number;
  /** 要花钱租的货位；0 = 本来就有 */
  rent: number;
}

/** 一张店面图：顾客从后墙进、正门出，沿着通道走 */
export interface ShopMap {
  board: Board;
  /** 通道拐点，格子中心坐标 */
  path: Pt[];
  bays: Bay[];
}

const cache = new Map<string, ShopMap>();

/**
 * 蛇形通道：cols 列货架、rows 排，一排货架夹在两条通道中间。
 * rents 从里到外依次是要租的货位（填货位序号和价钱）。
 */
export function snake(cols: number, rows: number, flip: boolean, rents: [number, number][] = []): ShopMap {
  const key = `${cols}/${rows}/${flip}/${rents.join()}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const W = cols * 2 + 2;
  const H = rows * 2 + 1;
  const path: Pt[] = [];
  let right = flip;
  const L = 0.5;
  const R = W - 0.5;
  path.push({ x: right ? R : L, y: -1.6 });
  for (let r = 0; r <= rows; r++) {
    const y = r * 2 + 0.5;
    path.push({ x: right ? R : L, y });
    if (r === rows) break;
    right = !right;
    path.push({ x: right ? R : L, y });
  }
  // 最后一条通道走到正门再出去
  const doorX = right ? 1 : W - 3;
  path.push({ x: doorX + 1, y: H - 0.5 }, { x: doorX + 1, y: H + 1.1 });
  const bays: Bay[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) bays.push({ x: 1 + c * 2, y: r * 2 + 1, rent: 0 });
  for (const [i, rent] of rents) bays[i].rent = rent;
  const map: ShopMap = { board: { cols: W, rows: H, doorX, doorW: 2, entryX: flip ? W - 1 : 0 }, path, bays };
  cache.set(key, map);
  return map;
}

export function pathLength(path: Pt[]): number {
  let n = 0;
  for (let i = 1; i < path.length; i++) n += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
  return n;
}

/** 沿通道走了 d 格，人在哪儿、朝哪边（弧度，0 = 朝下） */
export function along(path: Pt[], d: number, out: { x: number; y: number; face: number }) {
  let left = Math.max(0, d);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const n = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= n || i === path.length - 1) {
      const k = n > 0 ? Math.min(1, left / n) : 0;
      out.x = a.x + (b.x - a.x) * k;
      out.y = a.y + (b.y - a.y) * k;
      out.face = Math.atan2(b.x - a.x, b.y - a.y);
      return out;
    }
    left -= n;
  }
  return out;
}

export const bayCenter = (b: Bay): Pt => ({ x: b.x + 1, y: b.y + 0.5 });

const corners = new WeakMap<ShopMap, Pt[]>();

/**
 * 放得下一个快递箱的角落：不占货位、离通道至少一格，也不在最靠面板的那一排。
 * 蛇形通道每排货架总有一头不走人，就是那一格。
 */
export function nooks(map: ShopMap): Pt[] {
  const hit = corners.get(map);
  if (hit) return hit;
  const { cols, rows } = map.board;
  const len = pathLength(map.path);
  const p = { x: 0, y: 0, face: 0 };
  const out: Pt[] = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    if (map.bays.some((b) => y === b.y && (x === b.x || x === b.x + 1))) continue;
    let near = 9;
    for (let d = 0; d < len; d += 0.25) {
      along(map.path, d, p);
      near = Math.min(near, Math.hypot(p.x - x - 0.5, p.y - y - 0.5));
    }
    if (near >= 0.95) out.push({ x: x + 0.5, y: y + 0.5 });
  }
  const inner = out.filter((c) => c.y < rows - 2);
  const list = inner.length ? inner : out;
  corners.set(map, list);
  return list;
}

const known = new WeakMap<ShopMap, Map<string, number>>();

/** 这个货位够得着多长的通道：越长越好 */
export function coverage(map: ShopMap, bay: number, range: number): number {
  let seen = known.get(map);
  if (!seen) known.set(map, (seen = new Map()));
  const key = `${bay}/${range}`;
  const hit = seen.get(key);
  if (hit !== undefined) return hit;
  const c = bayCenter(map.bays[bay]);
  const p = { x: 0, y: 0, face: 0 };
  const len = pathLength(map.path);
  let n = 0;
  for (let d = 0; d < len; d += 0.25) {
    along(map.path, d, p);
    if (Math.hypot(p.x - c.x, p.y - c.y) <= range) n += 0.25;
  }
  seen.set(key, n);
  return n;
}
