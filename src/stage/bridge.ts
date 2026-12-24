import type { KindId, Tier } from '../game/kinds';
import type { ShopView } from '../three/view';

/** 画面只有一个，界面组件（卡片小图、从卡片往外拖）从这里拿 */
let view: ShopView | null = null;
const waiting = new Set<() => void>();

export function setView(v: ShopView | null) {
  view = v;
  if (v) {
    for (const f of waiting) f();
    waiting.clear();
  }
}

export function getView() {
  return view;
}

export function whenView(fn: () => void): () => void {
  if (view) {
    fn();
    return () => undefined;
  }
  waiting.add(fn);
  return () => waiting.delete(fn);
}

export interface CardDrag {
  offer: number;
  kind: KindId;
  tier: Tier;
}
let onCard: ((c: CardDrag, e: { pointerId: number; clientX: number; clientY: number }) => void) | null = null;
export function setCardHandler(f: typeof onCard) {
  onCard = f;
}
/** 手指按在卡片上：轻点直接进货，往上拖就自己挑地方放 */
export function pressCard(c: CardDrag, e: { pointerId: number; clientX: number; clientY: number }) {
  onCard?.(c, e);
}
