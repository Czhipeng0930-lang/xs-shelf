import { FIXTURES, LEVELS, LEVEL_NAME, LEVEL_PERK, LEVEL_REVENUE, LEVEL_STOCK, MAX_LEVEL } from '../game/catalog';
import { eventOf, eventRate } from '../game/events';
import { canOpen, canUpgrade, checkoutCount, checkoutCost, priceOf, quotaLeft, upgradeFixture, type GameState } from '../game/engine';
import { goalsFor } from '../game/rush';
import { CHECKOUT_UID, draftPreview, useStore } from '../game/store';
import type { Placement } from '../game/types';
import { sfx } from '../audio/sfx';
import { GoodsIcon } from './Goods';
import { yuan } from './Hud';
import { Icon } from './icons';
import { Thumb } from './Thumb';

/** 开门前的底部面板：选卡 / 摆放中 / 选中货架，三种状态 */
export function Prep() {
  const game = useStore((s) => s.game);
  const draft = useStore((s) => s.draft);
  const selectedId = useStore((s) => s.selectedId);
  if (!game || game.promoOffer) return null;
  const sel = selectedId ? game.placements.find((p) => p.id === selectedId) : null;
  return (
    <section className="panel" data-inset="bottom">
      {draft ? <Placing /> : sel ? <Selected game={game} p={sel} /> : <Cards game={game} />}
    </section>
  );
}

function Cards({ game }: { game: GameState }) {
  const pickCard = useStore((s) => s.pickCard);
  const rerollHand = useStore((s) => s.rerollHand);
  const startRush = useStore((s) => s.startRush);
  const event = eventOf(game.seed, game.day);
  const quota = quotaLeft(game);
  const noDesk = checkoutCount(game) === 0;
  const goals = goalsFor(game);
  const ready = canOpen(game).ok;
  const crowded = game.preview.queueLoss > 0;
  const cheapest = game.hand.length ? Math.min(...game.hand.map((c) => priceOf(game, c.typeId, 1))) : Infinity;
  const canUp = game.placements.some((p) => canUpgrade(game, p.id).ok);
  const placed = game.placements.filter((p) => p.typeId !== 'checkout').length;
  const nudge = !noDesk && placed > 0 && (quota <= 0 || game.coins < cheapest) && !canUp;

  const tip = noDesk
    ? '先放收银台，第一台免费'
    : placed === 0
      ? '点一张卡，拖到橙色地砖旁边'
      : game.preview.deadFaces > 0
        ? '有货架被挡住了，点它挪一挪'
        : crowded
          ? '收银台忙不过来，再加一台'
          : quota > 0 && game.coins >= cheapest
            ? `今天还能摆 ${quota} 件`
            : canUp
              ? '钱够了，点店里的货架可以升级'
              : '摆好了，开门赚钱吧';

  return (
    <>
      <div className="panel-head">
        <b>{tip}</b>
        <button className="text-btn" onClick={rerollHand} disabled={game.rerollsLeft <= 0 || quota <= 0}>
          <Icon id="dice" />
          换一批 {game.rerollsLeft}
        </button>
      </div>
      {event && (
        <p className="today">
          <b>{event.name}</b>
          {event.desc}
        </p>
      )}
      <div className="cards">
        {(noDesk || crowded) && (
          <button className="card must" onClick={() => pickCard(CHECKOUT_UID)}>
            <Thumb typeId="checkout" level={1} />
            <b>收银台</b>
            <i>{checkoutCost(game) === 0 ? '免费' : yuan(checkoutCost(game))}</i>
          </button>
        )}
        {game.hand.map((c) => {
          const price = priceOf(game, c.typeId, c.level);
          return (
            <button key={c.uid} className={`card ${game.coins < price || quota <= 0 ? 'off' : ''}`} onClick={() => pickCard(c.uid)}>
              <Thumb typeId={c.typeId} level={c.level} variant={c.variant} />
              {eventRate(event, c.typeId, c.variant) > 1 && <em className="hot">今天好卖</em>}
              <b>{FIXTURES[c.typeId].name}</b>
              <i>{yuan(price)}</i>
            </button>
          );
        })}
      </div>
      <div className="panel-foot">
        <div className="aims">
          <span>今日目标</span>
          {goals.map((g) => (
            <b key={g.label}>
              {g.goods && <GoodsIcon id={g.goods} />}
              {g.label}
            </b>
          ))}
        </div>
        <button className={`btn go big ${nudge ? 'nudge' : ''} ${ready ? '' : 'off'}`} onClick={startRush}>
          开门营业
          <small>{ready ? `预计 ${yuan(game.preview.total)}` : '还差收银台'}</small>
        </button>
      </div>
    </>
  );
}

function Placing() {
  const game = useStore((s) => s.game);
  const draft = useStore((s) => s.draft);
  const rot = useStore((s) => s.rot);
  const selectedUid = useStore((s) => s.selectedUid);
  const rotate = useStore((s) => s.rotate);
  const cancel = useStore((s) => s.cancelDraft);
  const confirm = useStore((s) => s.confirmDraft);
  const pv = draftPreview({ game, draft, rot, selectedUid });
  if (!pv || !game) return null;
  const def = FIXTURES[pv.typeId];
  const desk = pv.typeId === 'checkout';
  const price = pv.kind === 'place' ? priceOf(game, pv.typeId, pv.level) : 0;
  return (
    <div className="placing">
      <div className="placing-top">
        <Thumb typeId={pv.typeId} level={pv.level} variant={pv.variant} />
        <div>
          <b>{def.name}</b>
          {!pv.ok ? (
            <em className="bad">{pv.reason}</em>
          ) : desk ? (
            <em className="plain">顾客在正面结账，要留空</em>
          ) : (
            <em className={pv.gain > 0 ? 'good' : pv.gain < 0 ? 'bad' : ''}>
              {pv.kind === 'move' && pv.gain === 0 ? '收入不变' : `每天${pv.gain >= 0 ? '多赚' : '少赚'} ${yuan(Math.abs(pv.gain))}`}
            </em>
          )}
          <span className="tags">
            {pv.ok && !desk && pv.tags.length > 0
              ? pv.tags.slice(0, 3).map((t) => (
                  <i key={t.label} className={t.value < 1 ? 'bad' : ''}>
                    {t.label.replace(' ⚡', '')} {t.value >= 2 ? `×${t.value.toFixed(1)}` : `${t.value >= 1 ? '+' : '−'}${Math.round(Math.abs(t.value - 1) * 100)}%`}
                  </i>
                ))
              : !desk && <small>{def.tip.replace('（黄脚印）', '（橙色脚印）').replace(' ⚡', '黄色')}</small>}
          </span>
        </div>
      </div>
      <div className="btns">
        <button className="btn" onClick={cancel}>
          取消
        </button>
        <button
          className="btn"
          onClick={() => {
            sfx.tap();
            rotate();
          }}
        >
          旋转
        </button>
        <button
          className={`btn go wide ${pv.ok ? '' : 'off'}`}
          onClick={() => {
            if (!confirm()) sfx.no();
          }}
        >
          放下{price > 0 ? ` ${yuan(price)}` : ''}
        </button>
      </div>
    </div>
  );
}

function Selected({ game, p }: { game: GameState; p: Placement }) {
  const upgrade = useStore((s) => s.upgradeSelected);
  const beginMove = useStore((s) => s.beginMove);
  const remove = useStore((s) => s.removeSelected);
  const close = useStore((s) => s.selectFixture);
  const def = FIXTURES[p.typeId];
  const rev = game.preview.fixtures.find((f) => f.id === p.id);
  const desk = p.typeId === 'checkout';
  const check = canUpgrade(game, p.id);
  const next = check.next;
  const after = next ? upgradeFixture({ ...game, coins: Number.MAX_SAFE_INTEGER }, p.id) : null;
  const gain = after ? after.preview.total - game.preview.total : 0;

  return (
    <div className="picked">
      <div className="panel-head">
        <b>
          {!desk && <span className={`lv lv${p.level}`}>{LEVEL_NAME[p.level - 1]}</span>}
          {def.name}
          {!desk && <small>每天 {yuan(rev?.total ?? 0)}</small>}
        </b>
        <button className="text-btn" onClick={() => close(null)}>
          收起
        </button>
      </div>
      {desk ? (
        <p className="note">一台能接待 45 位顾客，今天预计来 {game.preview.demand} 位。</p>
      ) : (
        <div className="ladder">
          {LEVELS.map((l) => (
            <div key={l} className={`rung lv${l} ${l === p.level ? 'now' : l === next ? 'next' : l < p.level ? 'past' : ''}`}>
              <Thumb typeId={p.typeId} level={l} variant={p.variant} />
              <b>{LEVEL_NAME[l - 1]}</b>
              <i>收入 ×{LEVEL_REVENUE[l - 1]}</i>
            </div>
          ))}
        </div>
      )}
      {!desk && <p className="note">{next ? `${LEVEL_NAME[next - 1]}：${LEVEL_PERK[next - 1]}，一次装 ${LEVEL_STOCK[next - 1]} 份货` : '已经是最高级，营业时会攒出「金光大促」'}</p>}
      <div className="btns">
        <button className="btn icon" onClick={() => beginMove(p.id)}>
          <Icon id="move" />
          移动
        </button>
        <button className="btn icon" onClick={remove}>
          <Icon id="trash" />
          拆掉
        </button>
        {!desk && p.level < MAX_LEVEL && next && (
          <button
            className={`btn wide up lv${next} ${check.ok ? '' : 'off'}`}
            onClick={() => {
              if (!upgrade()) sfx.no();
            }}
          >
            升到{LEVEL_NAME[next - 1]} {yuan(check.price)}
            <small>{check.ok ? `每天多赚 ${yuan(gain)}` : `还差 ${yuan(check.price - game.coins)}`}</small>
          </button>
        )}
      </div>
    </div>
  );
}
