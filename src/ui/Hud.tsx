import { useEffect, useState } from 'react';
import { starCount, totalDays } from '../game/engine';
import { nextTier, tierOf } from '../game/progress';
import { stageDef } from '../game/stages';
import { useStore } from '../game/store';
import { getView } from '../stage/bridge';
import { sfx } from '../audio/sfx';
import { snap } from './Photo';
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

/** 顶部：店名、钱，下面是七天进度和三颗星；自由经营换成离下次扩店还差多少 */
export function TopBar({ live }: { live: number }) {
  const game = useStore((s) => s.game);
  const setHelp = useStore((s) => s.setHelp);
  const coins = useRoll(game ? game.coins + live : 0, 350);
  if (!game) return null;
  const free = game.stage === 0;
  const stage = stageDef(game.stage || 1);
  const tier = tierOf(game.storeLevel);
  const up = nextTier(game.storeLevel);
  const days = totalDays(game);
  const total = game.totalRevenue + live;
  const marks: number[] = free ? (up ? [up.need] : []) : stage.stars;
  const from = free ? tier.need : 0;
  const max = marks[marks.length - 1] ?? 1;
  // 收入越往后涨得越快，进度条按平方根画，前几天也看得见往前走
  const scale = (n: number) => (marks.length ? Math.min(100, Math.sqrt(Math.max(0, n - from) / (max - from)) * 100) : 100);
  const next = marks.find((n) => total < n);
  const sum = next ? `${yuan(total)} / ${yuan(next)}` : free ? (up ? `${yuan(total)} 明天扩店` : `累计 ${yuan(total)}`) : `${yuan(total)} 三星达成`;
  return (
    <header className="top" data-inset="top">
      <div className="row">
        <div className="pill who">
          <Face />
          <span>
            <b>{free ? tier.name : stage.name}</b>
            <i>{game.mode === 'daily' ? '每日挑战' : free ? '自由经营' : `第 ${stage.id} 关`}</i>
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
          <b>第 {free ? game.day : Math.min(game.day, days)} 天</b>
          {free ? (
            up && <span className="aim">下一家：{up.name}</span>
          ) : (
            <span className="dots">
              {Array.from({ length: days }, (_, i) => (
                <i key={i} className={i + 1 < game.day || game.finished ? 'done' : i + 1 === game.day ? 'now' : ''} />
              ))}
            </span>
          )}
          <span className="sum">{sum}</span>
        </div>
        <div className="bar">
          <i style={{ width: `${scale(total)}%` }} />
          {!free &&
            marks.map((n) => (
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
      <button onClick={snap} aria-label="给店拍张照">
        <Icon id="photo" />
        <span>拍照</span>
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
