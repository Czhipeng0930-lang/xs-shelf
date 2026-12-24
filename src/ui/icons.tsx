const P = {
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5',
  home: 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10 19.5V14h4v5.5',
  trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10.5 11v5M13.5 11v5',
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
