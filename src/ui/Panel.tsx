import { useEffect } from 'react';
import { sfx } from '../audio/sfx';
import { RULES, type Battle } from '../game/battle';
import { GUESTS, KINDS, MAX_TIER, SIGS, TIER_NAME, type GuestKind } from '../game/kinds';
import { coachOf, markSeen, useStore } from '../game/store';
import { pressCard } from '../stage/bridge';
import { GuestIcon, Thumb, useBeat } from './bits';
import { Coin, Icon } from './icons';

/** 底部面板：进货、大促、开门。拇指够得着的都在这儿 */
export function Panel({ b }: { b: Battle }) {
  useBeat(100);
  useLearned(b);
  const holding = useStore((s) => s.holding);
  const level = useStore((s) => s.level);
  const mode = useStore((s) => s.mode);
  const showToast = useStore((s) => s.showToast);
  const full = b.free().length === 0;
  const charge = Math.min(1, b.fever / b.feverNeed);
  const ready = charge >= 1;
  const coach = coachOf(b, level, mode);
  const live = b.feverT > 0;
  return (
    <div className="panel" data-inset="bottom">
      {coach && !holding && <div className="coach" key={coach.id}>{coach.text}</div>}
      {!holding && full && b.wave > 0 && b.wave < 3 && b.merges < 3 && !coach && <div className="coach">货位满了，一样的拖一起</div>}
      <div className="cards">
        {b.offers.map((o, i) => {
          const price = b.priceOf(o);
          const twin = o.tier < MAX_TIER && b.bays.some((s) => s && s.kind === o.kind && s.tier === o.tier);
          const poor = b.coins < price;
          // 专属本事到手了，还没变身：这种货架一件都别错过
          const sig = b.has(o.kind) > 0 && !b.bays.some((s) => s?.sig && s.kind === o.kind);
          return (
            <button
              key={i}
              data-card={i}
              className={`card tier${o.tier} ${poor ? 'off' : ''} ${twin && !poor ? 'must' : ''} ${sig ? 'sig' : ''}`}
              onPointerDown={(e) => pressCard({ offer: i, kind: o.kind, tier: o.tier }, e)}
              onClick={(e) => { if (e.detail === 0) b.buy(i); }}
            >
              {twin && <em>{o.tier > 1 ? '能合' : '能合成'}</em>}
              {o.tier > 1 && <small>{TIER_NAME[o.tier - 1]}</small>}
              <Thumb kind={o.kind} tier={o.tier} />
              {sig && <span className="to-sig" title={`能变身成${SIGS[o.kind].name}`}><Icon id="spark" />变身</span>}
              <b>{KINDS[o.kind].name}</b>
              <i><Coin />{price}</i>
            </button>
          );
        })}
        <button
          className={`card dice ${b.coins < b.rerollPrice ? 'off' : ''}`}
          onClick={() => {
            if (b.reroll()) sfx.tap();
            else { sfx.no(); showToast('钱不够换一批'); }
          }}
        >
          <Icon id="dice" />
          <b>换一批</b>
          <i>{b.rerollPrice > 0 ? <><Coin />{b.rerollPrice}</> : '白送'}</i>
        </button>
      </div>
      <div className="panel-foot">
        <button
          data-sale
          className={`btn sale ${ready ? 'ready' : ''} ${live ? 'live' : ''}`}
          onClick={() => {
            const boss = b.guests.some((g) => g.kind === 'boss');
            if (b.sale()) {
              if (boss) markSeen('boss');
            } else if (!live) { sfx.no(); showToast('多招呼顾客，攒满就能放大促'); }
          }}
        >
          <u style={{ transform: `scaleX(${live ? Math.min(1, b.feverT / b.feverLong) : charge})` }} />
          <span>{live ? '大促中' : '大促'}<small>{live ? '全店三倍出货' : ready ? '点我，三倍出货' : `攒了 ${Math.floor(charge * 100)}%`}</small></span>
        </button>
        <CallButton b={b} />
      </div>
      {holding && (
        <div className="bin"><Icon id="trash" /><b>拖到这里拆掉</b><span>退回 ¥{holding.refund}</span></div>
      )}
    </div>
  );
}

/** 上面一行说能不能叫、叫了多给多少；下面一行是下一波来谁 */
function CallButton({ b }: { b: Battle }) {
  const last = b.wave >= b.def.waves;
  const next = last ? null : b.preview();
  const kinds = next ? [...new Set(next.map((g) => g.kind))] : [];
  const count = (k: GuestKind) => next!.reduce((n, g) => n + (g.kind === k ? g.n : 0), 0);
  // 自己会开门的时候，绿底一点点走完
  const wait = b.phase === 'ready' && Number.isFinite(b.rest) ? Math.max(0, b.rest / RULES.rest) : 1;
  const text = b.wave === 0 ? '开门迎客'
    : last ? '最后一波，守住'
    : b.canCall ? '叫下一波'
    : b.wave % RULES.perkEvery === 0 ? '清完挑本事'
    : b.giftDue() ? '清完厂家来送'
    : b.owed ? '送走老板再挑'
    : '还在进店';
  return (
    <button
      data-call
      className={`btn go call ${b.canCall ? '' : 'wait'}`}
      disabled={!b.canCall}
      onClick={() => {
        const early = b.phase === 'wave';
        if (b.call() && early) markSeen('early');
      }}
    >
      {b.canCall && <u style={{ transform: `scaleX(${wait})` }} />}
      <span className="say">{text}{b.wave > 0 && b.canCall && <small>+¥{b.callBonus}</small>}</span>
      {next && (
        <span className="who-next" aria-label="下一波来的人">
          {kinds.map((k) => <span key={k} title={GUESTS[k].name}><GuestIcon kind={k} />{count(k)}</span>)}
        </span>
      )}
    </button>
  );
}

/** 做过一次的事就记下来，以后不再提示 */
function useLearned(b: Battle) {
  useEffect(() => {
    const t = setInterval(() => {
      if (b.merges > 0) markSeen('merge');
      if (b.wave > 0) markSeen('call');
      if (b.stats.tips > 0) markSeen('tips');
      if (b.stats.orders > 0) markSeen('order');
      if (b.stats.sigs > 0) markSeen('sig');
      if (b.stats.bosses > 0) markSeen('boss');
    }, 400);
    return () => clearInterval(t);
  }, [b]);
}

/** 这一波有没见过的顾客，开门时介绍一下 */
export function Newcomer({ b }: { b: Battle }) {
  useBeat(150);
  if (b.phase !== 'wave' || b.waveT > 3.4) return null;
  const seen = new Set<string>(['normal']);
  for (let w = 1; w < b.wave; w++) for (const g of b.preview(w)) seen.add(g.kind);
  const now = b.preview(b.wave);
  const kind = now.map((g) => g.kind).find((k) => !seen.has(k)) ?? (now.some((g) => g.kind === 'boss') ? 'boss' : undefined);
  if (!kind) return null;
  return (
    <div className={`newcomer n-${kind}`}>
      <GuestIcon kind={kind} />
      <div><b>{GUESTS[kind].name}来了</b><span>{GUESTS[kind].tip}</span></div>
    </div>
  );
}
