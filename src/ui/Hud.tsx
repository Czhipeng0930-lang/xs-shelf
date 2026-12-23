import { useEffect, useState } from 'react';
import { starCount, totalDays } from '../game/engine';
import { stageDef } from '../game/stages';
import { useStore } from '../game/store';
import { getView } from '../stage/bridge';
import { sfx } from '../audio/sfx';
import { Coin, Face, Icon, Star } from './icons';

const yuan = (n: number) => `¥${Math.round(n).toLocaleString('zh-CN')}`;

/** 数字滚动到位 */
export function useRoll(to: number, ms = 500) {
  const [v, setV] = useState(to);
  useEffect(() => {
    let raf = 0;
    let from: number | null = null;
    let t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const k = Math.min(1, (t - t0) / ms);
      setV((old) => {
        from ??= old;
        return Math.round(from + (to - from) * (1 - (1 - k) ** 3));
      });
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

/** 顶部：店名、钱、七天进度和三颗星 */
export function TopBar({ live }: { live: number }) {
  const game = useStore((s) => s.game);
  const coins = useRoll(game ? game.coins + live : 0, 350);
  if (!game) return null;
  const stage = stageDef(game.stage || 1);
  const days = totalDays(game);
  const total = game.totalRevenue + live;
  const max = stage.stars[2];
  const pct = Math.min(100, (total / max) * 100);
  const next = stage.stars.find((n) => total < n);
  return (
    <header className="top" data-inset="top">
      <div className="row">
        <div className="pill who">
          <Face />
          <span>
            <b>{stage.name}</b>
            <i>{game.mode === 'daily' ? '每日挑战' : `第 ${stage.id} 关`}</i>
          </span>
        </div>
        <div className="pill cash">
          <Coin />
          <b>{coins.toLocaleString('zh-CN')}</b>
        </div>
      </div>
      <div className="goal">
        <div className="goal-line">
          <b>第 {Math.min(game.day, days)} 天</b>
          <span className="dots">
            {Array.from({ length: days }, (_, i) => (
              <i key={i} className={i + 1 < game.day || game.finished ? 'done' : i + 1 === game.day ? 'now' : ''} />
            ))}
          </span>
          <span className="sum">{next ? `${yuan(total)} / ${yuan(next)}` : `${yuan(total)} 三星达成`}</span>
        </div>
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
          {stage.stars.map((n) => (
            <span key={n} style={{ left: `${(n / max) * 100}%` }}>
              <Star on={total >= n} />
            </span>
          ))}
        </div>
      </div>
    </header>
  );
}

export function SideTools() {
  const screen = useStore((s) => s.screen);
  const speed = useStore((s) => s.speed);
  const musicOn = useStore((s) => s.musicOn);
  const toggleSpeed = useStore((s) => s.toggleSpeed);
  const toggleMusic = useStore((s) => s.toggleMusic);
  const setHelp = useStore((s) => s.setHelp);
  const toMenu = useStore((s) => s.toMenu);
  return (
    <nav className="tools">
      <button
        onClick={() => {
          sfx.tap();
          getView()?.turn();
        }}
        aria-label="转视角"
      >
        <Icon id="turn" />
        <span>转视角</span>
      </button>
      {screen === 'rush' ? (
        <button onClick={toggleSpeed} aria-label="切换速度">
          <b>×{speed}</b>
          <span>速度</span>
        </button>
      ) : (
        <button onClick={toMenu} aria-label="回首页">
          <Icon id="home" />
          <span>首页</span>
        </button>
      )}
      <button onClick={toggleMusic} aria-label="声音开关">
        <Icon id={musicOn ? 'sound' : 'mute'} />
        <span>声音</span>
      </button>
      <button onClick={() => setHelp(true)} aria-label="玩法">
        <b>?</b>
        <span>玩法</span>
      </button>
    </nav>
  );
}

export { yuan, starCount };
