import type { Phase } from '../game/battle';

/** 手指动了多少像素，东西就跟着抬起来（只是看着动，还不算换位） */
export const SLOP = 9;
/** 总共没挪出这么远，一律算点一下 */
export const TAP_PX = 24;
/** 很快的一下，手抖得大一点也还是点 */
export const TAP_MS = 250;
export const FLICK_PX = 48;
/** 手指离硬币这么近，就是想捡它 */
export const COIN_PX = 18;
/** 厂家刚来的这一会儿不收点击，免得正在点的货架被白白升掉 */
export const GIFT_GUARD = 400;

/** 快递箱自己有多大（离箱子中心多少像素）；外面再放宽到多大，手指粗也点得中 */
export const BOX_PX = 19;
export const BOX_REACH = 30;

/** 点中快递箱了吗：点在箱子身上一定算；边上放宽的那一圈，真点在货架身上就还给货架 */
export function parcelHit(gap: number, shelf: boolean): boolean {
  return gap <= BOX_PX || (!shelf && gap <= BOX_REACH);
}

/** 按下去抓到的是什么：一件货架、一块没租的货位、快递箱、还是地板（扫小费） */
export type Grab = 'shelf' | 'pad' | 'sweep' | 'parcel';

export function grabOf(p: { shelf: boolean; locked: boolean; coin: number; gift: boolean }): Exclude<Grab, 'parcel'> {
  // 厂家来的时候地上捡不了钱，只管点货架
  if (!p.gift && p.coin <= COIN_PX) return 'sweep';
  return p.shelf ? 'shelf' : p.locked ? 'pad' : 'sweep';
}

/** far 是离按下的地方最远到过多少像素 */
export function isTap(ms: number, far: number): boolean {
  return far <= TAP_PX || (ms < TAP_MS && far <= FLICK_PX);
}

/** 拖着的东西现在算在哪个货位上：没走远之前一直算原来那格 */
export function overOf(far: number, from: number | null, near: number | null): number | null {
  return far <= TAP_PX ? from : near;
}

/** 摆货和营业随时能互相切换，操作不受影响；其他阶段各是各的 */
const gate = (p: Phase) => (p === 'ready' || p === 'wave' ? 'open' : p);

/** 按下和松手之间换了阶段（比如厂家来了、该挑本事了），这一下就不作数 */
export function stale(before: Phase, now: Phase, giftAge: number): boolean {
  return gate(before) !== gate(now) || (now === 'gift' && giftAge < GIFT_GUARD);
}

/** 手指划得快，两次事件隔得远：中间补上几个点，一份小费都不漏 */
export function between(a: { x: number; y: number }, b: { x: number; y: number }, gap: number): { x: number; y: number }[] {
  const n = Math.max(1, Math.min(40, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / gap)));
  return Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * (i + 1)) / n, y: a.y + ((b.y - a.y) * (i + 1)) / n }));
}
