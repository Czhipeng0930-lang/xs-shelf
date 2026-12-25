import { useState, type ReactNode } from 'react';
import { sfx } from '../audio/sfx';
import { RANK_POWER } from '../game/battle';
import { KIND_IDS, KINDS, SIGS, TIER_NAME, type KindId, type Tier } from '../game/kinds';
import { PERKS } from '../game/perks';
import { canUse, getSave, patchSave, RANK_MAX, rankPrice } from '../game/save';
import { deckNow, useStore } from '../game/store';
import { MoreBody, Thumb } from './bits';
import { Icon } from './icons';

/** 首页上翻出来的一页：标题和关掉的按钮不动，中间能滚 */
function Page({ title, note, close, children, foot }: { title: string; note?: ReactNode; close: () => void; children: ReactNode; foot?: ReactNode }) {
  return (
    <div className="veil shelves" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sheet">
        <div className="head"><h2>{title}{note && <small>{note}</small>}</h2><button className="shut" onClick={close} aria-label="关掉"><Icon id="close" /></button></div>
        <MoreBody>{children}</MoreBody>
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

/** 图鉴：八种货架各到过几级，变过身没有 */
export function Dex({ close }: { close: () => void }) {
  const { dex } = getSave();
  const sigs = KIND_IDS.filter((k) => dex[k]?.sig).length;
  return (
    <Page title="货架图鉴" note={`变过身 ${sigs}/${KIND_IDS.length}`} close={close}>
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
    </Page>
  );
}
