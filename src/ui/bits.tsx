import { useEffect, useState } from 'react';
import type { GuestKind, KindId, Tier } from '../game/kinds';
import { KINDS, TIER_NAME } from '../game/kinds';
import { getView, whenView } from '../stage/bridge';

/** 战况在 React 外面跑，界面每隔一会儿看一眼 */
export function useBeat(ms = 100) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

export function Thumb({ kind, tier = 1, sig = false }: { kind: KindId; tier?: Tier; sig?: boolean }) {
  const [src, setSrc] = useState('');
  useEffect(() => whenView(() => queueMicrotask(() => setSrc(getView()?.thumbOf(kind, tier, sig) ?? ''))), [kind, tier, sig]);
  return <span className={`thumb t${tier}`}>{src && <img src={src} alt={`${TIER_NAME[tier - 1]}${KINDS[kind].name}`} draggable={false} />}</span>;
}

export function Heart({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 32 30" className={`heart ${on ? 'on' : ''}`} aria-hidden="true">
      <path d="M16 27C5 19 2 14.500 2 9.500A7 7 0 0 1 16 7a7 7 0 0 1 14 2.500C30 14.500 27 19 16 27z" />
    </svg>
  );
}

/** 顾客头像：和店里的小人戴一样的东西 */
export function GuestIcon({ kind }: { kind: GuestKind }) {
  const skin = '#ffd9b8';
  return (
    <svg viewBox="0 0 40 40" className="guest" aria-hidden="true">
      <circle cx="20" cy="20" r="19" fill={{ normal: '#cfe9dd', fast: '#ffd8bf', kid: '#fff0a8', cart: '#d6e4ff', picky: '#e6dcff', naughty: '#e3c8f0', star: '#ffc9dc', boss: '#ffd86b' }[kind]} />
      <circle cx="20" cy="23" r={kind === 'kid' ? 10 : 11.500} fill={skin} />
      {kind === 'normal' && <path d="M8 21C8 9 15 7 20 7s12 2 12 14c-3-6-6-7-12-7S11 15 8 21z" fill="#6b4a35" />}
      {kind === 'fast' && <path d="M8.500 18q11-6 23 0v4q-12-6-23 0zM8 19 2 16l1 7z" fill="#ff5a36" />}
      {kind === 'fast' && <path d="M9 18C9 8 15 7 20 7s11 1 11 11q-11-6-22 0z" fill="#3a3330" />}
      {kind === 'kid' && <path d="M9 19C9 9 15 8 20 8s11 1 11 11l5 1q-16-6-32 0z" fill="#ffb300" />}
      {kind === 'cart' && <path d="M8 20C8 9 15 7 20 7s12 2 12 13q-12-7-24 0z" fill="#35506e" />}
      {kind === 'picky' && <path d="M8 21C7 9 15 6 20 6s13 3 12 15q-4-7-12-7T8 21z" fill="#8a4a8f" />}
      {kind === 'naughty' && <path d="M8 21h24v6H8zM8 19 6 6l8 5q6-3 12 0l8-5-2 13z" fill="#5b3a78" />}
      {kind === 'star' && <path d="M7 27C5 9 14 6 20 6s15 3 13 21q-2-12-13-13Q9 15 7 27z" fill="#ff5c93" />}
      {kind === 'boss' && <path d="M11 3h18v11h5v4H6v-4h5z" fill="#22302c" />}
      {kind === 'boss' && <path d="M11 11h18v3H11z" fill="#ffc62e" />}
      <circle cx="15.500" cy="24" r="1.900" fill={kind === 'naughty' ? '#fff' : '#1b1714'} />
      <circle cx="24.500" cy="24" r="1.900" fill={kind === 'naughty' ? '#fff' : '#1b1714'} />
      {kind === 'picky' && <path d="M11 24a4.500 4.500 0 1 0 9 0 4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0a4.500 4.500 0 1 0-9 0" fill="none" stroke="#1b1714" strokeWidth="1.800" />}
      {kind === 'boss' && <path d="M13 29.500q3.500-2.500 7 0 3.500-2.500 7 0-3 3-7 1-4 2-7-1z" fill="#22302c" />}
      {kind === 'cart' && <path d="M24 29h13l-2 7h-9zM22 27h3" fill="#ff8a2a" stroke="#7a3d00" strokeWidth="1.500" />}
    </svg>
  );
}
