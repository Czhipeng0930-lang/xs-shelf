import { useEffect, useState, useSyncExternalStore } from 'react';
import type { Battle } from '../game/battle';
import { orderText, rewardText, type Order } from '../game/orders';
import { coachOf, newcomerOf, orderOpen, useStore } from '../game/store';
import { markSeen } from '../game/coach';
import { getSave } from '../game/save';
import { twistIn } from './coming';
import { Coin, Crown, Icon } from './icons';
import { Heart, useBeat } from './bits';

export function TopBar({ b }: { b: Battle }) {
  useBeat(80);
  const speed = useStore((s) => s.speed);
  const { setPaused, toggleSpeed } = useStore.getState();
  const mode = useStore((s) => s.mode);
  const level = useStore((s) => s.level);
  const left = b.guests.length;
  const twist = twistIn(b);
  const no = b.wave === 0 ? '还没开门' : mode === 'level' ? `${b.wave}/${b.def.waves} 波` : `第 ${b.wave} 波`;
  // 同一时刻只有一句话在教人：介绍新顾客和小提示都没话说了，才挂小单
  const coach = coachOf(b, level, mode);
  const quiet = !coach && !newcomerOf(b, level, mode) && !b.halted;
  const { seen } = getSave();
  // 第 1 关不提吆喝；教到了、会了，牌子才挂出来
  const shouts = seen.includes('shout');
  const voice = shouts || mode !== 'level' || level > 6 || coach?.id === 'shout';
  return (
    <div className="top" data-inset="top">
      <div className="row">
        <button className="pill gear" onClick={() => setPaused(true)} aria-label="暂停"><Icon id="pause" /></button>
        <div className={`pill hearts ${b.hearts <= 2 ? 'low' : ''}`} aria-label={`口碑 ${b.hearts}`}>
          {b.heartsMax > 6 ? <><Heart on /><b>{b.hearts}<small>/{b.heartsMax}</small></b></> : Array.from({ length: b.heartsMax }, (_, i) => <Heart key={i} on={i < b.hearts} />)}
        </div>
        <div className="pill cash" data-cash><Coin /><b>{b.coins}</b></div>
      </div>
      <div className="row sub">
        <div className={`chip wave ${twist ? 'hard' : ''}`}>
          {twist ? <><Crown on /><span className="stack" title={twist.desc}><b>{no}</b><span className="rule">{twist.name}</span></span></> : (
            <>
              <b>{no}</b>
              {mode === 'level' ? <Waves now={b.wave} all={b.def.waves} /> : left > 0 && <span>剩 {left} 位</span>}
            </>
          )}
        </div>
        {voice && b.wave > 0 && !b.over && (
          <div className={`chip voice ${b.shoutT <= 0 ? 'on' : ''}`}>
            <u style={{ transform: `scaleX(${1 - Math.min(1, b.shoutT / b.shoutEvery)})` }} />
            <Icon id="horn" />
            <span>{b.shoutT > 0 ? '嗓子歇着' : shouts ? '能吆喝了' : '点货架吆喝'}</span>
          </div>
        )}
        <button className={`fast ${speed === 2 ? 'on' : ''} ${coach?.id === 'fast' && speed === 1 ? 'ask' : ''}`} onClick={() => { toggleSpeed(); markSeen('fast'); }} aria-label={speed === 2 ? '两倍速，点一下回到正常' : '正常速度，点一下快一倍'}>×{speed}</button>
      </div>
      {orderOpen(level, mode) && <OrderStrip b={b} quiet={quiet} fresh={!seen.includes('order')} shouts={shouts} />}
    </div>
  );
}

/** 波数少的时候一格一波；多了就画成一条。两种都一样宽，后面的按钮不会被挤走 */
function Waves({ now, all }: { now: number; all: number }) {
  if (all > 9) {
    return (
      <span className="waves">
        <i className="done" style={{ flex: Math.max(0, now - 1) }} />
        <i className="now" style={{ flex: now > 0 ? 1 : 0 }} />
        <i style={{ flex: all - Math.max(0, now) }} />
      </span>
    );
  }
  return <span className="waves cut">{Array.from({ length: all }, (_, i) => <i key={i} className={i + 1 < now ? 'done' : i + 1 === now ? 'now' : ''} />)}</span>;
}

/**
 * 街坊小单：左边要做什么、做了多少，右边金牌子上是做成了给什么。
 * 有人在教话的时候它先让开，但做成了一定亮一下：给了什么得让人看见。
 */
function OrderStrip({ b, quiet, fresh, shouts }: { b: Battle; quiet: boolean; fresh: boolean; shouts: boolean }) {
  const [done, setDone] = useState<Order | null>(null);
  useBeat(120);
  useEffect(() => {
    let last = b.order;
    let n = b.stats.orders;
    let off = 0;
    const t = setInterval(() => {
      if (b.stats.orders > n) {
        setDone(last);
        off = 0;
      } else if (b.order ? b.order !== last : (off += 80) > 2600) setDone(null);
      n = b.stats.orders;
      last = b.order ?? last;
    }, 80);
    return () => clearInterval(t);
  }, [b]);
  const o = b.order ?? done;
  if (!o || b.over || (b.order && !quiet)) return null;
  if (!b.order) {
    return <div className="order done" key={`d${o.id}`} role="status"><Icon id="check" /><b>小单做成</b><Prize o={o} /></div>;
  }
  // 还没学过吆喝的，把怎么吆喝写在单子上
  const what = o.kind === 'shout' && !shouts ? '点货架吆喝' : o.kind === 'streak' ? `连招 ×${o.need}` : orderText(o);
  return (
    <div className={`order ${o.t < 4 ? 'soon' : ''} ${fresh ? 'fresh' : ''}`} key={o.id}>
      <u style={{ transform: `scaleX(${o.have / o.need})` }} />
      <Icon id="order" />
      <b>{what}</b>
      {o.need > 1 && <span>{Math.floor(o.have)}/{o.need}</span>}
      <Prize o={o} />
      <s style={{ transform: `scaleX(${Math.max(0, o.t / o.life)})` }} />
    </div>
  );
}

/** 做成了给什么：钱就画个钱币，别的写字 */
function Prize({ o }: { o: Order }) {
  const money = o.reward === 'coins';
  return <em aria-label={`做成了给：${rewardText(o)}`}>{money ? <><Coin />{rewardText(o).replace('¥', '+')}</> : <><Icon id="gift" />{rewardText(o)}</>}</em>;
}

/** 屏幕四边的光：大促泛金，口碑见底泛红 */
export function EdgeGlow({ b }: { b: Battle }) {
  useBeat(120);
  return <div className={`edge-glow ${b.feverT > 0 ? 'gold' : b.hearts <= 2 && !b.over ? 'peak' : ''}`} />;
}

const flatQuery = '(orientation: landscape) and (max-height: 479px)';
const watchFlat = (f: () => void) => {
  const q = matchMedia(flatQuery);
  q.addEventListener('change', f);
  return () => q.removeEventListener('change', f);
};

/** 手机横过来没法玩：盖一层请转回来，顺手暂停 */
export function Upright() {
  const flat = useSyncExternalStore(watchFlat, () => matchMedia(flatQuery).matches);
  const playing = useStore((s) => s.screen === 'battle');
  useEffect(() => {
    if (flat && playing) useStore.getState().setPaused(true);
  }, [flat, playing]);
  if (!flat) return null;
  return <div className="turn" role="alert"><Icon id="phone" /><b>请竖过来玩</b></div>;
}
