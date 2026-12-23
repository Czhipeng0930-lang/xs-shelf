import { useEffect, useState } from 'react';
import { GOODS_NAME } from '../game/events';
import { RUSH, type Rush } from '../game/rush';
import { useStore } from '../game/store';
import { GoodsIcon } from './Goods';
import { yuan } from './Hud';

/** 营业中每 100 毫秒看一眼进度，足够跟手又不拖画面 */
export function useRushTick(r: Rush | null) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!r) return;
    const id = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(id);
  }, [r]);
}

/** 屏幕四边的光，垫在按钮和面板下面 */
export function EdgeGlow({ r }: { r: Rush }) {
  return <div className={`edge-glow ${r.goldLeft > 0 ? 'gold' : r.combo >= 5 ? 'fire' : r.inPeak ? 'peak' : ''}`} />;
}

/** 推车大客户的购物单：三样货，每样拿到几件 */
export function OrderCard({ r }: { r: Rush }) {
  const o = r.order;
  if (!o || (o.result && r.t - o.result.at > 3)) return null;
  const left = o.lines.reduce((n, l) => n + l.need - l.got, 0);
  return (
    <aside className={`order ${o.result ? (o.result.ok ? 'done' : 'fail') : ''}`} aria-live="polite">
      <b>{o.result ? (o.result.ok ? `大单配齐，多赚 ${yuan(o.result.bonus)}` : '大单没配齐，下次货备足') : left > 0 ? '大客户购物单，别让这几架断货' : '配齐了，等他结账'}</b>
      <div>
        {o.lines.map((l) => (
          <span key={l.shelf} className={l.got >= l.need ? 'ok' : l.miss > 0 ? 'miss' : ''}>
            <GoodsIcon id={l.goods} />
            {GOODS_NAME[l.goods]}
            <i>{l.got >= l.need ? '✓' : `${l.got}/${l.need}`}</i>
          </span>
        ))}
      </div>
    </aside>
  );
}

export function RushPanel({ r }: { r: Rush }) {
  const day = useStore((s) => s.game?.day ?? 1);
  const left = Math.max(0, Math.ceil(RUSH.open - r.t));
  const bonus = Math.round((r.rate - 1) * 100);
  const banner =
    r.goldLeft > 0
      ? { cls: 'gold', text: `金光大促 收入翻倍 ${Math.ceil(r.goldLeft)} 秒` }
      : r.phase === 'closing'
        ? { cls: 'calm', text: '打烊了，等顾客结完账' }
        : r.inPeak
          ? { cls: 'hot', text: `下班高峰 还剩 ${Math.ceil(RUSH.peakTo - r.t)} 秒` }
          : r.t < 4
            ? { cls: 'calm', text: day === 1 ? '货快卖完时，点一下货架补货' : '开门啦' }
            : { cls: 'calm', text: `营业中 还剩 ${left} 秒` };
  return (
    <section className="panel rush" data-inset="bottom">
      <div className={`banner ${banner.cls}`}>{banner.text}</div>
      <div className="time">
        <i style={{ width: `${Math.min(100, (r.t / RUSH.open) * 100)}%` }} />
        <span className="peak" style={{ left: `${(RUSH.peakFrom / RUSH.open) * 100}%`, width: `${((RUSH.peakTo - RUSH.peakFrom) / RUSH.open) * 100}%` }} />
      </div>
      <div className="rush-row">
        <div className={`stock ${r.boxes === 0 ? 'out' : ''}`}>
          <b>备货箱</b>
          <span className="crates">
            {Array.from({ length: r.boxMax }, (_, i) => (
              <i key={i} className={i < r.boxes ? 'on' : i === r.boxes ? 'fill' : ''} style={i === r.boxes ? { ['--k' as string]: `${(r.boxT / RUSH.boxEvery) * 100}%` } : undefined} />
            ))}
          </span>
        </div>
        <div className={`combo ${r.combo >= 5 ? 'hot' : ''}`} key={r.combo}>
          <span>连续补货</span>
          <b>×{r.combo}</b>
          <i>{bonus > 0 ? `收入 +${bonus}%` : '断货就清零'}</i>
        </div>
        <div className="made">
          <span>今天进账</span>
          <b>{yuan(r.earned)}</b>
          <i>目标 {yuan(r.goals.length ? useStore.getState().game!.preview.total : 0)}</i>
        </div>
      </div>
      <div className="tasks">
        {r.goals.map((g) => (
          <span key={g.label} className={g.done ? 'done' : g.kind === 'nolost' && r.lost > g.target ? 'fail' : ''}>
            <em>
              {g.goods && <GoodsIcon id={g.goods} />}
              {g.label}
            </em>
            <b>{g.done ? `完成 +${yuan(g.reward)}` : g.kind === 'nolost' ? `${r.lost}/${g.target}` : `${g.progress}/${g.target}`}</b>
          </span>
        ))}
      </div>
    </section>
  );
}
