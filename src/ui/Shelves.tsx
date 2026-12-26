import { useState, type ReactNode } from 'react';
import { sfx } from '../audio/sfx';
import { RANK_POWER } from '../game/battle';
import { GUESTS, KIND_IDS, KINDS, SIGS, TIER_NAME, type GuestKind, type KindId, type Tier } from '../game/kinds';
import { LEVELS, SHOP_NAME } from '../game/levels';
import { PERK_IDS, PERKS, RISK_IDS, RISKS } from '../game/perks';
import { canUse, getSave, patchSave, RANK_MAX, rankPrice, reached } from '../game/save';
import { deckNow, useStore } from '../game/store';
import { GuestIcon, MoreBody, Thumb } from './bits';
import { ANSWER, bossCard, bossSeen, guestSeen, perkSeen, THEMES, twists } from './codex';
import { perkFrom, perkOpen, riskFrom, riskOpen, totalCrowns } from './coming';
import { RISK_FACE } from './hints';
import { Badge, Crown, Icon } from './icons';
import { PerkMark } from './Sheets';

/** 首页上翻出来的一页：标题和关掉的按钮不动，中间能滚 */
function Page({ title, note, bar, at, close, children, foot }: { title: string; note?: ReactNode; bar?: ReactNode; at?: string; close: () => void; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="veil shelves" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet">
        <div className="head"><h2>{title}{note && <small>{note}</small>}</h2><button className="shut" onClick={close} aria-label="关掉"><Icon id="close" /></button></div>
        {bar}
        {/* 换一页就从头看 */}
        <MoreBody key={at}>{children}</MoreBody>
        {foot && <div className="foot">{foot}</div>}
      </div>
    </div>
  );
}

/** 上排是带进店的四种，下排是留在家的。先点一件、再点另一排的一件，两件对调 */
export function Shelves({ close }: { close: () => void }) {
  useStore((s) => s.tick);
  const { rankUp, showToast } = useStore.getState();
  const level = useStore((s) => s.level);
  const [pick, setPick] = useState<KindId | null>(null);
  const deck = deckNow(level);
  const save = getSave();
  const home = KIND_IDS.filter((k) => !deck.includes(k));
  const spare = home.filter((k) => canUse(k, level));
  const out = pick && deck.includes(pick) ? pick : null;
  const come = pick && !out ? pick : null;

  const tap = (k: KindId) => {
    if (!canUse(k, level)) {
      sfx.no();
      showToast(`打到第 ${KINDS[k].from} 关就能用`);
      return;
    }
    if (!spare.length) {
      showToast('再过几关，就有别的可换');
      return;
    }
    const inDeck = deck.includes(k);
    const other = inDeck ? come : out;
    if (!other) {
      sfx.tap();
      setPick(pick === k ? null : k);
      return;
    }
    const [leave, enter] = inDeck ? [k, other] : [other, k];
    patchSave({ deck: deck.map((q) => (q === leave ? enter : q)) });
    useStore.setState((s) => ({ tick: s.tick + 1 }));
    sfx.place();
    showToast(`${KINDS[enter].name}带上，${KINDS[leave].name}留在家`);
    setPick(null);
  };

  const card = (k: KindId) => {
    const d = KINDS[k];
    const open = canUse(k, level);
    const rank = save.ranks[k] ?? 0;
    const price = rankPrice(rank);
    const can = save.tickets >= price;
    const inDeck = deck.includes(k);
    const aim = open && (inDeck ? !!come : !!out);
    return (
      <div key={k} className={`${inDeck ? 'on' : ''} ${open ? '' : 'lock'} ${pick === k ? 'picked' : ''} ${aim ? 'aim' : ''}`}>
        <button className="pick" onClick={() => tap(k)} aria-pressed={pick === k}>
          <Thumb kind={k} tier={open ? 3 : 1} />
          <b>{d.name}</b>
          {aim ? <span className="swap"><Icon id="swap" />{inDeck ? '换下它' : '换上它'}</span> : <span>{open ? d.role : `第 ${d.from} 关解锁`}</span>}
        </button>
        {open && (rank < RANK_MAX ? (
          <button className={`up ${can ? 'can' : ''}`} onClick={() => { if (rankUp(k)) sfx.upgrade(2); else { sfx.no(); showToast('升级券不够，再打几局'); } }} aria-label={`${d.name}练一级，花 ${price} 张券`}>
            <i>+{Math.round(rank * RANK_POWER * 100)}%</i><span><Icon id="ticket" />{price}</span>
          </button>
        ) : <i className="up">练满了</i>)}
      </div>
    );
  };

  return (
    <Page title="我的货架" note={`${save.tickets} 张升级券`} close={close} foot={<button className="btn go big" onClick={close}>就带这 {deck.length} 种</button>}>
      <p className={`ask ${pick ? 'live' : ''}`}>{come ? `带上${KINDS[come].name}，换下哪种？点上排` : out ? `留下${KINDS[out].name}，换谁上？点下排` : spare.length ? '想换哪种，点一下它' : `现在有 ${deck.length} 种，过关还会送新的`}</p>
      <h3>带进店</h3>
      <div className="kinds">{deck.map(card)}</div>
      <h3>留在家</h3>
      <div className="kinds">{home.map(card)}</div>
    </Page>
  );
}

type Tab = 'shelf' | 'perk' | 'guest';
const TABS: [Tab, string][] = [['shelf', '货架'], ['perk', '本事'], ['guest', '顾客']];

/** 图鉴：货架到过几级、变过身没有；碰上过哪些本事；见过哪些顾客、怎么应付。没见过的是剪影 */
export function Dex({ close, first = 'shelf' }: { close: () => void; first?: Tab }) {
  const [tab, setTab] = useState<Tab>(first);
  const { dex } = getSave();
  const cards = [...PERK_IDS, ...RISK_IDS];
  const note = tab === 'shelf' ? `变过身 ${KIND_IDS.filter((k) => dex[k]?.sig).length}/${KIND_IDS.length}`
    : tab === 'perk' ? `碰上过 ${cards.filter(perkSeen).length}/${cards.length}`
    : `见过 ${GUEST_IDS.filter(guestSeen).length + THEMES.filter(bossSeen).length}/${GUEST_IDS.length + THEMES.length}`;
  return (
    <Page title="图鉴" note={note} close={close} at={tab} bar={(
      <div className="tabs" role="tablist">
        {TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => { sfx.tap(); setTab(id); }}>{name}</button>)}
      </div>
    )}>
      {tab === 'shelf' ? <ShelfDex /> : tab === 'perk' ? <PerkDex /> : <GuestDex />}
    </Page>
  );
}

function ShelfDex() {
  const { dex } = getSave();
  return (
    <div className="dex">
      {KIND_IDS.map((k) => {
        const d = KINDS[k];
        const got = dex[k];
        const tier = Math.max(1, Math.min(5, got?.tier ?? 1)) as Tier;
        return (
          <div key={k}>
            <Thumb kind={k} tier={tier} shade={!got} />
            <span className="what">
              <b>{got || canUse(k) ? d.name : '还没见过'}<em>{got ? TIER_NAME[tier - 1] : canUse(k) ? '还没摆过' : `第 ${d.from} 关`}</em></b>
              <span className="rungs" aria-hidden="true">{TIER_NAME.map((n, i) => <i key={n} className={got && i < tier ? 'on' : ''} />)}</span>
              <span>{d.role}</span>
            </span>
            <span className={`sig-slot ${got?.sig ? 'got' : ''}`}>
              <Thumb kind={k} tier={3} sig shade={!got?.sig} />
              <b>{got?.sig ? SIGS[k].name : '变身？'}</b>
            </span>
            <p>{got?.sig ? SIGS[k].desc : `合到旗舰，再挑到“${PERKS[k].name}”就能变`}</p>
          </div>
        );
      })}
    </div>
  );
}

/** 没碰上过的只露个影子，说清楚什么时候才有 */
const later = (from: number, open = from <= reached()) => (!open ? `过了第 ${from - 1} 关才有` : '还没碰上');

function PerkDex() {
  const rules = twists();
  // 见过的排前面，后面才开的排最后
  const order = (seen: boolean, from: number) => (seen ? 0 : from);
  const perks = [...PERK_IDS].sort((x, y) => order(perkSeen(x), perkFrom(x)) - order(perkSeen(y), perkFrom(y)));
  return (
    <>
      <h3>本事</h3>
      <div className="cards-dex">
        {perks.map((p) => {
          const seen = perkSeen(p);
          const { kind } = PERKS[p];
          return (
            <div key={p} className={seen ? '' : 'dark'}>
              {seen || !kind ? <PerkMark id={p} /> : <Thumb kind={kind} tier={3} shade />}
              <span><b>{seen ? PERKS[p].name : '？？？'}</b>{seen ? PERKS[p].desc : kind ? later(KINDS[kind].from) : later(perkFrom(p), perkOpen(p))}</span>
            </div>
          );
        })}
      </div>
      <h3>冒险牌</h3>
      <div className="cards-dex">
        {RISK_IDS.map((r) => {
          const seen = perkSeen(r);
          return (
            <div key={r} className={seen ? '' : 'dark'}>
              <Badge id={RISK_FACE[r]} tone="coin" />
              <span><b>{seen ? RISKS[r].name : '？？？'}</b>{seen ? `得：${RISKS[r].gain}。赔：${RISKS[r].cost}` : later(riskFrom(r), riskOpen(r))}</span>
            </div>
          );
        })}
      </div>
      {rules.length > 0 && (
        <>
          <h3>难一档的规矩<small>{totalCrowns()} 顶皇冠</small></h3>
          <div className="cards-dex">
            {rules.map((t) => (
              <div key={t.id} className={t.open ? '' : 'dark'}>
                <span className="crown-box"><Crown on={t.crowns > 0} /></span>
                <span><b>{t.open ? t.name : '？？？'}</b>{t.open ? `${t.desc}（第 ${t.levels.join('、')} 关）` : `过了第 ${t.levels[0]} 关就能打`}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}

const GUEST_IDS = (Object.keys(GUESTS) as GuestKind[]).filter((k) => k !== 'boss');

function GuestDex() {
  return (
    <>
      <h3>顾客</h3>
      <div className="cards-dex guests">
        {GUEST_IDS.map((k) => {
          const seen = guestSeen(k);
          return (
            <div key={k} className={seen ? '' : 'dark'}>
              <GuestIcon kind={k} shade={!seen} />
              <span><b>{seen ? GUESTS[k].name : '？？？'}</b>{seen ? <>{GUESTS[k].tip}<em>{ANSWER[k]}</em></> : `第 ${LEVELS.find((l) => l.cast.includes(k))?.id} 关会来`}</span>
            </div>
          );
        })}
      </div>
      <h3>四家店的老板</h3>
      <div className="cards-dex guests">
        {THEMES.map((t) => {
          const seen = bossSeen(t);
          const c = bossCard(t);
          return (
            <div key={t} className={seen ? '' : 'dark'}>
              <GuestIcon kind="boss" who={t} shade={!seen} />
              <span><b>{seen ? c.name : '？？？'}</b>{seen ? <>{c.text}<em>{c.answer}</em></> : `${SHOP_NAME[t]}的老板`}</span>
            </div>
          );
        })}
      </div>
    </>
  );
}
