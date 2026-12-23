import type { Goods } from '../game/events';

const ART: Record<Goods, React.ReactNode> = {
  snack: (
    <>
      <path d="M7 5h18l-1.500 3 1.500 2v14l-1.500 2 1.500 2H7l1.500-2L7 24V10l1.500-2z" fill="#ffb52e" />
      <circle cx="16" cy="17" r="6" fill="#fff4d6" />
      <path d="M12.500 18a4 4 0 0 1 7-2" fill="none" stroke="#e8672c" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  drink: (
    <>
      <path d="M13 3h6v5l3 5v14a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V13l3-5z" fill="#ff8a3d" />
      <path d="M13 3h6v4h-6z" fill="#2f9e5b" />
      <path d="M10 15h12v8H10z" fill="#fff4d6" />
      <circle cx="16" cy="19" r="2.500" fill="#2f9e5b" />
    </>
  ),
  daily: (
    <>
      <path d="M4 14h24v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="#4aa3e0" />
      <path d="M4 14h24v4H4z" fill="#8ccaf2" />
      <path d="M11 14c0-6 3-4 4-9 3 3 6 2 6 9z" fill="#fff" stroke="#bcd9ea" strokeWidth="1" />
    </>
  ),
  cold: (
    <>
      <path d="M8 10 16 4l8 6v17a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z" fill="#eaf6ff" stroke="#7fb8dc" strokeWidth="1.500" />
      <path d="M8 14h16v9H8z" fill="#3f8fd2" />
      <path d="M16 15v7M13 16.700l6 3.500M19 16.700l-6 3.500" stroke="#fff" strokeWidth="1.700" strokeLinecap="round" />
    </>
  ),
  fresh: (
    <>
      <path d="M16 10c4-4 11-1 11 6 0 6-5 13-8 13-1.500 0-2-1-3-1s-1.500 1-3 1c-3 0-8-7-8-13 0-7 7-10 11-6z" fill="#ee3f35" />
      <path d="M16 10c0-3 1-5 4-7" fill="none" stroke="#7a4a26" strokeWidth="2" strokeLinecap="round" />
      <path d="M17 7c2-4 6-4 8-3-1 3-4 5-8 3z" fill="#4fa64a" />
    </>
  ),
};

/** 五类货的小图标，订单和目标上用 */
export function GoodsIcon({ id }: { id: Goods }) {
  return (
    <svg viewBox="0 0 32 32" className="goods" aria-hidden="true">
      {ART[id]}
    </svg>
  );
}
