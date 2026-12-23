import { eventOf } from '../game/events';
import { useEffect, useState } from 'react';
import { sfx } from '../audio/sfx';
import { LEVELS, LEVEL_NAME } from '../game/catalog';
import { starCount, totalDays } from '../game/engine';
import { getSave } from '../game/persistence';
import { PROMOS } from '../game/promo';
import { stageDef } from '../game/stages';
import { useStore } from '../game/store';
import { useRoll, yuan } from './Hud';
import { Icon, Star } from './icons';
import { whatsNew } from './news';
import { Thumb } from './Thumb';

export function PromoPick() {
  const game = useStore((s) => s.game);
  const pick = useStore((s) => s.pick);
  if (!game?.promoOffer) return null;
  const news = whatsNew(game.day, game.stage);
  return (
    <div className="veil">
      <div className="sheet">
        <h2>第 {game.day} 天，挑一项本事</h2>
        <p>选了就一直有效，直到这一关结束。</p>
        <div className="promos">
          {game.promoOffer.map((id) => (
            <button
              key={id}
              onClick={() => {
                sfx.bell();
                pick(id);
              }}
            >
              <b>{PROMOS[id].name}</b>
              <span>{PROMOS[id].desc}</span>
            </button>
          ))}
        </div>
        {news && <p className="news">{news}</p>}
      </div>
    </div>
  );
}

export function Report() {
  const game = useStore((s) => s.game);
  const r = useStore((s) => s.result);
  const nextDay = useStore((s) => s.nextDay);
  const money = useRoll(r?.revenue ?? 0, 900);
  if (!game || !r) return null;
  const stage = stageDef(game.stage || 1);
  const got = starCount(game);
  const next = stage.stars.find((n) => game.totalRevenue < n);
  const day = game.lastReport?.day ?? game.day;
  const rate = r.expected > 0 ? r.revenue / r.expected : 1;
  const praise = r.lost === 0 && r.served > 0 ? '一位顾客都没空手走' : rate >= 1.2 ? '生意红火' : rate >= 0.8 ? '还不错' : '货架空了好几次';
  const next1 = game.finished ? null : eventOf(game.seed, game.day);
  const news = game.finished ? null : whatsNew(game.day, game.stage);
  return (
    <div className="veil">
      <div className="sheet">
        <h2>第 {day} 天打烊</h2>
        <p>{praise}</p>
        <div className="money">{yuan(money)}</div>
        <div className="facts">
          <div>
            <b>{r.served}</b>
            <span>结账顾客</span>
          </div>
          <div>
            <b>×{r.bestCombo}</b>
            <span>最高连补</span>
          </div>
          <div className={r.lost > 0 ? 'bad' : ''}>
            <b>{r.lost}</b>
            <span>{r.lost > 0 ? `断货少赚 ${yuan(r.lostValue)}` : '次断货'}</span>
          </div>
        </div>
        <div className="tasks">
          {r.goals.map((g) => (
            <span key={g.label} className={g.done ? 'done' : 'fail'}>
              {g.label}
              <b>{g.done ? `+${yuan(g.reward)}` : '没完成'}</b>
            </span>
          ))}
        </div>
        <div className="stars">
          {[0, 1, 2].map((i) => (
            <Star key={i} on={got > i} />
          ))}
          <span>{next ? `${game.finished ? '差' : '再赚'} ${yuan(next - game.totalRevenue)} ${game.finished ? '就有' : '得'}第 ${got + 1} 颗星` : '三颗星都拿到了'}</span>
        </div>
        {r.saves > 0 && <p className="news">救场 {r.saves} 次，顾客等到了货，多给了小费</p>}
        {next1 && (
          <p className="today">
            <b>明天{next1.name}</b>
            {next1.desc}
          </p>
        )}
        {news && !game.promoOffer && <p className="news">{news}</p>}
        <button className="btn go big" onClick={nextDay}>
          {game.finished ? '看这一关的成绩' : `去第 ${game.day} 天`}
        </button>
      </div>
    </div>
  );
}

export function Finish() {
  const game = useStore((s) => s.game);
  const startGame = useStore((s) => s.startGame);
  const toMenu = useStore((s) => s.toMenu);
  const got = game ? starCount(game) : 0;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= got) return;
    const id = setTimeout(() => {
      sfx.star(shown);
      setShown(shown + 1);
    }, 480);
    return () => clearTimeout(id);
  }, [shown, got]);
  const total = useRoll(game?.totalRevenue ?? 0, 1200);
  if (!game) return null;
  const stage = stageDef(game.stage || 1);
  const next = stage.stars[got];
  const golds = game.placements.filter((p) => p.level === 4).length;
  const best = getSave().best[`${game.mode}-${game.stage}`];
  return (
    <div className="veil">
      <div className="sheet finish">
        <h2>{totalDays(game)} 天做完了</h2>
        <div className="big-stars">
          {[0, 1, 2].map((i) => (
            <Star key={i} on={shown > i} pop={shown > i} />
          ))}
        </div>
        <p>七天一共赚了</p>
        <div className="money">{yuan(total)}</div>
        <p>
          {golds > 0 ? `升出了 ${golds} 件黄金货架。` : ''}
          {next ? `三星要 ${yuan(stage.stars[2])}，下一颗还差 ${yuan(next - game.totalRevenue)}。` : '三颗星全拿下。'}
          {best && best.revenue > game.totalRevenue ? `你的最高纪录是 ${yuan(best.revenue)}。` : ''}
        </p>
        <div className="btns">
          <button className="btn" onClick={toMenu}>
            回首页
          </button>
          <button className="btn go wide" onClick={() => startGame(game.mode)}>
            再来一局
          </button>
        </div>
      </div>
    </div>
  );
}

export function Help() {
  const open = useStore((s) => s.helpOpen);
  const screen = useStore((s) => s.screen);
  const musicOn = useStore((s) => s.musicOn);
  const toggleMusic = useStore((s) => s.toggleMusic);
  const toMenu = useStore((s) => s.toMenu);
  const setHelp = useStore((s) => s.setHelp);
  if (!open) return null;
  return (
    <div className="veil" onClick={() => setHelp(false)}>
      <div className="sheet help" onClick={(e) => e.stopPropagation()}>
        <h2>怎么玩</h2>
        <ol>
          <li>
            <b>摆货架：</b>点卡片，拖到想放的地方。地砖越橙，路过的人越多。
          </li>
          <li>
            <b>开门补货：</b>货架空了会冒气泡，点它就补满。顾客正等着时补上算救场，有小费；连补 5 次送一箱货。
          </li>
          <li>
            <b>升级货架：</b>点店里的货架，花钱升级。每一级样子都不同，黄金货架会发光，还能放「金光大促」。
          </li>
          <li>
            <b>七天拿星：</b>累计赚得越多，星越多，最多三颗。
          </li>
        </ol>
        <div className="ladder">
          {LEVELS.map((l) => (
            <div key={l} className={`rung lv${l}`}>
              <Thumb typeId="double-gondola" level={l} />
              <b>{LEVEL_NAME[l - 1]}</b>
            </div>
          ))}
        </div>
        <p className="note">镜头会自己跟着跑，手指一拖就停，右边的「自动」可以关掉。双指缩放，长按货架可以挪走。</p>
        <div className="btns">
          {screen !== 'menu' && (
            <button className="btn icon" onClick={toMenu}>
              <Icon id="home" />
              首页
            </button>
          )}
          <button className="btn icon" onClick={toggleMusic}>
            <Icon id={musicOn ? 'sound' : 'mute'} />
            声音{musicOn ? '开' : '关'}
          </button>
          <button className="btn go wide" onClick={() => setHelp(false)}>
            {screen === 'menu' ? '知道了' : '接着玩'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Menu() {
  const startGame = useStore((s) => s.startGame);
  const resume = useStore((s) => s.resume);
  const setHelp = useStore((s) => s.setHelp);
  const [asking, setAsking] = useState(false);
  const save = getSave();
  const run = save.runs.chapter;
  const day = run ? run.actions.filter((a) => a.kind === 'open').length + 1 : 0;
  const stage = stageDef(1);
  const live = !!run && day <= stage.days;
  const best = save.best['chapter-1'];
  const start = () => {
    sfx.unlock();
    startGame('chapter');
    if (!save.helpSeen) setHelp(true);
  };
  return (
    <div className="menu">
      <div className="title">
        <h1>润达便利店</h1>
        <p>摆货架，抢补货，七天做成旺铺</p>
      </div>
      <div className="menu-box">
        <div className="chap">
          <div>
            <b>第 1 关 {stage.name}</b>
            <span>{best ? `最高 ${yuan(best.revenue)}` : `七天赚 ${yuan(stage.stars[0])} 就有一颗星`}</span>
          </div>
          <div className="stars">
            {[0, 1, 2].map((i) => (
              <Star key={i} on={(best?.stars ?? 0) > i} />
            ))}
          </div>
        </div>
        {live ? (
          <>
            <button
              className="btn go big"
              onClick={() => {
                sfx.unlock();
                resume('chapter');
              }}
            >
              继续第 {day} 天
            </button>
            {asking ? (
              <div className="btns">
                <button className="btn" onClick={() => setAsking(false)}>
                  先不了
                </button>
                <button className="btn warn wide" onClick={start}>
                  放弃这局，重新开
                </button>
              </div>
            ) : (
              <button className="btn" onClick={() => setAsking(true)}>
                重新开一局
              </button>
            )}
          </>
        ) : (
          <button className="btn go big" onClick={start}>
            开始
          </button>
        )}
        <p className="small">3D 新版试玩第 2 版，先开放第 1 关。润达货架出品</p>
      </div>
    </div>
  );
}
