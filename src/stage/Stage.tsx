import { useEffect, useRef, useState } from 'react';
import type { WebGLRenderer } from 'three';
import { sfx } from '../audio/sfx';
import { LEVEL_NAME } from '../game/catalog';
import { RUSH, type Rush, type RushEvent } from '../game/rush';
import { draftPreview, useStore } from '../game/store';
import { ShopView } from '../three/view';
import { demoShop } from './demo';
import { setView } from './bridge';
import { Overlay } from './overlay';

const LONG_PRESS_MS = 340;
const SLOP = 9;

const BOX = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 10 16 4l13 6v13l-13 6-13-6z" fill="#d79a55"/><path d="m3 10 13 6 13-6-13-6z" fill="#edb876"/><path d="M16 16v13l13-6V10z" fill="#c08040"/><path d="m9 7 13 6v5l-3 1v-5L6 8.5z" fill="#fff0cf"/></svg>';
const SUN = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="m16 2 4 8.6 9.400 1.200-6.900 6.500 1.800 9.3L16 23l-8.300 4.600 1.800-9.3-6.900-6.500 9.400-1.200z" fill="#fff" stroke="#b86a00" stroke-width="1.5"/></svg>';

/** 测试环境没有显卡时，main 会先装上平面画法 */
let flatRenderer: ((c: HTMLCanvasElement) => WebGLRenderer) | undefined;
export function setFlatRenderer(f: typeof flatRenderer) {
  flatRenderer = f;
}

const makeCanvas = (w: number, h: number) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

interface Pointer {
  id: number;
  x: number;
  y: number;
}

/** 3D 店面 + 手势 + 营业循环 */
export function Stage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const layer = layerRef.current!;
    let view: ShopView;
    try {
      view = new ShopView(canvas, makeCanvas, flatRenderer?.(canvas));
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      queueMicrotask(() => setFailed(why || '未知原因'));
      return;
    }
    const overlay = new Overlay(layer, (id) => tapShelf(id));
    let raf = 0;
    let last = performance.now();
    let dead = false;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    const fps = { n: 0, t: 0, value: 0, slow: 0 };

    const resize = () => {
      const r = canvas.parentElement!.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) view.resize(r.width, r.height, dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);

    // ---------- 局面 → 画面 ----------
    let shownSeed = '';
    let rushSeen: Rush | null = null;
    const sync = () => {
      const s = useStore.getState();
      const g = s.screen === 'menu' ? demoShop() : s.game;
      const key = s.screen === 'menu' ? 'demo' : g ? `${g.mode}${g.seed}` : '';
      if (key !== shownSeed) {
        view.clear();
        view.resetView();
        shownSeed = key;
      }
      if (g) view.setGame(g);
      if (s.rush !== rushSeen) {
        rushSeen = s.rush;
        view.setRush(s.rush);
        overlay.clearBubbles();
      }
      view.setHeat(s.screen === 'prep');
      const pv = s.screen === 'prep' ? draftPreview(s) : null;
      view.setGhost(pv ? { ...pv, movingId: s.draft?.kind === 'move' ? s.draft.id : undefined } : null);
      view.setSelected(s.selectedId);
      if (s.screen === 'prep' || s.screen === 'menu') view.setTime(0);
      else if (s.screen === 'report' || s.screen === 'finish') view.setTime(3);
    };
    sync();
    const unsub = useStore.subscribe((s, p) => {
      if (s.game !== p.game || s.draft !== p.draft || s.rot !== p.rot || s.screen !== p.screen || s.selectedId !== p.selectedId || s.rush !== p.rush) sync();
      if (s.musicOn !== p.musicOn) sfx.on = s.musicOn;
      if (s.game && p.game && s.game.seed === p.game.seed && s.game !== p.game) {
        const up = s.game.placements.find((q) => {
          const o = p.game!.placements.find((r) => r.id === q.id);
          return o && o.level < q.level;
        });
        if (up) {
          sfx.upgrade(up.level);
          const at = view.worldOf(up.id);
          if (at) overlay.float(`${LEVEL_NAME[up.level - 1]}！`, at, up.level === 4 ? 'gold big' : 'big', 1.5);
        } else if (s.game.placements.length > p.game.placements.length) sfx.place();
      }
    });
    sfx.on = useStore.getState().musicOn;

    // ---------- 营业中的点击 ----------
    function tapShelf(id: string) {
      const r = useStore.getState().rush;
      if (!r) return;
      const s = r.shelf(id);
      if (!s) return;
      if (s.charged) {
        r.goldRush(id);
        return;
      }
      const res = r.restock(id);
      if (res === 'nobox') {
        useStore.getState().showToast('备货箱用完了，等一下就补上');
        sfx.no();
      } else if (res === 'full') sfx.tap();
    }

    const onEvent = (e: RushEvent, r: Rush) => {
      if (e.kind === 'pay') {
        const at = view.cellWorld(e.x, e.y, 1.5);
        overlay.float(`+¥${e.amount}`, at, e.vip ? 'gold big' : r.goldLeft > 0 ? 'gold' : '', 1.1);
        view.fx.coins(at.x, 1.2, at.z, e.vip ? 9 : 3);
        sfx.coin(e.vip);
      } else if (e.kind === 'lost') {
        overlay.float('没货了…', view.cellWorld(e.x, e.y, 1.7), 'bad', 1.2);
        sfx.lost();
      } else if (e.kind === 'restock') {
        view.throwBox(e.shelf);
        sfx.restock(e.combo);
        const at = view.worldOf(e.shelf);
        if (at && e.combo >= 2) overlay.float(`连补 ×${e.combo}`, at, e.combo >= 5 ? 'hot big' : 'hot', 0.9);
        navigator.vibrate?.(12);
      } else if (e.kind === 'gold') {
        view.goldFx();
        sfx.gold();
        const at = view.worldOf(e.shelf);
        if (at) overlay.float('金光大促 收入×2', at, 'gold big', 1.8);
      } else if (e.kind === 'charged' || e.kind === 'goal' || e.kind === 'peak' || e.kind === 'closing') sfx.bell();
    };

    const bubbles = (r: Rush) => {
      for (const s of r.shelves) {
        const need = r.needs(s);
        const kind = r.phase === 'done' ? null : s.charged ? 'gold' : need === 'empty' ? 'empty' : need === 'low' ? 'low' : null;
        const at = kind ? view.worldOf(s.id) : null;
        if (at) at.y = Math.min(at.y, 1.75);
        overlay.bubble(s.id, kind, kind === 'gold' ? `${SUN}<b>金光大促</b>` : kind === 'empty' ? `${BOX}<b>补货!</b>` : BOX, at);
      }
    };

    // ---------- 主循环 ----------
    let insetT = 0;
    const loop = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      const real = (now - last) / 1000;
      last = now;
      const dt = Math.min(0.05, real);
      const s = useStore.getState();
      const r = s.rush;
      view.sway = s.screen === 'menu';
      if (r && s.screen === 'rush' && !s.helpOpen) {
        for (let i = 0; i < s.speed; i++) r.update(dt);
        for (const e of r.drain()) onEvent(e, r);
        bubbles(r);
        view.setTime(r.t < 6 ? 0.6 : r.t < RUSH.peakFrom - 2 ? 1 : r.t < RUSH.peakTo + 1 ? 2 : 3);
        if (r.phase === 'done') s.finishRush();
      }
      insetT -= dt;
      if (insetT <= 0) {
        insetT = 0.25;
        const box = canvas.getBoundingClientRect();
        const top = document.querySelector('[data-inset="top"]')?.getBoundingClientRect();
        const bot = document.querySelector('[data-inset="bottom"]')?.getBoundingClientRect();
        // 底部面板高矮会变，按一个固定高度留白，镜头才不会跳
        view.setInsets({ top: top ? top.bottom - box.top + 6 : s.screen === 'menu' ? 130 : 128, bottom: s.screen === 'menu' ? 200 : bot ? Math.max(248, Math.min(280, box.bottom - bot.top)) : 248 });
      }
      view.frame(dt);
      overlay.update(view, dt);

      fps.n++;
      fps.t += real;
      if (fps.t >= 1) {
        fps.value = fps.n / fps.t;
        fps.n = 0;
        fps.t = 0;
        // 连续几秒跑不动就降清晰度，先保流畅
        fps.slow = fps.value < 42 && !document.hidden ? fps.slow + 1 : 0;
        if (fps.slow >= 3 && dpr > 1) {
          dpr = Math.max(1, dpr - 0.35);
          fps.slow = 0;
          resize();
        }
        const tag = document.getElementById('fps');
        if (tag) tag.textContent = `${fps.value.toFixed(0)} 帧/秒 · 清晰度 ${dpr.toFixed(2)} · 绘制 ${view.drawCalls} 次 · ${(view.triangles / 1000).toFixed(0)}k 面`;
      }
    };
    raf = requestAnimationFrame(loop);
    setView(view);

    // ---------- 手势 ----------
    const pts = new Map<number, Pointer>();
    let mode: 'none' | 'tap' | 'ghost' | 'pan' | 'pinch' = 'none';
    let start = { x: 0, y: 0 };
    let hit: string | null = null;
    let grab = { x: 0, y: 0 };
    let pinch = { d: 1, zoom: 1, x: 0, y: 0, px: 0, py: 0 };
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stopTimer = () => {
      if (timer) clearTimeout(timer);
      timer = null;
    };
    const local = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };

    const down = (e: PointerEvent) => {
      sfx.unlock();
      const p = local(e);
      pts.set(e.pointerId, { id: e.pointerId, ...p });
      canvas.setPointerCapture(e.pointerId);
      const s = useStore.getState();
      if (pts.size === 2) {
        stopTimer();
        mode = 'pinch';
        const [a, b] = [...pts.values()];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: view.zoom, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, px: view.pan.x, py: view.pan.y };
        return;
      }
      if (pts.size > 2) return;
      start = p;
      mode = 'tap';
      hit = view.pickFixture(p.x, p.y);
      if (s.screen === 'rush') {
        if (hit) tapShelf(hit);
        return;
      }
      if (s.screen !== 'prep' || !s.game) return;
      if (s.draft) {
        const cell = view.pickCell(p.x, p.y, true);
        if (!cell) return;
        const near = Math.abs(cell.x - s.draft.x - 0.5) < 2.6 && Math.abs(cell.y - s.draft.y - 0.5) < 2.6;
        if (near) {
          mode = 'ghost';
          grab = { x: cell.x - s.draft.x, y: cell.y - s.draft.y };
        }
        return;
      }
      if (hit) {
        const id = hit;
        timer = setTimeout(() => {
          timer = null;
          const st = useStore.getState();
          if (st.screen !== 'prep' || mode !== 'tap') return;
          st.beginMove(id);
          const d = useStore.getState().draft;
          const cell = view.pickCell(start.x, start.y, true);
          if (d && cell) {
            mode = 'ghost';
            grab = { x: cell.x - d.x, y: cell.y - d.y };
            navigator.vibrate?.(18);
          }
        }, LONG_PRESS_MS);
      }
    };

    const move = (e: PointerEvent) => {
      const old = pts.get(e.pointerId);
      if (!old) return;
      const p = local(e);
      pts.set(e.pointerId, { id: e.pointerId, ...p });
      if (mode === 'pinch' && pts.size >= 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
        view.zoom = Math.max(0.8, Math.min(3, (pinch.zoom * d) / pinch.d));
        view.pan.set(pinch.px + (a.x + b.x) / 2 - pinch.x, pinch.py + (a.y + b.y) / 2 - pinch.y);
        clampPan();
        return;
      }
      if (mode === 'ghost') {
        const s = useStore.getState();
        const cell = view.pickCell(p.x, p.y, true);
        if (s.draft && cell) s.setDraftOrigin(cell.x - grab.x, cell.y - grab.y);
        return;
      }
      if (mode === 'tap' && Math.hypot(p.x - start.x, p.y - start.y) > SLOP) {
        stopTimer();
        mode = 'pan';
      }
      if (mode === 'pan') {
        view.pan.x += p.x - old.x;
        view.pan.y += p.y - old.y;
        clampPan();
      }
    };

    const clampPan = () => {
      const lim = 40 + (view.zoom - 0.8) * 260;
      view.pan.x = Math.max(-lim, Math.min(lim, view.pan.x));
      view.pan.y = Math.max(-lim, Math.min(lim, view.pan.y));
    };

    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      stopTimer();
      const s = useStore.getState();
      if (mode === 'tap' && s.screen === 'prep' && s.game && e.type === 'pointerup') {
        if (s.draft) {
          const cell = view.pickCell(start.x, start.y);
          if (cell) s.moveDraftTo(cell.x, cell.y);
        } else {
          sfx.tap();
          s.selectFixture(hit === s.selectedId ? null : hit);
        }
      }
      if (pts.size === 0) mode = 'none';
      else if (mode === 'pinch') {
        mode = 'pan';
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      view.zoom = Math.max(0.8, Math.min(3, view.zoom * Math.exp(-e.deltaY * 0.0012)));
      clampPan();
    };
    const lostCtx = (e: Event) => {
      e.preventDefault();
      setFailed('画面中断');
    };
    // 电脑上：方向键挪、R 旋转、回车放下、Esc 取消
    const key = (e: KeyboardEvent) => {
      const s = useStore.getState();
      if (s.screen !== 'prep' || !s.draft) return;
      const step: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
      const d = step[e.key];
      if (d) {
        e.preventDefault();
        s.setDraftOrigin(s.draft.x + d[0], s.draft.y + d[1]);
      } else if (e.key === 'r' || e.key === 'R') s.rotate();
      else if (e.key === 'Enter' && e.target === document.body) s.confirmDraft();
      else if (e.key === 'Escape') s.cancelDraft();
    };
    window.addEventListener('keydown', key);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('wheel', wheel, { passive: false });
    canvas.addEventListener('webglcontextlost', lostCtx);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      stopTimer();
      unsub();
      ro.disconnect();
      setView(null);
      window.removeEventListener('keydown', key);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('webglcontextlost', lostCtx);
      layer.replaceChildren();
      view.dispose();
    };
  }, []);

  return (
    <div className="stage">
      <canvas ref={canvasRef} role="img" aria-label="店面" />
      <div className="layer" ref={layerRef} />
      {failed !== null && (
        <div className="nogl">
          <b>3D 画面没能打开</b>
          <span>关掉其他网页再刷新试试，或换系统自带的浏览器。</span>
          <small>原因：{failed}</small>
          <button className="btn go" onClick={() => location.reload()}>
            刷新
          </button>
        </div>
      )}
    </div>
  );
}
