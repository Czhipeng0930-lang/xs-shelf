import { sfx } from '../audio/sfx';
import { useState } from 'react';
import { RANK_POWER, type Battle } from '../game/battle';
import { GUESTS, KIND_IDS, KINDS, TIER_NAME, type GuestKind, type KindId } from '../game/kinds';
import { levelDef, LEVELS } from '../game/levels';
import { BOONS } from '../game/perks';
import { getSave, patchSave, RANK_MAX, rankPrice } from '../game/save';
import { deckNow, useStore, type Mode, type Result } from '../game/store';
import { GuestIcon, Thumb, useSettled } from './bits';
import { NearGoal } from './Goals';
import { BOON_FACE, CURE, fitOf, wavesLeft } from './hints';
import { Badge, Icon, Star } from './icons';
import { Gap } from './Sheets';

function headline(r: Result, mode: Mode): string {
  if (r.won) return '守住了口碑！';
  if (mode !== 'level') return r.wave > 1 ? `撑过 ${r.wave - 1} 波` : '刚开门就倒了，再来';
  const left = wavesLeft(r.wave, r.waves);
  if (left === 1) return '倒在最后一波，太可惜了';
  return left * 2 <= r.waves ? `还差 ${left} 波就过关` : `撑到第 ${r.wave} 波，共 ${r.waves} 波`;
}

export function ResultSheet({ b }: { b: Battle }) {
  const r = useStore((s) => s.result);
  const mode = useStore((s) => s.mode);
  const level = useStore((s) => s.level);
  const { retry, start, toMenu } = useStore.getState();
  // 手指可能还在乱点，等一小会儿再收
  const open = useSettled(280);
  if (!r) return null;
  const tap = (f: () => void) => () => {
    if (!open) return;
    sfx.unlock();
    sfx.bell();
    f();
  };
  const next = r.won && mode === 'level' && level < LEVELS.length;
  const worst = (Object.keys(b.leaks) as GuestKind[]).sort((x, y) => (b.leaks[y] ?? 0) * GUESTS[y].hearts - (b.leaks[x] ?? 0) * GUESTS[x].hearts)[0];
  const perfect = r.won && r.stars === 3;
  const rescue: Rescue | null = r.rescue && { name: '街坊都来帮你', desc: `开局白送一件黄金${KINDS[r.rescue].name}，点一下就变身` };
  return (
    <div className="veil result">
      <div className={`sheet ${rescue ? 'helped' : ''}`}>
        <div className="body">
          {mode === 'daily' ? <DailyCard b={b} r={r} /> : <h2>{headline(r, mode)}</h2>}
          {mode === 'level' && r.won && <div className="big-stars">{[1, 2, 3].map((i) => <Star key={i} on={r.stars >= i} pop={r.stars >= i} />)}</div>}
          {mode === 'endless' && (r.record || r.best > 0) && <p className={r.record ? 'news' : 'fine'}>{r.record ? '新纪录！' : `最好成绩：撑过 ${r.best} 波`}</p>}
          {r.won && r.stars < 3 && <p className="fine">{b.pleaded ? '下次不求街坊帮忙，就能多拿星' : r.stars === 2 ? '口碑最多掉 1 点，就是三颗星' : '口碑再多保住一点，就能多拿星'}</p>}
          {!r.won && r.short && <Gap kind={r.short.kind} part={r.short.part}>{r.short.kind === worst && <small>漏了 {b.leaks[worst]} 位。{CURE[worst]}</small>}</Gap>}
          {worst && !perfect && (r.won || worst !== r.short?.kind) && (
            <div className="why"><GuestIcon kind={worst} /><span><b>{GUESTS[worst].name}漏了 {b.leaks[worst]} 位</b>{CURE[worst]}</span></div>
          )}
          {mode === 'daily' ? (
            <p className="news got"><Icon id="ticket" />+{r.tickets} 张升级券{r.streak && <small>里头 {r.streak.tickets} 张是连打第 {r.streak.days} 天的</small>}</p>
          ) : <Facts b={b} tickets={r.tickets} />}
          {r.unlock && <div className="news gift"><Thumb kind={r.unlock} tier={1} /><span><b>新货架：{KINDS[r.unlock].name}</b>{KINDS[r.unlock].role}</span></div>}
          {r.decor && <p className="news">店面新装饰：{r.decor}</p>}
          {!rescue && <NearGoal />}
          {!rescue && mode !== 'daily' && <Train b={b} />}
        </div>
        <div className="foot">
          {rescue && <RescueSlot b={b} level={level} rescue={rescue} />}
          {r.boons.length > 0 && (
            <>
              <h3>挑个帮手，马上再来{r.help > 0 && !rescue?.desc.includes('¥') && <small>开局另多 ¥{r.help}</small>}</h3>
              <div className="boons">
                {r.boons.map((id) => (
                  <button key={id} onClick={tap(() => retry(id))}>
                    <Badge id={BOON_FACE[id][0]} tone={BOON_FACE[id][1]} />
                    <b>{BOONS[id].name}</b>
                    <span>{BOONS[id].desc}</span>
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="btns">
            <button className="btn" onClick={() => { if (open) toMenu(); }}>首页</button>
            {next ? (
              <>
                {r.stars < 3 && <button className="btn" onClick={tap(() => retry())}>再来一次</button>}
                <button className="btn go big wide nudge" onClick={tap(() => start('level', level + 1))}>下一关</button>
              </>
            ) : r.boons.length > 0 ? (
              <button className="btn wide" onClick={tap(() => retry())}>不用帮手，再来一局</button>
            ) : <button className="btn go big wide nudge" onClick={tap(() => retry())}>再来一局</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** 连输三次：街坊给的特别照顾，外加一句这关该怎么带货架 */
/** 连输三次，换一种帮法 */
interface Rescue {
  name: string;
  desc: string;
}

function RescueSlot({ b, level, rescue }: { b: Battle; level: number; rescue: Rescue }) {
  const [, redraw] = useState(0);
  const fit = fitOf(b, level);
  const deck = deckNow(level);
  const swap = () => {
    if (!fit) return;
    // 换下这一局卖得最少的那种
    const out = [...deck].sort((x, y) => (b.sold[x] ?? 0) - (b.sold[y] ?? 0))[0];
    patchSave({ deck: deck.map((k) => (k === out ? fit.bring : k)) });
    sfx.place();
    redraw((n) => n + 1);
  };
  return (
    <div className="rescue">
      <Badge id="heart" tone="love" />
      <span><b>{rescue.name}</b>{rescue.desc}</span>
      {fit ? (
        <div className="fit">
          <span>{deck.includes(fit.bring) ? `${KINDS[fit.bring].name}带上了，再来` : `${GUESTS[fit.guest].name}难缠，带上${KINDS[fit.bring].name}`}</span>
          {!deck.includes(fit.bring) && <button className="claim" onClick={swap}><Icon id="swap" />换上它</button>}
        </div>
      ) : <div className="fit"><span>{levelDef(level).hint}</span></div>}
    </div>
  );
}

/** 每日挑战的成绩单：一张截图就说得清 */
function DailyCard({ b, r }: { b: Battle; r: Result }) {
  const done = Math.max(0, r.wave - 1);
  const days = getSave().daily.streak;
  return (
    <section className="daily">
      <header><b>润达便利店 · 每日挑战</b><span>{Math.floor(b.seed / 100) % 100} 月 {b.seed % 100} 日</span></header>
      <h2>撑过 <strong>{done}</strong> 波{r.record && <em>新纪录</em>}</h2>
      <div className="daily-deck">{b.deck.map((k) => <span key={k}><Thumb kind={k} tier={3} />{KINDS[k].name}</span>)}</div>
      <div className="tally">
        <span><b>{days}</b>连打天数</span>
        <span><b>{Math.max(done, r.best)}</b>今天最好</span>
        <span><b>×{b.bestStreak}</b>最长连招</span>
      </div>
      <p>今天人人同一家店、同四种货架</p>
    </section>
  );
}

function Facts({ b, tickets }: { b: Battle; tickets: number }) {
  const top = KIND_IDS.reduce<KindId | null>((a, k) => ((b.sold[k] ?? 0) > (a ? b.sold[a] ?? 0 : 0) ? k : a), null);
  const all = Object.values(b.sold).reduce((x, y) => x + (y ?? 0), 0);
  return (
    <div className="facts">
      <div className="mvp">{top && <Thumb kind={top} tier={b.bestTier} />}<span><b>{top ? KINDS[top].name : '还没开张'}</b>占销量 {all && top ? Math.round(((b.sold[top] ?? 0) / all) * 100) : 0}%</span></div>
      <div><b>{TIER_NAME[b.bestTier - 1]}</b><span>最高合到</span></div>
      <div><b>+{tickets}</b><span>升级券</span></div>
    </div>
  );
}

/** 手上的券够升这一局带的哪一种，就近给个按钮 */
function Train({ b }: { b: Battle }) {
  useStore((s) => s.tick);
  const { rankUp } = useStore.getState();
  const { ranks, tickets } = getSave();
  const rank = (k: KindId) => ranks[k] ?? 0;
  const up = [...b.deck].sort((x, y) => rank(x) - rank(y) || (b.sold[y] ?? 0) - (b.sold[x] ?? 0)).find((k) => rank(k) < RANK_MAX && tickets >= rankPrice(rank(k)));
  if (!up) return null;
  return (
    <div className="near train">
      <Thumb kind={up} tier={3} />
      <span>{KINDS[up].name}练一级，卖力 +{Math.round(RANK_POWER * 100)}%</span>
      <button className="claim" onClick={() => { if (rankUp(up)) sfx.upgrade(2); }}><Icon id="ticket" />{rankPrice(rank(up))} 张</button>
    </div>
  );
}
