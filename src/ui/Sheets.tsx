import { useState } from 'react';
import { sfx } from '../audio/sfx';
import { RULES, type Battle } from '../game/battle';
import { GUESTS } from '../game/kinds';
import { PERKS, RISKS, type PerkId, type RiskId } from '../game/perks';
import { useStore } from '../game/store';
import { GuestIcon, Thumb, useBeat, useSettled } from './bits';
import { hintOf, PERK_FACE, RISK_FACE, wavesLeft } from './hints';
import { Badge, Icon, Star } from './icons';

/** 每两波挑一项本事；有时一连挑两项 */
export function PerkPick({ b }: { b: Battle }) {
  useBeat(120);
  const [from, setFrom] = useState({ wave: -1, had: 0 });
  if (b.phase !== 'perk') return null;
  if (from.wave !== b.wave) setFrom({ wave: b.wave, had: b.perks.length });
  // 每换一批选项就重新来过：刚弹出来的一小会儿不收点击，免得手快选中没看过的
  return <PerkSheet key={`${b.wave}-${b.perks.length}-${b.risk ?? ''}`} b={b} again={from.wave === b.wave && b.perks.length > from.had} />;
}

export function PerkMark({ id, sig = false }: { id: PerkId; sig?: boolean }) {
  const { kind } = PERKS[id];
  if (kind) return <Thumb kind={kind} tier={3} sig={sig} />;
  const face = PERK_FACE[id] ?? (['one', 'shop'] as const);
  return <Badge id={face[0]} tone={face[1]} />;
}

export function PerkSheet({ b, again }: { b: Battle; again: boolean }) {
  const open = useSettled();
  return (
    <div className="veil">
      <div className="sheet perks">
        <h2>{again ? '再挑一项' : '挑一项本事'}</h2>
        <div className="promos">
          {b.choice.map((p, i) => {
            const hint = hintOf(b, p);
            return (
              <button key={p} className={hint?.tone === 'sig' ? 'sig' : ''} onClick={() => { if (open && b.pick(i)) sfx.upgrade(2); }}>
                <PerkMark id={p} sig={hint?.tone === 'sig'} />
                <span>
                  <b>{PERKS[p].name}</b>
                  <i>{PERKS[p].desc}</i>
                  {hint && <em className={`hint ${hint.tone}`}>{hint.tone === 'sig' && <Icon id="spark" />}{hint.text}</em>}
                </span>
              </button>
            );
          })}
        </div>
        {b.risk && <RiskCard b={b} risk={b.risk} open={open} />}
      </div>
    </div>
  );
}

/** 冒险牌：得什么、赔什么，各说一句 */
function RiskCard({ b, risk, open }: { b: Battle; risk: RiskId; open: boolean }) {
  const r = RISKS[risk];
  const poor = b.hearts <= r.hearts;
  return (
    <button className="risk" disabled={poor} onClick={() => { if (open && b.gamble()) sfx.risk(); }}>
      <span className="risk-mark"><Icon id={RISK_FACE[risk]} /></span>
      <span>
        <b>{r.name}<small>{poor ? '口碑不够，赔不起' : '想稳就别碰'}</small></b>
        <i><u className="get">得</u>{risk === 'loan' ? `马上到手 ¥${b.loanCoins}` : r.gain}</i>
        <i><u className="pay">赔</u>{r.cost}</i>
      </span>
    </button>
  );
}

/** 过半时厂家来一趟：白升一级，点哪件玩家定 */
export function GiftBar({ b }: { b: Battle }) {
  useBeat(120);
  if (b.phase !== 'gift') return null;
  return (
    <div className="giftbar" onClick={() => { sfx.no(); useStore.getState().showToast('先点一件货架，升一级'); }}>
      <Star on pop />
      <div><b>厂家来了，白送一级</b><span>点一件货架，升哪件你定</span></div>
    </div>
  );
}

/** 口碑掉光了，还能求一次情 */
export function PleaSheet({ b }: { b: Battle }) {
  useBeat(120);
  return b.phase === 'down' ? <Plea b={b} /> : null;
}

/** 差多少说清楚：最后走掉的那位，还差几成 */
export function Gap({ kind, part, children }: { kind: keyof typeof GUESTS; part: number; children?: React.ReactNode }) {
  const pct = Math.max(1, Math.min(99, Math.round(part * 100)));
  return (
    <div className="gap">
      <GuestIcon kind={kind} />
      <div>
        {pct <= 40 ? <b>{GUESTS[kind].name}只差 <strong>{pct}%</strong> 就买够了</b> : <b>{GUESTS[kind].name}才买到 <strong>{100 - pct}%</strong> 就走了</b>}
        <span className="bar"><u style={{ transform: `scaleX(${(100 - pct) / 100})` }} /></span>
        {children}
      </div>
    </div>
  );
}

function Plea({ b }: { b: Battle }) {
  const open = useSettled(600);
  const left = wavesLeft(b.wave, b.def.waves);
  return (
    <div className="veil">
      <div className="sheet plea">
        <h2>{left === 1 ? '最后一波了，再拼一把？' : `口碑掉光了，还差 ${left} 波过关`}</h2>
        {b.lastLeak && <Gap kind={b.lastLeak.kind} part={b.lastLeak.short} />}
        <p>街坊帮你一次：口碑回到 {RULES.plea} 点，最后走掉的那几位劝回来，马上放大促。这一局最多一颗星。</p>
        <div className="btns">
          <button
            className="btn"
            onClick={() => {
              if (!open) return;
              // 已经说了算了，就别再等，直接去看结果
              b.giveUp();
              sfx.over();
              useStore.getState().finish();
            }}
          >算了</button>
          <button className="btn go big wide nudge" onClick={() => { if (open && b.plead()) sfx.gold(); }}>再拼一把</button>
        </div>
      </div>
    </div>
  );
}

export function Pause({ b }: { b: Battle }) {
  const { setPaused, retry, toMenu, toggleMusic } = useStore.getState();
  const music = useStore((s) => s.music);
  const [sure, setSure] = useState(false);
  return (
    <div className="veil mid">
      <div className="sheet">
        <h2>歇一会儿{b.wave > 0 && <small>{b.endless ? `第 ${b.wave} 波` : `第 ${b.wave}/${b.def.waves} 波`}</small>}</h2>
        {b.wave > 0 && b.phase === 'wave' && b.waveT === 0 && <p>店里照原样摆好了，这一波从头打</p>}
        {b.perks.length > 0 && (
          <div className="owned">
            {[...new Set(b.perks)].map((p) => <span key={p}><PerkMark id={p} /><i><b>{PERKS[p].name}{b.has(p) > 1 ? ` ×${b.has(p)}` : ''}</b>{PERKS[p].desc}</i></span>)}
          </div>
        )}
        <button className="btn go big start" onClick={() => setPaused(false)}>继续营业</button>
        <div className="btns">
          <button className={`btn wide ${sure ? 'warn' : ''}`} onClick={() => (sure || b.wave === 0 ? retry() : setSure(true))}>{sure ? '确定重开' : '重新开始'}</button>
          <button className="btn wide" onClick={toMenu}>回首页</button>
          <button className="btn icon" onClick={toggleMusic} aria-label="声音开关"><Icon id={music ? 'sound' : 'mute'} /></button>
        </div>
        {b.wave > 0 && <p className="fine">重开或回首页，这一局就在这里结账</p>}
      </div>
    </div>
  );
}
