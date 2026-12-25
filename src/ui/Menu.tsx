import { useState } from 'react';
import { sfx } from '../audio/sfx';
import { KIND_IDS } from '../game/kinds';
import { LEVELS, levelDef, SHOP_NAME } from '../game/levels';
import { dailySeed } from '../game/rng';
import { canEnter, canUse, endlessOpen, getSave, helpFor, RANK_MAX, rankPrice, totalStars } from '../game/save';
import { nextStreak, useStore, type Mode } from '../game/store';
import { dropRun, resume, savedRun } from './contract';
import { GuestIcon } from './bits';
import { Dex, Shelves } from './Shelves';
import { Goals } from './Goals';
import { Icon, Star } from './icons';


export function Menu() {
  const level = useStore((s) => s.level);
  const music = useStore((s) => s.music);
  useStore((s) => s.tick);
  const { setLevel, start, toggleMusic, showToast } = useStore.getState();
  const [sure, setSure] = useState(false);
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
  // 挑了别的关：旁边那个小按钮就是“换成那一关”
  const other = !!saved && canEnter(level) && !(saved.mode === 'level' && saved.level === level);
  const drop = () => {
    dropRun();
    setSure(false);
    useStore.setState((s) => ({ tick: s.tick + 1 }));
  };
  /** 开新的一局：打到一半的那局先结账；挑中的正是它，就接着打 */
  const begin = (mode: Mode) => {
    if (saved?.mode === mode && mode !== 'level') {
      resume();
      return;
    }
    if (saved) dropRun();
    start(mode, mode === 'level' ? level : undefined);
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
          {fresh ? <span className="cast">{def.cast.map((k) => <GuestIcon key={k} kind={k} />)}</span> : <span className="sum"><Star on />{totalStars()}/{LEVELS.length * 3}</span>}
        </div>
        {!fresh && <p className="hint-line">{def.hint}</p>}
        <div className="stages">
          <button className="turn-l" onClick={() => turn(-1)} aria-label="上一家店"><Icon id="left" /></button>
          {LEVELS.slice(shop * 5, shop * 5 + 5).map((l) => {
            const open = canEnter(l.id);
            return (
              <button key={l.id} className={`st st${shop + 1} ${l.id === level ? 'on' : ''} ${open ? '' : 'lock'}`} onClick={() => { sfx.tap(); if (open) setLevel(l.id); else showToast('先过前一关'); }} aria-label={`第 ${l.id} 关`}>
                <b>{l.id}</b>
                <span>{open ? [1, 2, 3].map((i) => <Star key={i} on={(save.stars[l.id] ?? 0) >= i} />) : <Icon id="lock" />}</span>
              </button>
            );
          })}
          <button className="turn-r" onClick={() => turn(1)} aria-label="下一家店"><Icon id="right" /></button>
        </div>
        {!fresh && <Goals />}
        {saved ? (
          <div className="goon">
            <button className="btn go big start" onClick={go(() => resume() || drop())}>
              接着打
              <small>{saved.mode === 'level' ? `第 ${saved.level} 关` : saved.mode === 'daily' ? '每日挑战' : '无尽营业'} 第 {saved.wave} 波</small>
            </button>
            <button className={`btn quiet ${sure ? 'warn' : ''}`} onClick={() => (sure ? (other ? go(() => begin('level'))() : drop()) : setSure(true))}>
              {sure ? '那局不要了？' : other ? `打第 ${level} 关` : '不要了'}
            </button>
          </div>
        ) : (
          <button className="btn go big start" disabled={!canEnter(level)} onClick={go(() => begin('level'))}>
            {canEnter(level) ? (fresh ? '开门营业' : `开始第 ${level} 关`) : '先过前一关'}
            {help > 0 && <small>街坊帮衬，开局多 ¥{help}</small>}
          </button>
        )}
        {!fresh && (
          <div className="modes">
            <button className={played ? '' : 'ping'} onClick={go(() => begin('daily'))}>
              <b><Icon id="day" />每日</b><span>{played ? `今天 ${save.daily.wave} 波` : <>连{days}天<i> +{10 + 5 * Math.min(6, days)}</i></>}</span>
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
      {page === 'deck' && <Shelves close={() => setPage(null)} />}
      {page === 'dex' && <Dex close={() => setPage(null)} />}
    </div>
  );
}
