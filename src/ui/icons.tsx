/** 所有图标同一副笔画：24 格、2.4 粗、圆头。不用表情符号 */
const P = {
  pause: 'M8.5 5.5v13M15.5 5.5v13',
  sound: 'M4 9v6h4l5 4V5L8 9H4zM16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12',
  mute: 'M4 9v6h4l5 4V5L8 9H4zM17 9.5l5 5M22 9.5l-5 5',
  home: 'M4 11.5 12 4l8 7.5M6.5 10v9.5h11V10M10 19.5V14h4v5.5',
  trash: 'M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10.5 11v5M13.5 11v5',
  dice: 'M20 12a8 8 0 0 1-14.3 5M4 12a8 8 0 0 1 14.3-5M18.5 3v4.5H14M5.5 21v-4.5H10',
  horn: 'M4 10v4h3l8 4.5v-13L7 10H4zM18.5 9.5a4 4 0 0 1 0 5M8 14.5 9.5 20',
  order: 'M6 5h12v15H6zM9.5 3.5h5M9 10.5h6M9 15h4',
  box: 'M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8',
  gift: 'M4.5 11h15v9h-15zM3.5 7.5h17V11h-17zM12 7.5V20M12 7.5c-5 0-5.5-4-3-4 2 0 3 4 3 4zM12 7.5c5 0 5.5-4 3-4-2 0-3 4-3 4z',
  up: 'M6 12 12 6l6 6M6 18.5l6-6 6 6',
  tag: 'M4 4.5h7.5L20 13l-7 7-9-9zM8.2 8.7h.01',
  back: 'M9 5 4.5 9.5 9 14M4.5 9.5H15a5 5 0 0 1 0 10h-4',
  heart: 'M12 19.5C5 14.5 3.5 11.5 3.5 9A4.3 4.3 0 0 1 12 7.5 4.3 4.3 0 0 1 20.5 9c0 2.5-1.5 5.5-8.5 10.5z',
  bolt: 'M13 3 5.5 13.5H11L10 21l8-11h-5.5z',
  chat: 'M4 5h16v11h-9l-4.5 3.5V16H4z',
  door: 'M6.5 20V4h11v16M4 20h16M14 12h.01',
  clock: 'M12 4a8 8 0 1 0 .01 0M12 8v4.5l3 2',
  cart: 'M3 4.5h2.5L8 15h9.5l2-7.5H6.3M9.5 19.5h.01M16.5 19.5h.01',
  one: 'm12 4 2.4 5 5.5.7-4 3.8 1 5.5-4.9-2.7L7.1 19l1-5.5-4-3.8L9.6 9z',
  shelf: 'M5 4v16M19 4v16M5 6h14M5 12h14M5 18h14',
  crown: 'M4.5 17 3 7.5l5 4L12 5l4 6.5 5-4L19.5 17zM5.5 20.5h13',
  flame: 'M12.5 3.5c.5 4 5 5.5 5 10.5a5.5 5.5 0 0 1-11 0c0-2.5 1.5-3.5 2-5.5 1.5.8 2 2 2.2 3 1.5-2 2.2-5 1.8-8z',
  swipe: 'M4 18.5c5 0 3-6 7-6s3 3 9-6.5M20 6l-4.5.5M20 6l-.3 4.5',
  merge: 'M5 4.5V8a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V4.5M12 12v8M8.5 16.5 12 20l3.5-3.5',
  fast: 'M4 6l7 6-7 6zM12.5 6l7 6-7 6z',
  loop: 'M7.5 8.5a3.5 3.5 0 1 0 0 7c3.5 0 5.5-7 9-7a3.5 3.5 0 1 1 0 7c-3.5 0-5.5-7-9-7z',
  day: 'M4.5 6h15v13.5h-15zM4.5 10.5h15M8.5 3.5V7M15.5 3.5V7M9.5 15l2 2 3.5-3.5',
  book: 'M12 6.5C10 5 7 4.5 4 5v13.5c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5V20',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  ticket: 'M4 7h16v3.5a1.5 1.5 0 0 0 0 3V17H4v-3.5a1.5 1.5 0 0 0 0-3zM14.5 7v10',
  swap: 'M5 8.5h13L14.5 5M19 15.5H6L9.5 19',
  spark: 'M12 3.5c.5 5 3.5 8 8.5 8.5-5 .5-8 3.5-8.5 8.5-.5-5-3.5-8-8.5-8.5 5-.5 8-3.5 8.5-8.5z',
  left: 'M14.5 5.5 8 12l6.5 6.5',
  right: 'M9.5 5.5 16 12l-6.5 6.5',
  close: 'M6 6l12 12M18 6 6 18',
  phone: 'M8 3.5h8v17H8zM11.5 17.5h1',
} as const;
export type IconId = keyof typeof P;

export function Icon({ id }: { id: IconId }) {
  return (
    <svg viewBox="0 0 24 24" className="ico" aria-hidden="true">
      <path d={P[id]} fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** 彩色小方块里一个白图标：本事、帮手、冒险都用它 */
export type Tone = 'coin' | 'hot' | 'shop' | 'guest' | 'love' | 'gem';
export function Badge({ id, tone }: { id: IconId; tone: Tone }) {
  return <span className={`badge b-${tone}`}><Icon id={id} /></span>;
}

export function Star({ on, pop = false }: { on: boolean; pop?: boolean }) {
  return (
    <svg viewBox="0 0 32 32" className={`star ${on ? 'on' : ''} ${pop ? 'pop' : ''}`} aria-hidden="true">
      <path d="m16 2.5 4.1 8.7 9.5 1.2-7 6.5 1.9 9.4L16 23.6l-8.5 4.7 1.9-9.4-7-6.5 9.5-1.2z" />
    </svg>
  );
}

/** 难一档的皇冠：得了是金的，没得是个空壳 */
export function Crown({ on, pop = false }: { on: boolean; pop?: boolean }) {
  return (
    <svg viewBox="0 0 32 28" className={`crown ${on ? 'on' : ''} ${pop ? 'pop' : ''}`} aria-hidden="true">
      <path d="M5 23.500 2.500 8.500 10 14l6-10.500L22 14l7.500-5.500L27 23.500z" />
      <path className="band" d="M6 21h20" />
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
