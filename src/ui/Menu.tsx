import { useState } from 'react';
import { sfx } from '../audio/sfx';
import { KIND_IDS } from '../game/kinds';
import { LEVELS, levelDef, SHOP_NAME } from '../game/levels';
import { dailySeed } from '../game/rng';
import { canEnter, canUse, endlessOpen, getSave, helpFor, RANK_MAX, rankPrice, totalStars } from '../game/save';
import { nextStreak, savedRun, useStore, type Mode } from '../game/store';
import { GuestIcon } from './bits';
import { Dex, Shelves } from './Shelves';
import { Goals } from './Goals';
import { nextUnlock } from './codex';
import { canHard, hardExists, hardNow, hasCrown, savedHard, startLevel, totalCrowns, twistOf } from './coming';
import { Crown, Icon, Star } from './icons';
import { dayWord, dropOld, runName, savedDay } from './run';

export function Menu() {
  const level = useStore((s) => s.level);
  const music = useStore((s) => s.music);
  useStore((s) => s.tick);
  const { setLevel, start, toggleMusic, showToast, resume } = useStore.getState();
  // 有一局打到一半，又点了别的：问一句。空着的 want 是“单纯不要了”
  const [ask, setAsk] = useState<{ want: Mode | null } | null>(null);
  // 难一档：刚打完难一档回来就还停在那儿；挑到没过的关，自己落回普通
  const [wantHard, setHard] = useState(hardNow);
  const [page, setPage] = useState<'deck' | 'dex' | null>(null);
  const save = getSave();
  // 第一次来：只有一个大按钮，别的打完一局再露面
  const fresh = save.runs === 0;
  const shop = Math.floor((level - 1) / 5);
  const def = levelDef(level);
  const today = dailySeed();
  const played = save.daily.seed === today;
  const days = played ? save.daily.streak : nextStreak(save.daily.seed, today, save.daily.streak);
  const turn = (d: number) => {
    sfx.tap();
    setLevel(((shop + d + 4) % 4) * 5 + 1);
  };
  const saved = savedRun();
  const half = saved?.mode === 'daily' && savedDay() === today;
  // 挑了别的关：旁边那个小按钮就是“换成那一关”
  const hardOk = !fresh && canHard(level);
  const hard = hardOk && wantHard;
  const twist = twistOf(level);
  const next = fresh ? null : nextUnlock();
  const other = !!saved && canEnter(level) && !(saved.mode === 'level' && saved.level === level && savedHard() === hard);
  const cont = () => {
    if (!resume()) showToast('那一局接不上了，重新来');
  };
  /** 开新的一局。打到一半的正是这一种就接着打；是别的，或者是前几天的每日，先问一句 */
  const begin = (mode: Mode) => {
    if (!saved) {
      if (mode === 'level') startLevel(level, hard);
      else start(mode);
    }
    else if (saved.mode === mode && (mode === 'endless' || (mode === 'daily' && savedDay() === today))) cont();
    else setAsk({ want: mode });
  };
  const go = (f: () => void) => () => {
    sfx.unlock();
    sfx.bell();
    f();
  };
  const upgradable = KIND_IDS.some((k) => canUse(k, level) && (save.ranks[k] ?? 0) < RANK_MAX && save.tickets >= rankPrice(save.ranks[k] ?? 0));
  const seen = KIND_IDS.filter((k) => save.dex[k]).length;
  const help = helpFor(level);
  return (
    <div className="menu">
      <div className="title">
        <h1>润达便利店</h1>
        <p>合成货架，守住口碑</p>
      </div>
      <div className="menu-box" data-inset="bottom">
        <div className="brief">
          <b>{SHOP_NAME[def.theme]} · {def.name}</b>
          {fresh ? <span className="cast">{def.cast.map((k) => <GuestIcon key={k} kind={k} />)}</span> : (
            <span className="sum">
              <Star on />{totalStars()}<i>/{LEVELS.length * 3}</i>
              {(hardOk || totalCrowns() > 0) && <><Crown on={totalCrowns() > 0} />{totalCrowns()}</>}
            </span>
          )}
        </div>
        {!fresh && <p className="hint-line">{def.hint}</p>}
        <div className="stages">
          <button className="turn-l" onClick={() => turn(-1)} aria-label="上一家店"><Icon id="left" /></button>
          {LEVELS.slice(shop * 5, shop * 5 + 5).map((l) => {
            const open = canEnter(l.id);
            return (
              <button key={l.id} className={`st st${shop + 1} ${l.id === level ? 'on' : ''} ${open ? '' : 'lock'}`} onClick={() => { sfx.tap(); if (open) setLevel(l.id); else showToast('先过前一关'); }} aria-label={`第 ${l.id} 关${hasCrown(l.id) ? '，难一档过了' : ''}`}>
                {hasCrown(l.id) && <Crown on />}
                <b>{l.id}</b>
                <span>{open ? [1, 2, 3].map((i) => <Star key={i} on={(save.stars[l.id] ?? 0) >= i} />) : <Icon id="lock" />}</span>
              </button>
            );
          })}
          <button className="turn-r" onClick={() => turn(1)} aria-label="下一家店"><Icon id="right" /></button>
        </div>
        {hardOk ? (
          <div className="grade" role="radiogroup" aria-label="难度">
            <button role="radio" aria-checked={!hard} className={hard ? '' : 'on'} onClick={() => { sfx.tap(); setHard(false); }}><b>普通</b></button>
            <button role="radio" aria-checked={hard} className={`hard ${hard ? 'on' : ''}`} onClick={() => { sfx.tap(); setHard(true); }}>
              <Crown on={hasCrown(level)} />
              <span><b>难一档{twist && <i>{twist.name}</i>}</b>{twist && <small>{twist.desc}</small>}</span>
            </button>
          </div>
        ) : !fresh && (next || hardExists()) && (
          <p className="road">
            {next && <span><Icon id={next.icon} />{next.text}</span>}
            {hardExists() && <span><Crown on={false} />过关开难一档</span>}
          </p>
        )}
        {!fresh && <Goals />}
        {saved ? (
          <div className="goon">
            <button className="btn go big start" onClick={go(cont)}>
              接着打
              <small>{runName()} · 第 {saved.wave} 波</small>
            </button>
            <button className="btn quiet" onClick={() => { sfx.tap(); setAsk({ want: other ? 'level' : null }); }}>{other ? (hard ? '打难一档' : `打第 ${level} 关`) : '不要了'}</button>
          </div>
        ) : (
          <button className={`btn go big start ${hard ? 'hard' : ''}`} disabled={!canEnter(level)} onClick={go(() => begin('level'))}>
            {canEnter(level) ? (fresh ? '开门营业' : hard ? `第 ${level} 关 · 难一档` : `开始第 ${level} 关`) : '先过前一关'}
            {help > 0 && <small>街坊帮忙，开局多 ¥{help}</small>}
          </button>
        )}
        {!fresh && (
          <div className="modes">
            <button className={played ? '' : 'ping'} onClick={go(() => begin('daily'))}>
              <b><Icon id="day" />每日</b><span>{half ? '接着打' : played ? `今天 ${save.daily.wave} 波` : <>{days > 1 ? `第 ${days} 天` : '来一局'}<i> +{10 + 5 * Math.min(6, days)}</i></>}</span>
            </button>
            <button className={endlessOpen() ? '' : 'lock'} onClick={() => { if (endlessOpen()) go(() => begin('endless'))(); else showToast('过了第 5 关就开放'); }}>
              <b><Icon id="loop" />无尽</b><span>{!endlessOpen() ? '过第 5 关' : save.endless ? `最好 ${save.endless} 波` : '能撑多久'}</span>
            </button>
            <button className={upgradable ? 'ping' : ''} onClick={() => { sfx.tap(); setPage('deck'); }}>
              <b><Icon id="shelf" />货架</b><span>{save.tickets} 张券</span>
            </button>
            <button onClick={() => { sfx.tap(); setPage('dex'); }}>
              <b><Icon id="book" />图鉴</b><span>见过 {seen}/{KIND_IDS.length}</span>
            </button>
          </div>
        )}
      </div>
      <button className="mute" onClick={toggleMusic} aria-label="声音开关"><Icon id={music ? 'sound' : 'mute'} /></button>
      {ask && saved && <RunAsk want={ask.want} level={level} hard={hard} close={() => setAsk(null)} cont={go(cont)} />}
      {page === 'deck' && <Shelves close={() => setPage(null)} />}
      {page === 'dex' && <Dex close={() => setPage(null)} />}
    </div>
  );
}

/** 还有一局没打完：接着打，还是不要了开新的。点外面就当没点过 */
function RunAsk({ want, level, hard, close, cont }: { want: Mode | null; level: number; hard: boolean; close: () => void; cont: () => void }) {
  const day = savedDay();
  const old = day === null ? '' : dayWord(day);
  const stale = want === 'daily' && !!old;
  const fresh = () => {
    dropOld();
    close();
    if (!want) return;
    sfx.unlock();
    sfx.bell();
    if (want === 'level') startLevel(level, hard);
    else useStore.getState().start(want);
  };
  return (
    <div className="veil mid ask-run" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet" role="dialog" aria-label="还有一局没打完">
        <h2>{runName()}还没打完<small>第 {savedRun()?.wave} 波</small></h2>
        <p>{stale ? `接着打，成绩算${old}的，今天的回头还能打。` : '只能留着一局。不要了，就当场结账。'}</p>
        <div className="btns">
          <button className="btn" onClick={fresh}>{stale ? '打今天的' : want ? '不要了，开新的' : '不要了'}</button>
          <button className="btn go big wide" onClick={cont}>接着打</button>
        </div>
      </div>
    </div>
  );
}
