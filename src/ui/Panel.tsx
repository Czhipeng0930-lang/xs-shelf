import { useEffect } from 'react';
import { sfx } from '../audio/sfx';
import { RULES, type Battle } from '../game/battle';
import { GUESTS, KINDS, SIGS, TIER_NAME, type GuestKind } from '../game/kinds';
import { bossSoon } from '../game/coach';
import { getSave } from '../game/save';
import { coachOf, markSeen, newcomerOf, orderOpen, useStore } from '../game/store';
import { pressCard } from '../stage/bridge';
import { GuestIcon, Thumb, useBeat } from './bits';
import { bossCard } from './codex';
import { GEM_FROM, twistIn } from './coming';
import { Coin, Crown, Icon } from './icons';

/** 厂家来了：别的都先放一放 */
const GIFT_FIRST = '先点一件货架，升一级';

/** 底部面板：进货、大促、开门。拇指够得着的都在这儿 */
export function Panel({ b }: { b: Battle }) {
  useBeat(100);
  useLearned(b);
  const holding = useStore((s) => s.holding);
  const level = useStore((s) => s.level);
  const mode = useStore((s) => s.mode);
  const showToast = useStore((s) => s.showToast);
  const charge = Math.min(1, b.fever / b.feverNeed);
  const ready = charge >= 1;
  const coach = coachOf(b, level, mode);
  const toast = useStore((s) => s.toast);
  const gift = b.phase === 'gift';
  const later = () => {
    sfx.no();
    showToast(GIFT_FIRST);
  };
  const live = b.feverT > 0;
  return (
    <div className="panel" data-inset="bottom">
      {coach && !holding && !toast && <div className="coach" key={coach.id} role="status">{coach.text}</div>}
      <div className="cards">
        {b.offers.map((o, i) => {
          const price = b.priceOf(o);
          const twin = o.tier < b.maxTier && b.bays.some((s) => s && s.kind === o.kind && s.tier === o.tier);
          const poor = b.coins < price;
          // 摆满了、又没得合：到顶的那件还能补货
          const fill = !twin && !b.free().length && b.guests.length > 0 && b.stockSpot(o.kind) >= 0;
          // 专属本事到手了，还没变身：这种货架一件都别错过
          const sig = b.has(o.kind) > 0 && !b.bays.some((s) => s?.sig && s.kind === o.kind);
          return (
            <button
              key={i}
              data-card={i}
              className={`card tier${o.tier} ${poor ? 'off' : ''} ${twin && !poor ? 'must' : fill && !poor ? 'fill' : ''} ${sig ? 'sig' : ''}`}
              onPointerDown={(e) => (gift ? later() : pressCard({ offer: i, kind: o.kind, tier: o.tier }, e))}
              onClick={(e) => { if (e.detail === 0 && !gift) b.buy(i); }}
            >
              {twin && <em>{o.tier > 1 ? '能合' : '能合成'}</em>}
              {fill && <em>补货</em>}
              {o.tier > 1 && <small>{TIER_NAME[o.tier - 1]}</small>}
              <Thumb kind={o.kind} tier={o.tier} />
              {sig && <span className="to-sig" title={`能变身成${SIGS[o.kind].name}`}><Icon id="spark" />变身</span>}
              <b>{KINDS[o.kind].name}</b>
              <i>{price > 0 ? <><Coin />{price}</> : '白送'}</i>
            </button>
          );
        })}
        <button
          className={`card dice ${b.coins < b.rerollPrice ? 'off' : ''}`}
          onClick={() => {
            if (gift) later();
            else if (b.reroll()) sfx.tap();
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
            if (gift) return later();
            const boss = b.guests.some((g) => g.kind === 'boss');
            if (b.sale()) {
              if (boss) markSeen('boss');
            } else if (!live) { sfx.no(); showToast('还没攒满，多招呼几位顾客'); }
          }}
        >
          <u style={{ transform: `scaleX(${live ? Math.min(1, b.feverT / b.feverLong) : charge})` }} />
          <span>{live ? '大促中' : '大促'}<small>{live ? '全店卖得快三倍' : ready ? bossSoon(b) ? '留给老板' : b.saleNow ? '正是时候，点我' : '等人多了再放' : `攒了 ${Math.floor(charge * 100)}%`}</small></span>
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
  // 一行最多画得下三种：人再杂，就先画最难伺候的三种
  const shown = kinds.length > 3 ? [...kinds].sort((x, y) => GUESTS[y].hp - GUESTS[x].hp).slice(0, 3) : kinds;
  // 自己会开门的时候，绿底一点点走完
  const wait = b.phase === 'ready' && Number.isFinite(b.rest) ? Math.max(0, b.rest / RULES.rest) : 1;
  const text = b.phase === 'gift' ? '先点货架升一级'
    : b.wave === 0 ? '开门迎客'
    : last ? '最后一波，守住'
    : b.canCall ? '叫下一波'
    : (b.perkNext || b.owed) ? '清完挑本事'
    : b.giftDue() ? '清完厂家送升级'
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
          {shown.map((k) => <span key={k} title={GUESTS[k].name}><GuestIcon kind={k} />{count(k)}</span>)}
          {kinds.length > 3 && <i aria-label={`还有 ${kinds.length - 3} 种`}>…</i>}
        </span>
      )}
    </button>
  );
}

/** 做过一次的事就记下来，以后不再提示 */
function useLearned(b: Battle) {
  useEffect(() => {
    const t = setInterval(() => {
      const { level, mode } = useStore.getState();
      if (useStore.getState().speed === 2) markSeen('fast');
      if (b.merges > 0) markSeen('merge');
      if (b.wave > 0) markSeen('call');
      // 开了门，“能合出璀璨了”就算看过
      if (b.wave > 0 && mode === 'level' && level >= GEM_FROM) markSeen('gem');
      if (b.stats.tips > 0) markSeen('tips');
      if (b.stats.orders > 0 && orderOpen(level, mode)) markSeen('order');
      if (b.parcels.opened > 0) markSeen('parcel');
      if (b.stats.sigs > 0) markSeen('sig');
      if (b.stats.bosses > 0) markSeen('boss');
    }, 400);
    return () => clearInterval(t);
  }, [b]);
}

/** 还没开门的时候，这一局有什么不一样先说一句：难一档的规矩 > 头一回能合出璀璨 */
function Preface({ b }: { b: Battle }) {
  const level = useStore((s) => s.level);
  const mode = useStore((s) => s.mode);
  const twist = twistIn(b);
  if (twist) return <div className="newcomer n-hard" role="status"><Crown on /><div><b>难一档 · {twist.name}</b><span>{twist.desc}</span></div></div>;
  if (mode !== 'level' || level !== GEM_FROM || getSave().seen.includes('gem')) return null;
  return <div className="newcomer n-gem" role="status"><Icon id="spark" /><div><b>能合出璀璨了</b><span>两件一样的黄金，还能再合一次</span></div></div>;
}

/** 这一波有没打过照面的顾客，开门时介绍一下；老板多说一句怎么应付 */
export function Newcomer({ b }: { b: Battle }) {
  useBeat(150);
  const level = useStore((s) => s.level);
  const mode = useStore((s) => s.mode);
  if (b.wave === 0) return <Preface b={b} />;
  const kind = newcomerOf(b, level, mode);
  if (!kind) return null;
  if (kind === 'boss') {
    const c = bossCard(b.def.theme);
    return (
      <div className="newcomer n-boss" role="status">
        <GuestIcon kind="boss" who={b.def.theme} />
        <div><b>{c.name}要来了</b><span>{c.text}</span><span className="how">{c.answer}</span></div>
      </div>
    );
  }
  return (
    <div className={`newcomer n-${kind}`} role="status">
      <GuestIcon kind={kind} />
      <div><b>{GUESTS[kind].name}来了</b><span>{GUESTS[kind].tip}</span></div>
    </div>
  );
}
