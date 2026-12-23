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
  const setHelp = useStore((s) => s.setHelp);
  const coins = useRoll(game ? game.coins + live : 0, 350);
  if (!game) return null;
  const stage = stageDef(game.stage || 1);
  const days = totalDays(game);
  const total = game.totalRevenue + live;
  const max = stage.stars[2];
  // 收入越往后涨得越快，进度条按平方根画，前几天也看得见往前走
  const scale = (n: number) => Math.min(100, Math.sqrt(n / max) * 100);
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
        <button className="pill gear" onClick={() => setHelp(true)} aria-label="菜单和玩法">
          <Icon id="menu" />
        </button>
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
          <i style={{ width: `${scale(total)}%` }} />
          {stage.stars.map((n) => (
            <span key={n} style={{ left: `${scale(n)}%` }}>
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
  const toggleSpeed = useStore((s) => s.toggleSpeed);
  const autoCam = useStore((s) => s.autoCam);
  const toggleCam = useStore((s) => s.toggleCam);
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
      <button
        className={autoCam ? 'on' : ''}
        onClick={() => {
          sfx.tap();
          toggleCam();
        }}
        aria-label={autoCam ? '关掉自动镜头' : '打开自动镜头'}
        aria-pressed={autoCam}
      >
        <Icon id="cam" />
        <span>自动{autoCam ? '开' : '关'}</span>
      </button>
      {screen === 'rush' && (
        <button onClick={toggleSpeed} aria-label="切换速度">
          <b>×{speed}</b>
          <span>速度</span>
        </button>
      )}
    </nav>
  );
}

export { yuan, starCount };
