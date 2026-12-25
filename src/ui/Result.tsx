import { sfx } from '../audio/sfx';
import type { Battle } from '../game/battle';
import { GUESTS, KIND_IDS, KINDS, TIER_NAME, type GuestKind, type KindId } from '../game/kinds';
import { LEVELS } from '../game/levels';
import { BOONS } from '../game/perks';
import { getSave, RANK_MAX, rankPrice } from '../game/save';
import { useStore, type Mode, type Result } from '../game/store';
import { GuestIcon, Thumb, useSettled } from './bits';
import { NearGoal } from './Goals';
import { BOON_FACE } from './hints';
import { Badge, Icon, Star } from './icons';
import { Gap } from './Sheets';

/** 每种顾客漏掉时怎么补救 */
const CURE: Record<GuestKind, string> = {
  normal: '一样的尽快合成，别攒着',
  fast: '多摆饮料架，冷柜能让人走慢',
  kid: '摆件促销堆头，一扔一大片',
  cart: '仓储架一箱顶十件',
  picky: '小件看不上，先合一件旗舰',
  naughty: '货架乱了，点一下马上理好',
  star: '先吆喝送走主播，别人就慢了',
  boss: '大促留到大老板进门再放',
};

function headline(r: Result, mode: Mode): string {
  if (r.won) return '守住了口碑！';
  if (mode !== 'level') return `撑到第 ${r.wave} 波`;
  const left = r.waves - r.wave + 1;
  if (left <= 1) return '倒在最后一波，太可惜了';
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
  return (
    <div className="veil result">
      <div className="sheet">
        <div className="body">
          <h2>{headline(r, mode)}</h2>
          {mode === 'level' && r.won && <div className="big-stars">{[1, 2, 3].map((i) => <Star key={i} on={r.stars >= i} pop={r.stars >= i} />)}</div>}
          {mode !== 'level' && <p className={r.record ? 'news' : 'fine'}>{r.record ? '新纪录！' : `最好成绩：招呼完 ${r.best} 波`}</p>}
          {r.won && r.stars < 3 && <p className="fine">{b.pleaded ? '下次不求街坊帮忙，就能多拿星' : r.stars === 2 ? '最多漏一位就是三颗星' : '少漏两位就能多一颗星'}</p>}
          {!r.won && r.short && <Gap kind={r.short.kind} part={r.short.part}>{r.short.kind === worst && <small>漏了 {b.leaks[worst]} 位。{CURE[worst]}</small>}</Gap>}
          {worst && !perfect && (r.won || worst !== r.short?.kind) && (
            <div className="why"><GuestIcon kind={worst} /><span><b>{GUESTS[worst].name}漏了 {b.leaks[worst]} 位</b>{CURE[worst]}</span></div>
          )}
          <Facts b={b} tickets={r.tickets} />
          {r.streak && <p className="news">连着第 {r.streak.days} 天打每日，多给 {r.streak.tickets} 张券</p>}
          {r.unlock && <div className="news gift"><Thumb kind={r.unlock} tier={1} /><span><b>新货架：{KINDS[r.unlock].name}</b>{KINDS[r.unlock].role}</span></div>}
          {r.decor && <p className="news">店面新装饰：{r.decor}</p>}
          <NearGoal />
          {mode !== 'daily' && <Train b={b} />}
        </div>
        <div className="foot">
          {r.boons.length > 0 && (
            <>
              <h3>挑个帮手，马上再来{r.help > 0 && <small>开局另多 ¥{r.help}</small>}</h3>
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
      <span>{KINDS[up].name}练一级，出货 +5%</span>
      <button className="claim" onClick={() => { if (rankUp(up)) sfx.upgrade(2); }}><Icon id="ticket" />{rankPrice(rank(up))} 张</button>
    </div>
  );
}
