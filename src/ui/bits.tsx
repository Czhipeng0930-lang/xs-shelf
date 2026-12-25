import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GuestKind, KindId, Tier } from '../game/kinds';
import type { Theme } from '../game/levels';
import { KINDS, SIGS, TIER_NAME } from '../game/kinds';
import { getView, whenView } from '../stage/bridge';
import { Icon } from './icons';

/** 战况在 React 外面跑，界面每隔一会儿看一眼 */
export function useBeat(ms = 100) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

/** 手指可能正在点别的，刚弹出来的一小会儿不收选择 */
export function useSettled(ms = 380) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOpen(true), ms);
    return () => clearTimeout(t);
  }, [ms]);
  return open;
}

/** 弹窗里放不下就滚的那一段：底下还有没看到的，就露一条“往下还有”；滚到底自己收掉 */
export function MoreBody({ children, className = 'body' }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const look = () => setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 6);
    look();
    // 里面的行会变多变少，外面的高矮也会变，都重新量
    const watch = new ResizeObserver(look);
    watch.observe(el);
    for (const c of el.children) watch.observe(c);
    el.addEventListener('scroll', look, { passive: true });
    return () => {
      watch.disconnect();
      el.removeEventListener('scroll', look);
    };
  });
  return (
    <div ref={ref} className={`${className} ${more ? 'more' : ''}`}>
      {children}
      <span className="more-tip" aria-hidden="true"><Icon id="up" />往下还有</span>
    </div>
  );
}

/** 小图是带底色的：从四边往里抠掉底色，剩下的涂成一个颜色，就是没见过的剪影 */
const shades = new Map<string, Promise<string>>();
function shadeOf(src: string): Promise<string> {
  const hit = shades.get(src);
  if (hit) return hit;
  const job = new Promise<string>((done) => {
    const img = new Image();
    img.onerror = () => done('');
    img.onload = () => {
      const w = 132;
      const h = 120;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.drawImage(img, 0, 0, w, h);
      const im = x.getImageData(0, 0, w, h);
      const d = im.data;
      const ground = [d[0], d[1], d[2]];
      const out = new Uint8Array(w * h);
      const todo: number[] = [];
      const visit = (i: number) => {
        if (out[i]) return;
        const p = i * 4;
        if (d[p + 3] > 20 && Math.abs(d[p] - ground[0]) + Math.abs(d[p + 1] - ground[1]) + Math.abs(d[p + 2] - ground[2]) > 26) return;
        out[i] = 1;
        todo.push(i);
      };
      for (let i = 0; i < w; i++) {
        visit(i);
        visit((h - 1) * w + i);
      }
      for (let i = 0; i < h; i++) {
        visit(i * w);
        visit(i * w + w - 1);
      }
      while (todo.length) {
        const i = todo.pop()!;
        const col = i % w;
        if (col > 0) visit(i - 1);
        if (col < w - 1) visit(i + 1);
        if (i >= w) visit(i - w);
        if (i < w * (h - 1)) visit(i + w);
      }
      for (let i = 0; i < w * h; i++) {
        d[i * 4] = 0xb9;
        d[i * 4 + 1] = 0xa5;
        d[i * 4 + 2] = 0x7a;
        d[i * 4 + 3] = out[i] ? 0 : 255;
      }
      x.putImageData(im, 0, 0);
      done(c.toDataURL());
    };
    img.src = src;
  });
  shades.set(src, job);
  return job;
}

export function Thumb({ kind, tier = 1, sig = false, shade = false }: { kind: KindId; tier?: Tier; sig?: boolean; shade?: boolean }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    const off = whenView(() => queueMicrotask(() => {
      const url = getView()?.thumbOf(kind, tier, sig) ?? '';
      if (!shade || !url) {
        if (live) setSrc(url);
        return;
      }
      void shadeOf(url).then((u) => live && setSrc(u));
    }));
    return () => {
      live = false;
      off();
    };
  }, [kind, tier, sig, shade]);
  const name = shade ? '还没见过' : sig ? SIGS[kind].name : `${TIER_NAME[tier - 1]}${KINDS[kind].name}`;
  return <span className={`thumb t${tier} ${sig ? 'sig' : ''}`}>{src && <img src={src} alt={name} draggable={false} />}</span>;
}

export function Heart({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 32 30" className={`heart ${on ? 'on' : ''}`} aria-hidden="true">
      <path d="M16 27C5 19 2 14.500 2 9.500A7 7 0 0 1 16 7a7 7 0 0 1 14 2.500C30 14.500 27 19 16 27z" />
    </svg>
  );
}

/** 顾客头像：和店里的小人戴一样的东西；shade 是还没见过的剪影。老板按店分四位，who 不给就是戴礼帽的大老板 */
export function GuestIcon({ kind, who, shade = false }: { kind: GuestKind; who?: Theme; shade?: boolean }) {
  const skin = '#ffd9b8';
  // 和店里的 3D 小人一致（three/bosses.ts）：粉色卷发筒、鼓鼓的白高帽、黄安全帽、金冠白毛领
  const boss = kind === 'boss' ? who ?? 'plain' : null;
  return (
    <svg viewBox="0 0 40 40" className={`guest ${shade ? 'shade' : ''}`} aria-hidden="true">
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
      {boss === 'corner' && <path d="M8 24a3.500 3.500 0 0 1-1-6.500A4 4 0 0 1 10 11a4 4 0 0 1 6-4.500 4.500 4.500 0 0 1 8 0A4 4 0 0 1 30 11a4 4 0 0 1 3 6.500 3.500 3.500 0 0 1-1 6.500q-2-8-12-8T8 24z" fill="#ff7fae" stroke="#b5446f" strokeWidth="1.500" />}
      {boss === 'corner' && <path d="M12 11.500h4M18 8.500h4M24 11.500h4" stroke="#b5446f" strokeWidth="2" strokeLinecap="round" />}
      {boss === 'fresh' && <path d="M10 18V13a5.500 5.500 0 0 1 2-10 9 9 0 0 1 16 0 5.500 5.500 0 0 1 2 10v5q-10-4-20 0z" fill="#fff" stroke="#8d9a90" strokeWidth="1.500" />}
      {boss === 'bulk' && <path d="M5 19q0-3 3-3C8 8 14 4.500 20 4.500S32 8 32 16q3 0 3 3-15-5-30 0z" fill="#ffb300" stroke="#8a5600" strokeWidth="1.500" />}
      {boss === 'bulk' && <path d="M18 4.500h4V15h-4z" fill="#fff2c0" />}
      {boss === 'flagship' && <path d="M9 17 7 4.500l6.500 5L20 2.500l6.500 7 6.500-5L31 17q-11-3-22 0z" fill="#ffc62e" stroke="#a65c00" strokeWidth="1.500" strokeLinejoin="round" />}
      {boss === 'flagship' && <path d="M7 36a4 4 0 0 1 4-5q3 3 9 3t9-3a4 4 0 0 1 4 5q-6 3.500-13 3.500T7 36z" fill="#fff" stroke="#c9bfa8" strokeWidth="1.200" />}
      {boss === 'plain' && <path d="M11 3h18v11h5v4H6v-4h5z" fill="#22302c" />}
      {boss === 'plain' && <path d="M11 11h18v3H11z" fill="#ffc62e" />}
      <circle cx="15.500" cy="24" r="1.900" fill={kind === 'naughty' ? '#fff' : '#1b1714'} />
      <circle cx="24.500" cy="24" r="1.900" fill={kind === 'naughty' ? '#fff' : '#1b1714'} />
      {kind === 'picky' && <path d="M11 24a4.500 4.500 0 1 0 9 0 4.500 4.500 0 1 0 9 0a4.500 4.500 0 1 0-9 0a4.500 4.500 0 1 0-9 0" fill="none" stroke="#1b1714" strokeWidth="1.800" />}
      {boss === 'corner' && <path d="M8 27a2 2 0 1 0 .1 0M32 27a2 2 0 1 0 .1 0" fill="#ffc62e" stroke="#a65c00" strokeWidth="1" />}
      {boss === 'corner' && <path d="M17 29.500q3 2.500 6 0" fill="none" stroke="#a81f2b" strokeWidth="2.200" strokeLinecap="round" />}
      {boss === 'bulk' && <path d="M15 30q5 2 10 0" fill="none" stroke="#1b1714" strokeWidth="2.200" strokeLinecap="round" />}
      {boss === 'fresh' && <path d="M11 33q9 4 18 0l-6 5h-6z" fill="#2fa05f" />}
      {(boss === 'fresh' || boss === 'flagship' || boss === 'plain') && <path d="M13 29.500q3.500-2.500 7 0 3.500-2.500 7 0-3 3-7 1-4 2-7-1z" fill="#22302c" />}
      {kind === 'cart' && <path d="M24 29h13l-2 7h-9zM22 27h3" fill="#ff8a2a" stroke="#7a3d00" strokeWidth="1.500" />}
    </svg>
  );
}
