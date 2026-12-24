import { useState } from 'react';
import { sfx } from '../audio/sfx';
import { KIND_IDS, KINDS } from '../game/kinds';
import { LEVELS, levelDef, SHOP_NAME } from '../game/levels';
import { dailySeed } from '../game/rng';
import { canEnter, canUse, endlessOpen, getSave, RANK_MAX, rankPrice, totalStars } from '../game/save';
import { deckNow, useStore } from '../game/store';
import { Icon, Star } from './icons';
import { GuestIcon, Thumb } from './bits';

export function Menu() {
  const level = useStore((s) => s.level);
  const music = useStore((s) => s.music);
  useStore((s) => s.tick);
  const { setLevel, start, toggleMusic, showToast } = useStore.getState();
  const [shelves, setShelves] = useState(false);
  const save = getSave();
  const shop = Math.floor((level - 1) / 5);
  const def = levelDef(level);
  const daily = save.daily.seed === dailySeed() ? save.daily.wave : 0;
  const turn = (d: number) => {
    sfx.tap();
    setLevel(((shop + d + 4) % 4) * 5 + 1);
  };
  const upgradable = KIND_IDS.some((k) => canUse(k, level) && (save.ranks[k] ?? 0) < RANK_MAX && save.tickets >= rankPrice(save.ranks[k] ?? 0));
  return (
    <div className="menu">
      <div className="title">
        <h1>润达便利店</h1>
        <p>合成货架，守住口碑</p>
      </div>
      <div className="menu-box" data-inset="bottom">
        <div className="shop-turn">
          <button onClick={() => turn(-1)} aria-label="上一家店">‹</button>
          <b>{SHOP_NAME[def.theme]}<small>{totalStars()} / {LEVELS.length * 3} 颗星</small></b>
          <button onClick={() => turn(1)} aria-label="下一家店">›</button>
        </div>
        <div className="stages">
          {LEVELS.slice(shop * 5, shop * 5 + 5).map((l) => {
            const open = canEnter(l.id);
            return (
              <button key={l.id} className={`st${shop + 1} ${l.id === level ? 'on' : ''} ${open ? '' : 'lock'}`} onClick={() => { sfx.tap(); if (open) setLevel(l.id); else showToast('先过前一关'); }}>
                <b>{l.id}</b>
                <span>{open ? [1, 2, 3].map((i) => <Star key={i} on={(save.stars[l.id] ?? 0) >= i} />) : '未开'}</span>
              </button>
            );
          })}
        </div>
        <div className="brief">
          <div><b>{def.name}</b><span className="cast">{def.cast.map((k) => <GuestIcon key={k} kind={k} />)}</span></div>
          <p>{def.hint}</p>
        </div>
        <button className="btn go big" disabled={!canEnter(level)} onClick={() => { sfx.unlock(); sfx.bell(); start('level', level); }}>开始第 {level} 关</button>
        <div className="modes">
          <button onClick={() => { sfx.unlock(); start('daily'); }}><b>每日挑战</b><span>{daily ? `今天 ${daily} 波` : '人人同一局'}</span></button>
          <button className={endlessOpen() ? '' : 'lock'} onClick={() => { if (endlessOpen()) { sfx.unlock(); start('endless'); } else showToast('过了第 5 关就开放'); }}><b>无尽营业</b><span>{save.endless ? `最好 ${save.endless} 波` : '看能撑多久'}</span></button>
          <button className={upgradable ? 'ping' : ''} onClick={() => { sfx.tap(); setShelves(true); }}><b>我的货架</b><span>{save.tickets} 张券</span></button>
        </div>
      </div>
      <button className="mute" onClick={toggleMusic} aria-label="声音开关"><Icon id={music ? 'sound' : 'mute'} /></button>
      {shelves && <Shelves close={() => setShelves(false)} />}
    </div>
  );
}

/** 选四种带进店，用升级券练熟练度 */
function Shelves({ close }: { close: () => void }) {
  useStore((s) => s.tick);
  const { toggleDeck, rankUp, showToast } = useStore.getState();
  const level = useStore((s) => s.level);
  const deck = deckNow(level);
  const save = getSave();
  return (
    <div className="veil shelves" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet">
        <h2>带哪四种货架<small>{save.tickets} 张升级券</small></h2>
        <div className="kinds">
          {KIND_IDS.map((k) => {
            const d = KINDS[k];
            const open = canUse(k, level);
            const rank = save.ranks[k] ?? 0;
            const price = rankPrice(rank);
            const on = deck.includes(k);
            return (
              <div key={k} className={`${on ? 'on' : ''} ${open ? '' : 'lock'}`}>
                <button className="pick" onClick={() => { sfx.tap(); toggleDeck(k); }} aria-pressed={on}>
                  <Thumb kind={k} tier={open ? 3 : 1} />
                  <b>{d.name}{rank > 0 && <em>+{rank * 5}%</em>}</b>
                  <span>{open ? d.role : `第 ${d.from} 关解锁`}</span>
                </button>
                {open && (rank < RANK_MAX ? (
                  <button className={`up ${save.tickets >= price ? 'can' : ''}`} onClick={() => { if (rankUp(k)) sfx.upgrade(2); else { sfx.no(); showToast('升级券不够，再打几局'); } }}>升级 {price} 券</button>
                ) : <i className="up">练满了</i>)}
              </div>
            );
          })}
        </div>
        <button className="btn go big" onClick={close}>就带这几种</button>
      </div>
    </div>
  );
}
