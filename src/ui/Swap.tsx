import { useState } from 'react';
import { sfx } from '../audio/sfx';
import type { Battle } from '../game/battle';
import { KINDS, type KindId } from '../game/kinds';
import { patchSave } from '../game/save';
import { deckNow, useStore } from '../game/store';
import { dropFor } from './hints';
import { Icon } from './icons';

/** 换货架的那个按钮：bring 进店，换下谁一开始就定好、说清楚；换完还能反悔。结算页所有劝换的地方都用它 */
export function useSwap(b: Battle, level: number, bring: KindId | null) {
  useStore((s) => s.tick);
  const deck = deckNow(level);
  const pick = () => (bring && !deck.includes(bring) ? dropFor(b, level, bring, deck) : null);
  const [plan, setPlan] = useState(() => ({ bring, out: pick() }));
  if (plan.bring !== bring) setPlan({ bring, out: pick() });
  const { out } = plan;
  const on = !!bring && deck.includes(bring);
  const flip = () => {
    if (!bring || !out) return;
    const [leave, enter] = on ? [bring, out] : [out, bring];
    patchSave({ deck: deck.map((k) => (k === leave ? enter : k)) });
    useStore.setState((s) => ({ tick: s.tick + 1 }));
    if (on) sfx.tap();
    else sfx.place();
  };
  return { deck, on, out, flip, outName: out ? KINDS[out].name : '' };
}

export function SwapButton({ on, flip }: { on: boolean; flip: () => void }) {
  return <button className={`claim ${on ? 'undo' : ''}`} onClick={flip} aria-pressed={on}>{!on && <Icon id="swap" />}{on ? '换回去' : '换上它'}</button>;
}
