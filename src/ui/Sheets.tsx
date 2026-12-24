import { useEffect, useState } from 'react';
import { sfx } from '../audio/sfx';
import type { Battle } from '../game/battle';
import { GUESTS, KIND_IDS, KINDS, TIER_NAME, type GuestKind, type KindId } from '../game/kinds';
import { LEVELS } from '../game/levels';
import { PERKS } from '../game/perks';
import { useStore } from '../game/store';
import { GuestIcon, Thumb, useBeat } from './bits';
import { Icon, Star } from './icons';

/** 每两波挑一项本事 */
export function PerkPick({ b }: { b: Battle }) {
  useBeat(120);
  if (b.phase !== 'perk') return null;
  return <PerkSheet key={b.wave} b={b} />;
}

function PerkSheet({ b }: { b: Battle }) {
  // 手指可能正在点货架，先停半秒再接受选择
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), 380);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="veil">
      <div className="sheet perks">
        <h2>挑一项本事</h2>
        <div className="promos">
          {b.choice.map((p, i) => (
            <button key={p} onClick={() => { if (open && b.pick(i)) sfx.upgrade(2); }}>
              {PERKS[p].kind ? <Thumb kind={PERKS[p].kind!} tier={3} /> : <span className="mark"><Star on /></span>}
              <span><b>{PERKS[p].name}{b.has(p) > 0 && <em>已有 {b.has(p)} 个</em>}</b><i>{PERKS[p].desc}</i></span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Pause({ b }: { b: Battle }) {
  const { setPaused, retry, toMenu, toggleMusic } = useStore.getState();
  const music = useStore((s) => s.music);
  return (
    <div className="veil mid">
      <div className="sheet">
        <h2>歇一会儿</h2>
        {b.perks.length > 0 && <div className="owned">{[...new Set(b.perks)].map((p) => <span key={p}><b>{PERKS[p].name}</b>{PERKS[p].desc}</span>)}</div>}
        <button className="btn go big" onClick={() => setPaused(false)}>继续营业</button>
        <div className="btns">
          <button className="btn wide" onClick={retry}>重新开始</button>
          <button className="btn wide" onClick={toMenu}>回首页</button>
          <button className="btn" onClick={toggleMusic} aria-label="声音开关"><Icon id={music ? 'sound' : 'mute'} /></button>
        </div>
      </div>
    </div>
  );
}

/** 每种顾客漏掉时怎么补救 */
const CURE: Record<GuestKind, string> = {
  normal: '人多的时候，两件一样的尽快合成，别攒着不合',
  fast: '跑得快的，靠饮料架和冷柜留住',
  kid: '孩子成堆来，摆一件促销堆头，一扔一大片',
  cart: '推车客要得多，仓储架一箱顶十件',
  picky: '挑剔客看不上小件，先合一件旗舰再说',
  naughty: '货架被弄乱了，点它吆喝一声就能马上理好',
  star: '主播让身边的人都变快，先用吆喝把 TA 招呼走',
  boss: '大促留到大老板进门再放，再挨个货架吆喝',
};

export function ResultSheet({ b }: { b: Battle }) {
  const r = useStore((s) => s.result);
  const mode = useStore((s) => s.mode);
  const level = useStore((s) => s.level);
  const { retry, start, toMenu } = useStore.getState();
  if (!r) return null;
  const top = KIND_IDS.reduce<KindId | null>((a, k) => ((b.sold[k] ?? 0) > (a ? b.sold[a] ?? 0 : 0) ? k : a), null);
  const all = Object.values(b.sold).reduce((x, y) => x + (y ?? 0), 0);
  const worst = (Object.keys(b.leaks) as GuestKind[]).sort((x, y) => (b.leaks[y] ?? 0) * GUESTS[y].hearts - (b.leaks[x] ?? 0) * GUESTS[x].hearts)[0];
  const left = r.waves - r.wave;
  const last = level >= LEVELS.length;
  const go = r.won && mode === 'level' && !last;
  return (
    <div className="veil result">
      <div className="sheet">
        <h2>{r.won ? '守住了口碑！' : mode === 'level' ? (left <= 0 ? '倒在最后一波，太可惜了' : left <= 2 ? `就差 ${left} 波了` : `撑到第 ${r.wave} 波`) : `撑到第 ${r.wave} 波`}</h2>
        {mode === 'level' && r.won ? (
          <div className="big-stars">{[1, 2, 3].map((i) => <Star key={i} on={r.stars >= i} pop={r.stars >= i} />)}</div>
        ) : mode !== 'level' ? (
          <p className={r.record ? 'news' : ''}>{r.record ? '新纪录！' : `最好成绩：招呼完 ${r.best} 波`}</p>
        ) : null}
        {r.won && r.stars < 3 && <p>{r.stars === 2 ? '一位都不漏就是三颗星' : '少漏两位就能多一颗星'}</p>}
        {worst && !(r.won && r.stars === 3) && (
          <div className="why"><GuestIcon kind={worst} /><span><b>{GUESTS[worst].name}漏了 {b.leaks[worst]} 位</b>{CURE[worst]}</span></div>
        )}
        <div className="facts">
          <div className="mvp">{top && <Thumb kind={top} tier={b.bestTier} />}<span><b>{top ? KINDS[top].name : '还没开张'}</b>台柱子，占 {all ? Math.round(((top ? b.sold[top] ?? 0 : 0) / all) * 100) : 0}%</span></div>
          <div><b>{TIER_NAME[b.bestTier - 1]}</b><span>最高合到</span></div>
          <div><b>+{r.tickets}</b><span>升级券</span></div>
        </div>
        {r.unlock && <p className="news">新货架到手：{KINDS[r.unlock].name}，{KINDS[r.unlock].role}</p>}
        {r.decor && <p className="news">店面新装饰：{r.decor}</p>}
        <div className="btns">
          <button className="btn" onClick={toMenu}>首页</button>
          {go ? (
            <>
              {r.stars < 3 && <button className="btn" onClick={retry}>再来一次</button>}
              <button className="btn go big wide" onClick={() => start('level', level + 1)}>下一关</button>
            </>
          ) : <button className="btn go big wide nudge" onClick={retry}>再来一局</button>}
        </div>
      </div>
    </div>
  );
}
