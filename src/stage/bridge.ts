import type { ShopView } from '../three/view';

/** 画面只有一个，界面组件（卡片缩略图、转视角按钮）从这里拿 */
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
