import { eventOf } from '../game/events';
import { useEffect, useState } from 'react';
import { sfx } from '../audio/sfx';
import { LEVELS, LEVEL_NAME } from '../game/catalog';
import { starCount, totalDays } from '../game/engine';
import { getSave } from '../game/persistence';
import { PROMOS } from '../game/promo';
import { nextTier } from '../game/progress';
import { stageDef, STAGES } from '../game/stages';
import { bestKey, useStore } from '../game/store';
import { GoodsIcon } from './Goods';
import { useRoll, yuan } from './Hud';
import { snap } from './Photo';
import { Icon, Star } from './icons';
import { ShareButton } from './Share';
import { whatsNew } from './news';
import { Thumb } from './Thumb';

export function PromoPick() {
  const game = useStore((s) => s.game);
  const pick = useStore((s) => s.pick);
  if (!game?.promoOffer) return null;
  const news = whatsNew(game);
  return (
    <div className="veil">
      <div className="sheet">
        <h2>第 {game.day} 天，挑一项本事</h2>
        <p>{game.stage > 0 ? '选了就一直有效，直到这一关结束。' : '选了就一直有效。'}</p>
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
  const got = starCount(game);
  const next = game.stage > 0 ? stageDef(game.stage).stars.find((n) => game.totalRevenue < n) : undefined;
  const tier = game.stage === 0 ? nextTier(game.storeLevel) : null;
  const day = game.lastReport?.day ?? game.day;
  const rate = r.expected > 0 ? r.revenue / r.expected : 1;
  const praise = r.lost === 0 && r.served > 0 ? '一位顾客都没空手走' : rate >= 1.2 ? '生意红火' : rate >= 0.8 ? '还不错' : '货架空了好几次';
  const tomorrow = game.finished ? null : eventOf(game.seed, game.day);
  const news = game.finished ? null : whatsNew(game);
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
              <em>
                {g.goods && <GoodsIcon id={g.goods} />}
                {g.label}
              </em>
              <b>{g.done ? `+${yuan(g.reward)}` : '没完成'}</b>
            </span>
          ))}
        </div>
        {game.stage === 0 && (
          <div className="stars">
            <span>{tier ? `再赚 ${yuan(tier.need - game.totalRevenue)} 就能扩成${tier.name}` : `已经是最大的店，累计赚了 ${yuan(game.totalRevenue)}`}</span>
          </div>
        )}
        {game.stage > 0 && <div className="stars">
          {[0, 1, 2].map((i) => (
            <Star key={i} on={got > i} />
          ))}
          <span>{next ? `${game.finished ? '差' : '再赚'} ${yuan(next - game.totalRevenue)} ${game.finished ? '就有' : '得'}第 ${got + 1} 颗星` : '三颗星都拿到了'}</span>
        </div>}
        {r.order && <p className="news">{r.order.ok ? `推车大客户的单子配齐了，多赚 ${yuan(r.order.bonus)}` : '推车大客户没买齐，备好货再等他来'}</p>}
        {r.saves > 0 && !r.order && <p className="news">救场 {r.saves} 次，顾客等到了货，多给了小费</p>}
        {tomorrow && (
          <p className="today">
            <b>明天{tomorrow.name}</b>
            {tomorrow.desc}
          </p>
        )}
        {news && !game.promoOffer && <p className="news">{news}</p>}
        {game.stage === 0 && (
          <div className="btns">
            <ShareButton game={game} />
          </div>
        )}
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
  const goStage = useStore((s) => s.goStage);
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
  const best = getSave().best[bestKey(game)];
  const more = game.mode === 'chapter' && got > 0 && game.stage < STAGES.length ? stageDef(game.stage + 1) : null;
  return (
    <div className="veil">
      <div className="sheet finish">
        <h2>
          {stage.name}，{totalDays(game)} 天做完了
        </h2>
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
        {game.mode === 'chapter' && got === 0 && game.stage < STAGES.length && <p className="news">拿到一颗星，就能开第 {game.stage + 1} 关</p>}
        {more && (
          <button className="btn go big" onClick={() => goStage(more.id)}>
            去第 {more.id} 关 {more.name}
          </button>
        )}
        <div className="btns">
          <button className="btn" onClick={toMenu}>
            回首页
          </button>
          <button className="btn" onClick={snap}>
            拍照
          </button>
          <ShareButton game={game} />
          <button className={`btn wide ${more ? '' : 'go'}`} onClick={() => startGame(game.mode, game.stage)}>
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
            <b>推车大客户：</b>第 3 天起会来，照着单子买三样货。这几架别断货，配齐了整单多赚八成。
          </li>
          <li>
            <b>七天拿星：</b>累计赚得越多，星越多。拿到一颗就开下一关，每关都有新货架。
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
