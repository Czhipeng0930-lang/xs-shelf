import { useEffect, useState } from 'react';
import { sfx } from '../audio/sfx';
import { QUEST_SLOTS, questHave, questsNow, questText, type Quest } from '../game/quests';
import { useStore } from '../game/store';
import { Icon } from './icons';

const full = (q: Quest) => questHave(q) >= q.need;

/** 领奖：响一声、震一下，数字从格子上飘起来，格子换成下一个目标 */
function useClaim() {
  const [won, setWon] = useState<{ slot: number; n: number; id: number } | null>(null);
  useEffect(() => {
    if (!won) return;
    const t = setTimeout(() => setWon(null), 1100);
    return () => clearTimeout(t);
  }, [won]);
  const claim = (slot: number) => {
    const n = useStore.getState().claim(slot);
    if (!n) return;
    sfx.coin(true);
    sfx.star(2);
    navigator.vibrate?.(25);
    setWon((w) => ({ slot, n, id: (w?.id ?? 0) + 1 }));
  };
  return { won, claim };
}

function Meter({ q }: { q: Quest }) {
  const have = questHave(q);
  return (
    <span className="meter">
      <u style={{ transform: `scaleX(${have / q.need})` }} />
      <i>{q.need > 999 ? `${Math.floor((have / q.need) * 100)}%` : `${have}/${q.need}`}</i>
    </span>
  );
}

/** 首页三个目标并排：再打一局、再打几局、慢慢攒，进度一眼看完 */
export function Goals() {
  useStore((s) => s.tick);
  const { won, claim } = useClaim();
  return (
    <div className="goals">
      {questsNow().map((q, i) => {
        const { reward } = QUEST_SLOTS[i];
        const flash = won?.slot === i && <span className="won" key={won.id}>+{won.n} 券</span>;
        return full(q) ? (
          <button key={`${i}${q.stat}${q.need}`} className="goal ready" onClick={() => claim(i)}>
            <span>{questText(q)}</span>
            <b><Icon id="ticket" />领 {reward} 张</b>
            {flash}
          </button>
        ) : (
          <div key={`${i}${q.stat}${q.need}`} className="goal">
            <span>{questText(q)}</span>
            <div><Meter q={q} /><em><Icon id="ticket" />{reward}</em></div>
            {flash}
          </div>
        );
      })}
    </div>
  );
}

/** 结算页只放一条：能领的先给领，没有就亮最接近的那个 */
export function NearGoal() {
  useStore((s) => s.tick);
  const { won, claim } = useClaim();
  const all = questsNow();
  const at = all.map((q, i) => ({ q, i, k: questHave(q) / q.need })).sort((a, b) => b.k - a.k)[0];
  const { reward } = QUEST_SLOTS[at.i];
  return (
    <div className={`near ${at.k >= 1 ? 'ready' : ''}`} key={`${at.i}${at.q.stat}${at.q.need}`}>
      <span>{questText(at.q)}</span>
      {at.k >= 1 ? <button className="claim" onClick={() => claim(at.i)}><Icon id="ticket" />领 {reward} 张</button> : <><Meter q={at.q} /><em><Icon id="ticket" />{reward}</em></>}
      {won && <span className="won" key={won.id}>+{won.n} 券</span>}
    </div>
  );
}
