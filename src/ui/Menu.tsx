import { useState } from 'react';
import { sfx } from '../audio/sfx';
import { ALBUM_SIZE, albumSet } from '../game/album';
import { getSave, runKey } from '../game/persistence';
import { dailyNumber, dailySeed } from '../game/rng';
import { shareTitle } from '../game/share';
import { dailyStage, STAGES, stageDef } from '../game/stages';
import { canEnter, furthestStage, liveDay, starsOf, useStore } from '../game/store';
import type { GameMode } from '../game/types';
import { yuan } from './Hud';
import { Icon, Star } from './icons';

const TABS: { id: GameMode; name: string }[] = [
  { id: 'chapter', name: '闯关' },
  { id: 'daily', name: '每日挑战' },
  { id: 'endless', name: '自由经营' },
];

export function Menu() {
  const startGame = useStore((s) => s.startGame);
  const resume = useStore((s) => s.resume);
  const setHelp = useStore((s) => s.setHelp);
  const showAlbum = useStore((s) => s.setAlbum);
  const stageId = useStore((s) => s.menuStage);
  const setStage = useStore((s) => s.setMenuStage);
  const toast = useStore((s) => s.showToast);
  const [tab, setTab] = useState<GameMode>(() => useStore.getState().game?.mode ?? 'chapter');
  const [chosen, setChosen] = useState(() => (tab === 'chapter' ? stageId : furthestStage()));
  const [asking, setAsking] = useState(false);
  const save = getSave();
  const today = dailySeed();
  const stage = stageDef(tab === 'daily' ? dailyStage(today) : chosen);
  const key = runKey(tab, chosen);
  const day = liveDay(save.runs[key], tab === 'daily' ? today : undefined);
  const best = save.best[tab === 'chapter' ? `chapter-${chosen}` : tab === 'daily' ? `daily-${today}` : 'endless'];

  const open = (t: GameMode) => {
    sfx.tap();
    setTab(t);
    setAsking(false);
    setStage(t === 'daily' ? dailyStage(today) : t === 'endless' ? 1 : chosen);
  };
  const choose = (id: number) => {
    if (!canEnter(id)) {
      sfx.no();
      toast(`先在第 ${id - 1} 关拿到一颗星`);
      return;
    }
    sfx.tap();
    setChosen(id);
    setStage(id);
    setAsking(false);
  };
  const start = () => {
    sfx.unlock();
    startGame(tab, chosen);
    if (!save.helpSeen) setHelp(true);
  };

  return (
    <div className="menu">
      <div className="title">
        <h1>润达便利店</h1>
        <p>摆货架，抢补货，把小店做成旺铺</p>
      </div>
      <div className="menu-box" data-inset="bottom">
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={tab === t.id ? 'on' : ''} onClick={() => open(t.id)}>
              {t.name}
            </button>
          ))}
        </div>
        {tab === 'chapter' && (
          <div className="stages">
            {STAGES.map((s) => {
              const ok = canEnter(s.id);
              const got = starsOf(s.id);
              return (
                <button key={s.id} className={`st${s.id} ${chosen === s.id ? 'on' : ''} ${ok ? '' : 'lock'}`} onClick={() => choose(s.id)} aria-label={`第 ${s.id} 关 ${s.name}${ok ? '' : '，还没解锁'}`}>
                  <b>{s.id}</b>
                  <span>{ok ? [0, 1, 2].map((i) => <Star key={i} on={got > i} />) : '未解锁'}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="chap">
          <div>
            <b>{tab === 'endless' ? '从小卖部开到旗舰店' : tab === 'daily' ? `第 ${dailyNumber(today)} 期 ${stage.name}` : `第 ${stage.id} 关 ${stage.name}`}</b>
            <span>{tab === 'endless' ? '不限天数，赚够了就扩店，最多扩四次' : tab === 'daily' ? '今天人人同一家店、同一副牌' : stage.blurb}</span>
          </div>
          {best ? <em>最高 {yuan(best.revenue)}</em> : tab !== 'endless' && <em>{yuan(stage.stars[0])} 一颗星</em>}
        </div>
        {day > 0 ? (
          <div className="btns">
            {asking ? (
              <>
                <button className="btn" onClick={() => setAsking(false)}>
                  先不了
                </button>
                <button className="btn warn wide" onClick={start}>
                  放弃这局，重新开
                </button>
              </>
            ) : (
              <>
                <button className="btn" onClick={() => setAsking(true)}>
                  重新开
                </button>
                <button
                  className="btn go wide"
                  onClick={() => {
                    sfx.unlock();
                    resume(key);
                  }}
                >
                  继续第 {day} 天
                </button>
              </>
            )}
          </div>
        ) : (
          <button className="btn go big" onClick={start}>
            开始
          </button>
        )}
        <div className="foot">
          <button className="text-btn" onClick={() => showAlbum(true)}>
            <Icon id="book" />
            货架图鉴 {albumSet().size}/{ALBUM_SIZE}
          </button>
          <p className="small">润达货架出品</p>
        </div>
      </div>
    </div>
  );
}

/** 打开别人分享的链接：看看人家的店，然后开自己的 */
export function Visit() {
  const game = useStore((s) => s.game);
  const toMenu = useStore((s) => s.toMenu);
  if (!game) return null;
  return (
    <section className="panel visit" data-inset="bottom">
      <div className="panel-head">
        <b>你在逛朋友的店</b>
      </div>
      <p className="note">{shareTitle(game).replace('润达便利店 ', '')}</p>
      <button
        className="btn go big"
        onClick={() => {
          sfx.unlock();
          history.replaceState(null, '', location.pathname + location.search);
          toMenu();
        }}
      >
        我也开一家
      </button>
    </section>
  );
}
