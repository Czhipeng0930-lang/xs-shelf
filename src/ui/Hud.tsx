import { RULES, type Battle } from '../game/battle';
import { useStore } from '../game/store';
import { Coin, Icon } from './icons';
import { Heart, useBeat } from './bits';

export function TopBar({ b }: { b: Battle }) {
  useBeat(80);
  const speed = useStore((s) => s.speed);
  const { setPaused, toggleSpeed } = useStore.getState();
  const mode = useStore((s) => s.mode);
  const left = b.guests.length;
  const k = b.phase === 'wave' ? 1 - Math.min(1, left / 10) : 0;
  return (
    <div className="top" data-inset="top">
      <div className="row">
        <button className="pill gear" onClick={() => setPaused(true)} aria-label="暂停"><Icon id="pause" /></button>
        <div className={`pill hearts ${b.hearts <= 2 ? 'low' : ''}`} aria-label={`口碑 ${b.hearts}`}>
          {Array.from({ length: b.heartsMax }, (_, i) => <Heart key={i} on={i < b.hearts} />)}
        </div>
        <div className="pill cash"><Coin /><b>{b.coins}</b></div>
      </div>
      <div className="row sub">
        <div className="wave">
          <b>{b.wave === 0 ? '还没开门' : mode === 'level' ? `第 ${b.wave} / ${b.def.waves} 波` : `第 ${b.wave} 波`}</b>
          {mode === 'level' ? (
            <span className={`pips ${b.def.waves > 9 ? 'many' : ''}`}>{Array.from({ length: b.def.waves }, (_, i) => <i key={i} className={i + 1 < b.wave ? 'done' : i + 1 === b.wave ? 'now' : ''} style={i + 1 === b.wave ? { opacity: 0.55 + 0.45 * k } : undefined} />)}</span>
          ) : <span>{left ? `还有 ${left} 位` : ''}</span>}
        </div>
        {b.wave > 0 && !b.over && (
          <div className={`voice ${b.shoutT <= 0 ? 'on' : ''}`}>
            <u style={{ transform: `scaleX(${1 - b.shoutT / RULES.shoutEvery})` }} />
            <span>{b.shoutT <= 0 ? '点货架吆喝' : '嗓子歇着'}</span>
          </div>
        )}
        <button className={`fast ${speed === 2 ? 'on' : ''}`} onClick={toggleSpeed} aria-label="切换速度">×{speed}</button>
      </div>
    </div>
  );
}

/** 屏幕四边的光：大促泛金，口碑见底泛红 */
export function EdgeGlow({ b }: { b: Battle }) {
  useBeat(120);
  return <div className={`edge-glow ${b.feverT > 0 ? 'gold' : b.hearts <= 2 && !b.over ? 'peak' : ''}`} />;
}
