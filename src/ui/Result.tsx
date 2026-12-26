import { sfx } from '../audio/sfx';
import { useState, type ReactNode } from 'react';
import { RANK_POWER, type Battle } from '../game/battle';
import { GUESTS, KIND_IDS, KINDS, MAX_TIER, SIGS, TIER_NAME, type GuestKind, type KindId } from '../game/kinds';
import { levelDef, LEVELS, SHOP_NAME } from '../game/levels';
import { BOONS, PERKS, RISKS, type PerkId, type RiskId } from '../game/perks';
import { questsReady } from '../game/quests';
import { dailySeed } from '../game/rng';
import { getSave, lendFor, RANK_MAX, rankPrice, rescueFor, totalStars } from '../game/save';
import { useStore, type Mode, type Result } from '../game/store';
import { GuestIcon, MoreBody, Thumb, useSettled } from './bits';
import { NearGoal } from './Goals';
import { aheadOf, BEATS, BOON_FACE, cureOf, fitOf, RISK_FACE, wavesLeft, type Fit } from './hints';
import { dailyLine, heroes, nameOf } from './codex';
import { canHard, GEM_FROM, hasCrown, isRisk, startLevel, totalCrowns, twistIn, twistOf, unlockOf, useHard } from './coming';
import { Badge, Crown, Icon, Star } from './icons';
import { Gap, PerkMark, TwistLine } from './Sheets';
import { SwapButton, useSwap } from './Swap';

function headline(r: Result, mode: Mode, level: number, clean: boolean, hard: boolean): string {
  if (r.won) {
    if (hard) return '难一档，守住了！';
    if (level === LEVELS.length) return '二十关全守住了！';
    // 一家店的最后一关：整家店拿下
    if (level % 5 === 0) return `${SHOP_NAME[levelDef(level).theme]}，拿下！`;
    return clean ? '一位都没放跑，满分！' : r.stars === 3 ? '三颗星，漂亮！' : '守住了，口碑还在！';
  }
  if (mode !== 'level') return r.wave > 1 ? `撑过 ${r.wave - 1} 波` : '刚开门就倒了，再来';
  const left = wavesLeft(r.wave, r.waves);
  if (left === 1) return '倒在最后一波，太可惜了';
  return left * 2 <= r.waves ? `还差 ${left} 波就过关` : `撑到第 ${r.wave} 波，共 ${r.waves} 波`;
}

/**
 * 结算页。中间从上往下按要紧的排：差多少、谁走了、怎么治 → 这一局的数 → 顺手能做的几件事。
 * 矮屏上只留最要紧的一件（style.css 里 .extra、.why、.facts 按屏高收起），底下的按钮永远在。
 */
export function ResultSheet({ b }: { b: Battle }) {
  const r = useStore((s) => s.result);
  const mode = useStore((s) => s.mode);
  const level = useStore((s) => s.level);
  useStore((s) => s.tick);
  const { retry, toMenu } = useStore.getState();
  const hard = useHard();
  // 手指可能还在乱点，等一小会儿再收
  const open = useSettled(280);
  // 一开始就定好先后，领完了别的行不乱跳
  const [prize] = useState(() => questsReady() > 0);
  // 照输的那一刻带的货架看缺什么，换完了这一行还在，好反悔
  const fit = mode === 'level' && r && !r.won ? fitOf(b, level, b.deck, !r.rescue) : null;
  const bring = r?.won ? r.unlock : fit?.bring ?? null;
  // 赢了是给下一关换，输了是给这一关换
  const swap = useSwap(b, r?.won ? Math.min(LEVELS.length, level + 1) : level, bring);
  if (!r) return null;
  const tap = (f: () => void) => () => {
    if (!open) return;
    sfx.unlock();
    sfx.bell();
    f();
  };
  const next = r.won && mode === 'level' && level < LEVELS.length;
  const worst = (Object.keys(b.leaks) as GuestKind[]).sort((x, y) => (b.leaks[y] ?? 0) * GUESTS[y].hearts - (b.leaks[x] ?? 0) * GUESTS[x].hearts)[0];
  // 送哪一件跟着现在带的货架走：换了货架，送的也跟着换
  const gift = r.rescue && !hard ? rescueFor(level, swap.deck) : null;
  // 连输两回借一件旗舰；真送黄金的那回就不提借了
  const lend = !gift && r.lend ? lendFor(level, swap.deck) : null;
  const ahead = next ? aheadOf(level) : null;
  const fresh = r.won ? unlockOf(r) : [];
  // 普通过了，还能回头打难一档；难一档过了，下一关也过了的，接着打下一关的难一档
  const more = !r.won || mode !== 'level' ? 0 : hard ? (next && canHard(level + 1) && !hasCrown(level + 1) ? level + 1 : 0) : canHard(level) && !hasCrown(level) ? level : 0;
  // 头一回打完第 5 关：往后能合璀璨了
  const gem = next && r.best === 0 && !hard && level + 1 === GEM_FROM && b.maxTier < MAX_TIER;
  const cure = (k: GuestKind) => cureOf(k, swap.deck);
  // 顺手能做的几件事：换对路的货架 > 领做完的目标 > 练一级 > 看看还差多少
  const things: [string, ReactNode][] = [];
  if (!gift) {
    const up = mode === 'daily' ? null : trainable(b);
    if (fit) things.push(['swap', <SwapRow fit={fit} swap={swap} />]);
    if (up) things.push(['train', <Train up={up} />]);
    things.splice(prize ? (fit ? 1 : 0) : things.length, 0, ['goal', <NearGoal />]);
  }
  return (
    <div className={`veil result ${r.won ? 'won-it' : ''}`}>
      {r.won && <div className="ribbons" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} />)}</div>}
      <div className={`sheet ${gift ? 'helped' : ''}`}>
        <MoreBody>
          {mode === 'daily' ? <DailyCard b={b} r={r} /> : <h2>{headline(r, mode, level, !worst, hard)}</h2>}
          {hard && (r.won ? <CrownMoment b={b} first={r.crown} /> : <TwistLine b={b} />)}
          {mode === 'level' && r.won && !hard && <div className={`big-stars ${r.stars === 3 ? 'full' : ''}`}>{[1, 2, 3].map((i) => <Star key={i} on={r.stars >= i} pop={r.stars >= i} />)}</div>}
          {mode === 'endless' && (r.record || r.best > 0) && <p className={r.record ? 'news' : 'fine'}>{r.record ? '新纪录！' : `最好那次撑过 ${r.best} 波`}</p>}
          {r.won && !hard && r.stars < 3 && <p className="fine">{b.pleaded ? '下回不用街坊帮忙，就能多拿星' : r.stars === 2 ? '口碑最多掉 1 点，就是三颗星' : '口碑再多保住一点，就能多拿星'}</p>}
          {!r.won && r.short && <Gap kind={r.short.kind} who={b.def.theme} part={r.short.part}>{r.short.kind === worst && <small>漏了 {b.leaks[worst]} 位。{cure(worst)}</small>}</Gap>}
          {worst && (!r.won || r.stars < 3) && (r.won || worst !== r.short?.kind) && (
            <div className={`why ${r.short ? 'spare' : ''}`}><GuestIcon kind={worst} who={b.def.theme} /><span><b>{nameOf(worst, b.def.theme)}漏了 {b.leaks[worst]} 位</b>{cure(worst)}</span></div>
          )}
          {r.unlock && <NewShelf kind={r.unlock} swap={swap} />}
          {fresh.map((id) => <NewCard key={id} id={id} />)}
          {gem && <div className="news gift card-in"><Badge id="spark" tone="gem" /><span><b>往后能合出璀璨了</b>两件一样的黄金，还能再合一次</span></div>}
          {mode === 'daily' ? (
            <p className="news got"><Icon id="ticket" />+{r.tickets} 张升级券{r.streak && <small>里头 {r.streak.tickets} 张是{r.streak.days > 1 ? `连打第 ${r.streak.days} 天` : '头一天'}的</small>}</p>
          ) : <Facts b={b} tickets={r.tickets} />}
          {r.decor && <p className="news decor">星星攒够了：{r.decor}</p>}
          {things.map(([id, x], i) => <div className={i ? 'thing extra' : 'thing'} key={id}>{x}</div>)}
          {r.won && mode === 'level' && !next && <p className="fine">{totalStars() < LEVELS.length * 3 ? `还差 ${LEVELS.length * 3 - totalStars()} 颗星就全满了` : '星星全满！去无尽看看能撑多久'}</p>}
        </MoreBody>
        <div className="foot">
          {gift && <RescueSlot b={b} gift={gift} fit={fit} swap={swap} />}
          {r.boons.length > 0 && (
            <>
              <h3>挑个帮手，马上再来{r.help > 0 && <small>开局另多 ¥{r.help}{lend ? `，借一件旗舰${KINDS[lend].name}` : ''}</small>}</h3>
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
          {ahead && <p className="ahead">{ahead.guest ? <GuestIcon kind={ahead.guest} who={ahead.who} /> : <Icon id="door" />}<b>{ahead.text}</b></p>}
          {more > 0 && (
            <button className="again-hard" onClick={tap(() => startLevel(more, true))}>
              <Crown on={false} />
              <span><b>{hard ? '下一关也打难一档' : '难一档再来'}</b>{twistOf(more)?.desc}</span>
              <Icon id="right" />
            </button>
          )}
          <div className="btns">
            <button className="btn" onClick={() => { if (open) toMenu(); }}>首页</button>
            {next ? (
              <>
                {!hard && r.stars < 3 && <button className="btn" onClick={tap(() => retry())}>再来一次</button>}
                <button className="btn go big wide nudge" onClick={tap(() => startLevel(level + 1))}>下一关</button>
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

type Swap = ReturnType<typeof useSwap>;

/** 难一档过了：一顶大皇冠落下来，底下说一共攒了几顶、守的是哪条规矩 */
function CrownMoment({ b, first }: { b: Battle; first: boolean }) {
  const twist = twistIn(b);
  return (
    <div className="crown-moment">
      <Crown on pop />
      <b>皇冠 {totalCrowns()}/{LEVELS.length}</b>
      {twist && <span>{first ? `「${twist.name}」难不倒你` : '皇冠早挂上了，这回又守住了'}</span>}
    </div>
  );
}

/** 新开的本事、冒险牌：是什么、干什么用，一行 */
function NewCard({ id }: { id: PerkId | RiskId }) {
  return (
    <div className="news gift card-in">
      {isRisk(id) ? <Badge id={RISK_FACE[id]} tone="coin" /> : <PerkMark id={id} />}
      <span><b>{isRisk(id) ? `新冒险牌：${RISKS[id].name}` : `新本事：${PERKS[id].name}`}</b>{isRisk(id) ? RISKS[id].gain : PERKS[id].desc}</span>
    </div>
  );
}

/** 新货架到手：说它治谁、换下谁，点一下就带上。位子还空着的，规则已经自动带上了 */
function NewShelf({ kind, swap }: { kind: KindId; swap: Swap }) {
  const { on, out, outName, flip } = swap;
  return (
    <div className="news gift">
      <Thumb kind={kind} tier={3} />
      <span><b>新货架：{KINDS[kind].name}</b>{BEATS[kind]}{out ? on ? `。带上了，${outName}留在家` : `，换下${outName}` : '。已经带上了'}</span>
      {out && <SwapButton on={on} flip={flip} />}
    </div>
  );
}

/** 输了，缺一种对路的货架：当场换 */
function SwapRow({ fit, swap }: { fit: Fit; swap: Swap }) {
  const { on, out, outName, flip } = swap;
  const name = KINDS[fit.bring].name;
  return (
    <div className="near swap-row">
      <Thumb kind={fit.bring} tier={3} />
      <span>{on ? `${name}带上了，再来` : `带上${name}治${nameOf(fit.guest, fit.theme)}，换下${outName}`}</span>
      {out && <SwapButton on={on} flip={flip} />}
    </div>
  );
}

/** 连输三次：街坊给的特别照顾，外加一句这关该怎么带货架 */
function RescueSlot({ b, gift, fit, swap }: { b: Battle; gift: KindId; fit: Fit | null; swap: Swap }) {
  const { on, out, outName, flip } = swap;
  return (
    <div className="rescue">
      <Badge id="heart" tone="love" />
      <span><b>街坊都来帮你</b>开局白送一件黄金{KINDS[gift].name}，点一下就变身</span>
      {fit ? (
        <div className="fit">
          <span>{on ? `${KINDS[fit.bring].name}带上了，再来` : `${nameOf(fit.guest, fit.theme)}难缠，带上${KINDS[fit.bring].name}，换下${outName}`}</span>
          {out && <SwapButton on={on} flip={flip} />}
        </div>
      ) : <div className="fit"><span>{b.def.hint}</span></div>}
    </div>
  );
}

/** 每日挑战的成绩单：一张截图就说得清——哪天、撑过几波、靠什么货架和本事、倒在谁手里 */
function DailyCard({ b, r }: { b: Battle; r: Result }) {
  const done = Math.max(0, r.wave - 1);
  // 接着打完的可能是前几天的那局
  const day = b.seed === dailySeed() ? '今天' : '那天';
  const top = heroes(b);
  const perks = [...new Set(b.perks)];
  return (
    <section className="daily">
      <header><b>润达便利店 · 每日挑战</b><span>{Math.floor(b.seed / 100) % 100} 月 {b.seed % 100} 日</span></header>
      <h2>撑过 <strong>{done}</strong> 波{r.record && <em>新纪录</em>}</h2>
      {top.length > 0 && (
        <div className={`stand n${top.length}`}>
          {top.map((h, i) => <span key={i}><Thumb {...h} /><b>{h.sig ? SIGS[h.kind].name : `${TIER_NAME[h.tier - 1]}${KINDS[h.kind].name}`}</b></span>)}
        </div>
      )}
      {perks.length > 0 && <p className="build">{perks.slice(0, 4).map((p) => <b key={p}>{PERKS[p].name}</b>)}{perks.length > 4 && <b>+{perks.length - 4}</b>}</p>}
      <p className="line">{dailyLine(b)}</p>
      <div className="tally">
        <span><b>×{b.bestStreak}</b>最长连招</span>
        <span><b>{Math.max(done, r.best)} 波</b>{day}最好</span>
        <span><b>{getSave().daily.streak} 天</b>连着打</span>
      </div>
      <footer>{day}人人同一家店，你能撑几波？</footer>
    </section>
  );
}

function Facts({ b, tickets }: { b: Battle; tickets: number }) {
  const top = KIND_IDS.reduce<KindId | null>((a, k) => ((b.sold[k] ?? 0) > (a ? b.sold[a] ?? 0 : 0) ? k : a), null);
  const all = Object.values(b.sold).reduce((x, y) => x + (y ?? 0), 0);
  // 一件没卖就不提台柱子，剩下两格摊开
  return (
    <div className={`facts ${top ? '' : 'two'}`}>
      {top && <div className="mvp"><Thumb kind={top} tier={b.bestTier} /><span><b>{KINDS[top].name}</b>占销量 {Math.round(((b.sold[top] ?? 0) / all) * 100)}%</span></div>}
      <div><b>{TIER_NAME[b.bestTier - 1]}</b><span>最高合到</span></div>
      <div><b>+{tickets}</b><span>升级券</span></div>
    </div>
  );
}

/** 手上的券够升这一局带的哪一种：先练得最少的，一样多就先练卖得多的 */
function trainable(b: Battle): KindId | null {
  const { ranks, tickets } = getSave();
  const rank = (k: KindId) => ranks[k] ?? 0;
  return [...b.deck].sort((x, y) => rank(x) - rank(y) || (b.sold[y] ?? 0) - (b.sold[x] ?? 0)).find((k) => rank(k) < RANK_MAX && tickets >= rankPrice(rank(k))) ?? null;
}

function Train({ up }: { up: KindId }) {
  const { rankUp } = useStore.getState();
  return (
    <div className="near train">
      <Thumb kind={up} tier={3} />
      <span>{KINDS[up].name}练一级，卖得快 {Math.round(RANK_POWER * 100)}%</span>
      <button className="claim" onClick={() => { if (rankUp(up)) sfx.upgrade(2); }}><Icon id="ticket" />{rankPrice(getSave().ranks[up] ?? 0)} 张</button>
    </div>
  );
}
