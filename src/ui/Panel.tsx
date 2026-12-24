import type { Battle } from '../game/battle';
import { MAX_TIER, GUESTS, KINDS, TIER_NAME } from '../game/kinds';
import { RULES } from '../game/battle';
import { sfx } from '../audio/sfx';
import { coachOf, useStore } from '../game/store';
import { pressCard } from '../stage/bridge';
import { Coin, Icon } from './icons';
import { GuestIcon, Thumb, useBeat } from './bits';

/** 底部面板：进货、大促、开门。拇指够得着的都在这儿 */
export function Panel({ b }: { b: Battle }) {
  useBeat(100);
  const holding = useStore((s) => s.holding);
  const level = useStore((s) => s.level);
  const mode = useStore((s) => s.mode);
  const showToast = useStore((s) => s.showToast);
  const full = b.free().length === 0;
  const charge = Math.min(1, b.fever / b.feverNeed);
  const ready = charge >= 1;
  const next = b.wave < b.def.waves ? b.preview() : null;
  const coach = coachOf(b, level, mode);
  return (
    <div className="panel" data-inset="bottom">
      {coach && !holding && <div className="coach" key={coach.id}>{coach.text}</div>}
      <div className="cards">
        {b.offers.map((o, i) => {
          const price = b.priceOf(o);
          const twin = o.tier < MAX_TIER && b.bays.some((s) => s && s.kind === o.kind && s.tier === o.tier);
          const poor = b.coins < price;
          return (
            <button
              key={i}
              data-card={i}
              className={`card tier${o.tier} ${poor ? 'off' : ''} ${twin && !poor ? 'must' : ''}`}
              onPointerDown={(e) => pressCard({ offer: i, kind: o.kind, tier: o.tier }, e)}
              onClick={(e) => { if (e.detail === 0) b.buy(i); }}
            >
              {twin && <em>能合成</em>}
              {o.tier > 1 && <small>{TIER_NAME[o.tier - 1]}</small>}
              <Thumb kind={o.kind} tier={o.tier} />
              <b>{KINDS[o.kind].name}</b>
              <i><Coin />{price}</i>
            </button>
          );
        })}
        <button
          className={`card dice ${b.coins < RULES.reroll ? 'off' : ''}`}
          onClick={() => {
            if (b.reroll()) sfx.tap();
            else { sfx.no(); showToast('钱不够换一批'); }
          }}
        >
          <Icon id="dice" />
          <b>换一批</b>
          <i><Coin />{RULES.reroll}</i>
        </button>
      </div>
      <div className="panel-foot">
        <button
          data-sale
          className={`btn sale ${ready ? 'ready' : ''} ${b.feverT > 0 ? 'live' : ''}`}
          onClick={() => {
            if (!b.sale() && b.feverT <= 0) { sfx.no(); showToast('多招呼顾客，攒满就能放大促'); }
          }}
        >
          <u style={{ transform: `scaleX(${b.feverT > 0 ? b.feverT / (RULES.feverTime + 3 * b.has('fever')) : charge})` }} />
          <span>{b.feverT > 0 ? '大促中' : '大促'}<small>{b.feverT > 0 ? '全店出货翻倍' : ready ? '点我，出货翻倍' : `攒了 ${Math.floor(charge * 100)}%`}</small></span>
        </button>
        <button data-call className={`btn go call ${b.canCall ? '' : 'wait'}`} disabled={!b.canCall} onClick={() => b.call()}>
          {next && (
            <span className="who-next">
              {[...new Set(next.map((g) => g.kind))].map((k) => (
                <span key={k} title={GUESTS[k].name}><GuestIcon kind={k} /><i>{next.filter((g) => g.kind === k).reduce((n, g) => n + g.n, 0)}</i></span>
              ))}
            </span>
          )}
          <span>
            {b.wave === 0 ? '开门迎客' : !next ? '最后一波' : b.canCall ? `叫下一波${Number.isFinite(b.rest) && b.phase === 'ready' ? ` ${Math.ceil(b.rest)}` : ''}` : '正在进店'}
            {b.wave > 0 && b.canCall && <small>现在叫，多给 ¥{b.callBonus}</small>}
          </span>
        </button>
      </div>
      {holding && (
        <div className="bin"><Icon id="trash" /><b>拖到这里拆掉</b><span>退回 ¥{holding.refund}</span></div>
      )}
      {!holding && full && b.wave > 0 && b.wave < 3 && b.merges < 3 && !coach && <div className="coach">货位满了：把一样的拖到一起</div>}
    </div>
  );
}

/** 这一波有没见过的顾客，开门时介绍一下 */
export function Newcomer({ b }: { b: Battle }) {
  useBeat(150);
  if (b.phase !== 'wave' || b.waveT > 3.4) return null;
  const seen = new Set<string>(['normal']);
  for (let w = 1; w < b.wave; w++) for (const g of b.preview(w)) seen.add(g.kind);
  const kind = b.preview(b.wave).map((g) => g.kind).find((k) => !seen.has(k)) ?? (b.preview(b.wave).some((g) => g.kind === 'boss') ? 'boss' : undefined);
  if (!kind) return null;
  return (
    <div className={`newcomer n-${kind}`}>
      <GuestIcon kind={kind} />
      <div><b>{GUESTS[kind].name}来了</b><span>{GUESTS[kind].tip}</span></div>
    </div>
  );
}
