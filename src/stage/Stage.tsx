import { useEffect, useRef, useState } from 'react';
import type { WebGLRenderer } from 'three';
import { sfx } from '../audio/sfx';
import type { Battle, BattleEvent } from '../game/battle';
import { act } from '../game/bots';
import { KINDS, TIER_NAME } from '../game/kinds';
import { createRng } from '../game/rng';
import { decorNow } from '../game/save';
import { coachOf, demoBattle, markSeen, useStore } from '../game/store';
import { ShopView, type Hold } from '../three/view';
import { setCardHandler, setView, type CardDrag } from './bridge';
import { Overlay } from './overlay';
import { lean, Rig } from './rig';

const SLOP = 9;
/** 手指上方多少像素才是货架的位置，免得被手指挡住 */
const LIFT = 46;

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
    const rig = new Rig();
    const overlay = new Overlay(layer);
    let raf = 0;
    let last = performance.now();
    let dead = false;
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let lite = 0;
    const fps = { n: 0, t: 0, value: 0, slow: 0 };

    const resize = () => {
      const r = canvas.parentElement!.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) view.resize(r.width, r.height, dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas.parentElement!);

    // ---------- 首页背后的样板店 ----------
    let demo: { b: Battle; level: number; cd: number; rng: ReturnType<typeof createRng> } | null = null;
    let demoSeed = 5;
    const demoOf = (level: number) => {
      if (!demo || demo.level !== level || demo.b.over) {
        demoSeed += 1;
        demo = { b: demoBattle(demoSeed, level), level, cd: 1, rng: createRng(demoSeed) };
      }
      return demo;
    };

    sfx.on = useStore.getState().music;
    const unsub = useStore.subscribe((s, p) => {
      if (s.music !== p.music) sfx.on = s.music;
      if (s.battle !== p.battle || s.screen !== p.screen) {
        drop();
        overlay.clear();
        rig.reset();
      }
      if (s.tick !== p.tick || s.screen !== p.screen) view.setDecor(decorNow());
    });
    view.setDecor(decorNow());

    // ---------- 战况 → 画面、声音 ----------
    let paidT = 0;
    const onEvent = (e: BattleEvent, b: Battle, loud: boolean) => {
      if (e.kind === 'shot') view.kick(e.bay);
      else if (e.kind === 'hit') {
        const at = view.cellWorld(e.x, e.y, 0.8);
        if (e.splash) view.fx.burst(at.x, 0.3, at.z, 9, ['#ff6b4a', '#ffd43b', '#ffffff'], 0.75 * e.splash);
        else if (e.shelf === 'bulk') view.fx.burst(at.x, 0.8, at.z, 8, ['#ffe1a0', '#ffffff'], 0.8);
        else view.fx.emit({ x: at.x, y: at.y, z: at.z, size: e.crit ? 0.6 : 0.3, color: KINDS[e.shelf].color, max: 0.22 });
        if (e.crit) {
          at.y += 0.7;
          if (loud) overlay.float('爆单！', at, 'hot', 0.7);
          view.fx.burst(at.x, at.y, at.z, 7, ['#ff8a2a', '#ffe27a'], 0.8, 'star');
        }
        if (loud) sfx.hit(e.shelf === 'bulk' || e.splash > 0);
      } else if (e.kind === 'pulse') {
        const at = view.bayWorld(e.bay);
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          view.fx.emit({ x: at.x, y: 0.25, z: at.z, vx: Math.cos(a) * e.range * 2.1, vz: Math.sin(a) * e.range * 2.1, size: 0.34, color: i % 2 ? '#aeefff' : '#ffffff', max: 0.42 });
        }
      } else if (e.kind === 'paid') {
        const at = view.cellWorld(e.x, e.y, 1.4);
        const boss = e.guest === 'boss';
        view.fx.coins(at.x, 1, at.z, boss ? 22 : e.guest === 'cart' ? 6 : 2);
        view.fx.emit({ icon: 'heart', x: at.x, y: 1.3, z: at.z, vy: 1.5, size: boss ? 1.1 : 0.55, color: '#ffffff', max: 0.7 });
        if (loud) {
          if (boss || e.guest === 'cart' || paidT <= 0) {
            overlay.float(`+${e.coins}`, at, boss ? 'gold big' : 'gold', 0.9);
            paidT = 0.12;
          }
          sfx.coin(boss);
        }
        if (boss) {
          view.fx.burst(at.x, 1.4, at.z, 60, ['#ffd23f', '#fff6c8', '#ff8a3d'], 1.7, 'star');
          view.bump(0.6);
        }
      } else if (e.kind === 'leak' && loud) {
        overlay.float(`口碑 −${e.hearts}`, view.cellWorld(e.x, e.y - 0.6, 1.6), 'bad big', 1.4);
        view.bump(0.8);
        navigator.vibrate?.(60);
        sfx.lost();
      } else if (e.kind === 'place' && loud) sfx.place();
      else if (e.kind === 'merge') {
        view.mergeFx(e.bay, e.tier);
        if (!loud) return;
        const at = view.topOf(e.bay);
        overlay.float(e.jump ? `连跳！${TIER_NAME[e.tier - 1]}` : TIER_NAME[e.tier - 1], at, e.tier >= 4 ? 'gold big' : 'big', e.tier >= 4 ? 1.6 : 1.1);
        sfx.upgrade(Math.min(4, e.tier));
        navigator.vibrate?.(e.tier >= 4 ? [20, 40, 40] : 18);
        if (e.tier >= 4) rig.focus({ x: at.x, z: at.z, zoom: 1.7 }, 0.9);
      } else if (e.kind === 'stun' && loud) {
        overlay.float('被弄乱了', view.topOf(e.bay), 'bad', 1);
        sfx.no();
      } else if (e.kind === 'wave' && loud) {
        if (e.boss) sfx.alarm();
        else sfx.bell();
      } else if (e.kind === 'boss' && loud) {
        const at = view.cellWorld(b.def.map.path[1].x, b.def.map.path[1].y);
        rig.focus({ x: at.x, z: at.z + 0.6, zoom: 1.6 }, 1.2);
        overlay.float('大老板来了！', view.cellWorld(b.def.map.path[1].x + (b.def.map.board.entryX ? -1.5 : 1.5), 1.2, 1.8), 'hot big', 1.8);
      } else if (e.kind === 'clear' && loud) {
        overlay.float(`这一波招呼完了 +${e.coins}`, view.cellWorld(b.def.map.board.cols / 2, b.def.map.board.rows / 2, 1.5), 'gold big', 1.4);
        sfx.star(1);
      } else if (e.kind === 'shout') {
        view.shoutAt(e.bay);
        if (loud) {
          overlay.float('走过路过！', view.topOf(e.bay), 'hot', 0.9);
          sfx.shout();
          markSeen('shout');
        }
      } else if (e.kind === 'fever') {
        view.goldFx();
        if (loud) {
          sfx.gold();
          navigator.vibrate?.(40);
          markSeen('sale');
        }
      } else if (e.kind === 'charged' && loud) sfx.bell();
      else if (e.kind === 'tip' && loud) overlay.float(`+${e.coins}`, view.topOf(e.bay), 'tip', 0.8);
      else if (e.kind === 'won' && loud) {
        view.goldFx();
        sfx.gold();
      } else if (e.kind === 'lost' && loud) sfx.over();
    };

    // ---------- 主循环 ----------
    let insetT = 0;
    let endT = 0;
    let coachKey = '';
    let coachT = 0;
    const loop = (now: number) => {
      if (dead) return;
      raf = requestAnimationFrame(loop);
      const real = (now - last) / 1000;
      last = now;
      const dt = Math.min(0.05, real);
      paidT -= dt;
      const s = useStore.getState();
      let b = s.battle;
      const playing = s.screen === 'battle' && !!b;
      view.sway = !b;
      if (playing && b) {
        view.setBattle(b);
        if (!s.paused) {
          for (let i = 0; i < s.speed; i++) {
            // 固定步长：同样的操作，快机慢机结果一样
            b.update(dt);
          }
        }
        for (const e of b.drain()) onEvent(e, b, true);
        view.setTime(b.over ? 3 : Math.min(2.6, 0.4 + (b.wave / Math.min(16, b.def.waves)) * 2.2));
        if (b.over) {
          endT += dt;
          if (endT > (b.phase === 'won' ? 1.5 : 1.1)) {
            endT = 0;
            s.finish();
          }
        } else endT = 0;
      } else if (!b) {
        const d = demoOf(s.level);
        b = d.b;
        view.setBattle(b);
        b.update(dt);
        d.cd -= dt;
        if (b.phase === 'perk') b.pick(0);
        if (b.phase === 'gift') b.gift(b.bays.findIndex((x) => x && x.tier < 5));
        if (b.phase === 'down') b.giveUp();
        if (d.cd <= 0) {
          d.cd = 0.9;
          act(b, 'skilled', d.rng.next());
        }
        for (const e of b.drain()) onEvent(e, b, false);
        view.setTime(1);
      }
      if (b) {
        const { cols, rows } = b.def.map.board;
        const look = rig.update(dt, playing ? lean(b.guests.map((g) => ({ x: g.x - cols / 2, z: g.y - rows / 2, k: g.dist / b.length }))) : { x: 0, z: 0, zoom: 1 });
        view.lookAt(look);
        b.def.map.bays.forEach((bay, i) => {
          const show = playing && !b.rented[i];
          overlay.tag(`rent${i}`, show ? `<b>租 ¥${bay.rent}</b>` : null, view.bayWorld(i, 0.1), b.coins >= bay.rent ? 'rent can' : 'rent');
        });
      }
      // 新手小手
      const c = playing && b && !s.paused && !drag ? coachOf(b, s.level, s.mode) : null;
      const key = c?.id ?? '';
      if (key !== coachKey) {
        coachKey = key;
        coachT = 0;
      }
      coachT += dt;
      const base = canvas.getBoundingClientRect();
      const spot = (sel: string) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return r ? { x: r.left - base.left + r.width / 2, y: r.top - base.top + r.height * 0.55 } : null;
      };
      let hand: { a: { x: number; y: number }; b: { x: number; y: number } } | null = null;
      if (c?.at && coachT > 0.35) {
        if ('drag' in c.at) hand = { a: view.project(view.bayWorld(c.at.drag[0], 0.7)), b: view.project(view.bayWorld(c.at.drag[1], 0.7)) };
        else {
          const p = 'card' in c.at ? spot(`[data-card="${c.at.card}"]`) : 'call' in c.at ? spot('[data-call]') : 'sale' in c.at ? spot('[data-sale]') : view.project(view.bayWorld(c.at.bay, 0.7));
          if (p) hand = { a: p, b: p };
        }
      }
      overlay.point(hand, coachT);

      insetT -= dt;
      if (insetT <= 0) {
        insetT = 0.25;
        const top = document.querySelector('[data-inset="top"]')?.getBoundingClientRect();
        const bot = document.querySelector('[data-inset="bottom"]')?.getBoundingClientRect();
        view.setInsets({ top: top ? top.bottom - base.top + 4 : 130, bottom: playing ? 216 : bot ? base.bottom - bot.top : 300 });
      }
      view.frame(dt);
      overlay.update(view, dt);

      fps.n++;
      fps.t += real;
      if (fps.t >= 1) {
        fps.value = fps.n / fps.t;
        fps.n = 0;
        fps.t = 0;
        // 跑不动就一档一档省：先收光柱和路人，再降清晰度，最后减半阴影。卡得厉害时不等
        const bad = fps.value < 28 ? 2 : fps.value < 48 ? 1 : 0;
        fps.slow = bad && !document.hidden ? fps.slow + bad : 0;
        if (fps.slow >= 3) {
          fps.slow = 0;
          if (lite === 0) lite = 1;
          else if (dpr > 1.35) dpr = Math.max(1.35, dpr - 0.35);
          else if (lite === 1) lite = 2;
          else dpr = Math.max(1, dpr - 0.2);
          view.setLite(lite);
          resize();
        }
        const tag = document.getElementById('fps');
        if (tag) tag.textContent = `${fps.value.toFixed(0)} 帧/秒 · 清晰度 ${dpr.toFixed(2)} · 省电 ${lite} · 绘制 ${view.drawCalls} 次 · ${(view.triangles / 1000).toFixed(0)}k 面`;
      }
    };
    setView(view);

    // ---------- 手势：点货架吆喝，拖货架合成，从卡片往上拖就是自己挑位置 ----------
    let drag: { id: number; from: number; card: CardDrag | null; sx: number; sy: number; live: boolean; hold: Hold | null; sell: boolean } | null = null;
    const local = (e: { clientX: number; clientY: number }) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    function drop() {
      drag = null;
      rig.still = false;
      view.setHold(null);
      useStore.getState().setHolding(null);
    }
    const usable = () => {
      const s = useStore.getState();
      return s.screen === 'battle' && s.battle && !s.paused && !s.battle.over && s.battle.phase !== 'perk' && s.battle.phase !== 'down' ? s.battle : null;
    };
    const down = (e: PointerEvent) => {
      sfx.unlock();
      const b = usable();
      if (!b || drag) return;
      const p = local(e);
      const bay = view.pickBay(p.x, p.y);
      if (bay === null) return;
      rig.still = true;
      drag = { id: e.pointerId, from: bay, card: null, sx: e.clientX, sy: e.clientY, live: false, hold: null, sell: false };
    };
    setCardHandler((card, e) => {
      sfx.unlock();
      if (!usable() || drag) return;
      rig.still = true;
      drag = { id: e.pointerId, from: -1, card, sx: e.clientX, sy: e.clientY, live: false, hold: null, sell: false };
    });
    const move = (e: PointerEvent) => {
      const b = usable();
      if (!drag || e.pointerId !== drag.id) return;
      if (!b) return drop();
      if (!drag.live) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < SLOP) return;
        const s = drag.card ? null : b.bays[drag.from];
        if (!drag.card && !s) return;
        drag.live = true;
        drag.hold = { from: drag.from, kind: drag.card?.kind ?? s!.kind, tier: drag.card?.tier ?? s!.tier, over: null, x: 0, z: 0 };
        if (s) useStore.getState().setHolding({ from: drag.from, refund: b.refundOf(drag.from) });
        sfx.tap();
      }
      const p = local(e);
      const at = view.floorAt(p.x, p.y - LIFT);
      const low = p.y > canvas.clientHeight - 200;
      drag.sell = !drag.card && low;
      const over = low ? null : view.nearBay(at);
      const h = drag.hold!;
      drag.hold = { ...h, x: at.x, z: at.z, over: over !== null && b.rented[over] ? over : null };
      view.setHold(drag.hold);
      document.querySelector('.bin')?.classList.toggle('on', drag.sell);
    };
    const up = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      const b = usable();
      const { showToast } = useStore.getState();
      drop();
      if (!b || e.type === 'pointercancel') return;
      if (!d.live) {
        if (d.card) return purchase(b, d.card.offer);
        if (!b.rented[d.from]) {
          if (b.rent(d.from)) sfx.place();
          else {
            sfx.no();
            showToast('钱不够租这个货位');
          }
        } else if (b.phase === 'gift') {
          if (!b.gift(d.from)) {
            sfx.no();
            showToast(b.bays[d.from] ? '这件已经到顶了' : '点一件摆好的货架');
          }
        } else if (b.bays[d.from]) {
          if (!b.shout(d.from)) {
            sfx.no();
            if (b.shoutT > 0) showToast(`嗓子还要歇 ${Math.ceil(b.shoutT)} 秒`);
          }
        }
        return;
      }
      if (d.sell) {
        const n = b.refundOf(d.from);
        if (b.sell(d.from)) {
          sfx.coin();
          showToast(`拆掉了，退回 ¥${n}`);
        }
        return;
      }
      const to = d.hold!.over;
      if (d.card) {
        if (to !== null) purchase(b, d.card.offer, to);
        return;
      }
      if (to === null || to === d.from) return;
      const r = b.drag(d.from, to);
      if (r === 'move' || r === 'swap') sfx.place();
      else if (r === 'no') sfx.no();
    };
    const purchase = (b: Battle, i: number, bay?: number) => {
      const r = b.buy(i, bay);
      if (r === 'ok') return;
      sfx.no();
      useStore.getState().showToast(r === 'poor' ? '钱不够，先招呼几位顾客' : r === 'full' ? '货位满了，合成或拆掉一件' : '这里放不下');
    };
    canvas.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    const hide = () => {
      const s = useStore.getState();
      if (document.hidden && s.screen === 'battle') s.setPaused(true);
    };
    document.addEventListener('visibilitychange', hide);
    raf = requestAnimationFrame(loop);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      unsub();
      ro.disconnect();
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      document.removeEventListener('visibilitychange', hide);
      setCardHandler(null);
      setView(null);
      view.dispose();
    };
  }, []);

  return (
    <div className="stage">
      <canvas ref={canvasRef} role="img" aria-label="店面" />
      <div className="layer" ref={layerRef} />
      {failed && (
        <div className="nogl">
          <h2>这台设备打不开 3D 画面</h2>
          <p>换一个浏览器，或把系统更新一下再试。</p>
          <small>{failed}</small>
        </div>
      )}
    </div>
  );
}

