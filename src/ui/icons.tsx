const P = {
  turn: 'M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5',
  home: 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10 19.5V14h4v5.5',
  move: 'M12 3v18M3 12h18M12 3 9 6M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10.5 11v5M13.5 11v5',
  cam: 'M3.5 8h10.500a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-10.500zM16 12l5-3v8l-5-3',
  photo: 'M3.5 8h4l1.500-2.500h6L16.500 8h4v11h-17zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400',
  book: 'M12 6.500C10 5 7 4.500 4 5v13c3-.500 6 0 8 1.500 2-1.500 5-2 8-1.500V5c-3-.500-6 0-8 1.500zM12 6.500v13',
  menu: 'M4.5 7h15M4.5 12h15M4.5 17h15',
  dice: 'M20 12a8 8 0 0 1-14.3 5M4 12a8 8 0 0 1 14.3-5M18.5 3v4.5H14M5.5 21v-4.5H10',
} as const;

export function Icon({ id }: { id: keyof typeof P }) {
  return (
    <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
      <path d={P[id]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Star({ on, pop = false }: { on: boolean; pop?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={`star ${on ? 'on' : ''} ${pop ? 'pop' : ''}`} aria-hidden="true">
      <path d="m16 2.5 4.1 8.7 9.5 1.2-7 6.5 1.9 9.4L16 23.6l-8.5 4.7 1.9-9.4-7-6.5 9.5-1.2z" />
    </svg>
  );
}

export function Coin() {
  return (
    <svg viewBox="0 0 32 32" className="coin" aria-hidden="true">
      <circle cx="16" cy="17" r="14.5" fill="#d98a12" />
      <circle cx="16" cy="15.5" r="14.5" fill="#ffc62e" />
      <circle cx="16" cy="15.5" r="11" fill="none" stroke="#ffe48a" strokeWidth="2" />
      <path d="m11 8.5 5 6.5 5-6.5M16 15v8M11.5 16.5h9M11.5 20h9" fill="none" stroke="#a65c00" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 店长头像，和店里戴绿帽的店员是同一个人 */
export function Face() {
  return (
    <svg viewBox="0 0 64 64" className="face" aria-hidden="true">
      <circle cx="32" cy="32" r="32" fill="#bfe8dc" />
      <path d="M12 64c0-13 8-18 20-18s20 5 20 18z" fill="#f7f3e6" />
      <circle cx="32" cy="35" r="17" fill="#ffd9b8" />
      <circle cx="25.5" cy="36" r="2.3" fill="#1b1714" />
      <circle cx="38.5" cy="36" r="2.3" fill="#1b1714" />
      <circle cx="21" cy="41" r="3" fill="#ff9c86" opacity=".7" />
      <circle cx="43" cy="41" r="3" fill="#ff9c86" opacity=".7" />
      <path d="M28.5 42.5q3.5 3 7 0" fill="none" stroke="#a8503c" strokeWidth="2" strokeLinecap="round" />
      <path d="M13 29c0-13 8-20 19-20s19 7 19 20z" fill="#17755a" />
      <path d="M11 30q21-7 42 0-2 5-6 4-15-5-30 0-4 1-6-4z" fill="#0f5744" />
      <rect x="27" y="17" width="10" height="7" rx="2" fill="#ffe3a3" />
    </svg>
  );
}
