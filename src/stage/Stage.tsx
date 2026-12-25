import { useEffect, useRef, useState } from 'react';
import type { WebGLRenderer } from 'three';
import { sfx } from '../audio/sfx';
import type { Battle, BattleEvent, Guest, Phase } from '../game/battle';
import { act } from '../game/bots';
import { GUESTS, KINDS, SIGS, TIER_NAME, type Tier } from '../game/kinds';
import { RISKS } from '../game/perks';
import { createRng } from '../game/rng';
import { decorNow } from '../game/save';
import { coachOf, demoBattle, markSeen, useStore } from '../game/store';
import { ShopView, type Hold } from '../three/view';
import { LAND } from '../three/parcel';
import { setCardHandler, setView, type CardDrag } from './bridge';
import { coming, freeMerges, parcelOf, primeText, unpack } from './coming';
import { between, COIN_PX, grabOf, isTap, overOf, parcelHit, SLOP, stale, type Grab } from './gesture';
import { Overlay } from './overlay';
import { lean, Rig } from './rig';
import './stage.css';
import { Governor, STEP, Stepper, Tempo } from './tempo';

/** 手指上方多少像素才是货架的位置，免得被手指挡住 */
const LIFT = 46;
/** 手指扫小费够得着多远（格） */
const REACH = 0.9;
/** 大老板走到哪儿开始静场、走到哪儿整个人进了门（沿通道的格数） */
const BOSS_HUSH = 1.5;
const BOSS_IN = 1.95;
/** 厂家来送货，等玩家点一件货架的时候 */
const GIFT = '先点一件货架，升一级';
/** 省画质的几档：先收光柱和一点清晰度，再减路人、阴影 */
const QUALITY = [{ lite: 0, dpr: 2 }, { lite: 1, dpr: 1.6 }, { lite: 2, dpr: 1.3 }, { lite: 2, dpr: 1 }];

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
    let stop: (() => void) | null = null;
    let gone = false;
    const fail = (e: unknown) => {
      const why = e instanceof Error ? e.message : String(e);
      queueMicrotask(() => setFailed(why || '未知原因'));
    };
    /** 首页先亮出来，3D 一格一格地搭，中间让手指能插进来 */
    const boot = async () => {
      await painted();
      if (gone) return;
      const view = new ShopView(canvas, makeCanvas);
      const { width, height } = canvas.parentElement!.getBoundingClientRect();
      if (width > 0 && height > 0) view.resize(width, height, Math.min(2, window.devicePixelRatio || 1));
      await breath();
      view.light();
      await breath();
      if (gone) return view.dispose();
      const s = useStore.getState();
      const sample = s.battle ? null : { b: demoBattle(6, s.level), level: s.level };
      view.setBattle(s.battle ?? sample!.b);
      await breath();
      await view.warm();
      if (gone) return view.dispose();
      stop = run(view, canvas, layer, sample);
    };
    if (flatRenderer) {
      try {
        stop = run(new ShopView(canvas, makeCanvas, flatRenderer(canvas)), canvas, layer, null);
      } catch (e) {
        fail(e);
      }
    } else boot().catch(fail);
    return () => {
      gone = true;
      stop?.();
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

/** 等这一屏真的画出来；页面藏着的时候没有下一帧，到点也往下走 */
const painted = () => new Promise<void>((ok) => {
  const late = setTimeout(ok, 300);
  requestAnimationFrame(() => setTimeout(() => {
    clearTimeout(late);
    ok();
  }, 0));
});
const breath = () => new Promise<void>((ok) => setTimeout(ok, 0));

/** 手慢没扫到的小费自己进来一半 */
type Seen = BattleEvent;

/** 店面开张：战况、镜头、手势全在这里转。返回收摊用的函数 */
function run(view: ShopView, canvas: HTMLCanvasElement, layer: HTMLElement, sample: { b: Battle; level: number } | null): () => void {
  const rig = new Rig();
  const overlay = new Overlay(layer);
  let raf = 0;
  let last = performance.now();
  let dead = false;
  const sharp = Math.min(2, window.devicePixelRatio || 1);
  let dpr = sharp;
  let quality = 0;
  const governor = new Governor(QUALITY.length - 1);
  const fps = { n: 0, t: 0, value: 0 };
  const stepper = new Stepper();
  const tempo = new Tempo();
  const calmQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const setCalm = () => {
    view.calm = tempo.calm = !!calmQuery?.matches;
  };
  setCalm();
  calmQuery?.addEventListener?.('change', setCalm);
  /** 凑近看一眼；减少动态效果时不动镜头 */
  const focus = (x: number, z: number, zoom: number, seconds: number) => {
    if (!tempo.calm) rig.focus({ x, z, zoom }, seconds);
  };

  const resize = () => {
    const r = canvas.parentElement!.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) view.resize(r.width, r.height, dpr);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas.parentElement!);

  // ---------- 首页背后的样板店 ----------
  let demo: { b: Battle; level: number; cd: number; rng: ReturnType<typeof createRng> } | null = sample && { ...sample, cd: 1, rng: createRng(6) };
  let demoSeed = 6;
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
      tempo.reset();
      view.hush = 0;
      boss = null;
      todo = [];
      fresh(s.battle);
    }
    if (s.tick !== p.tick || s.screen !== p.screen) view.setDecor(decorNow());
  });
  view.setDecor(decorNow());

  // ---------- 战况 → 画面、声音 ----------
  /** 过一会儿才放的动静：快递的光飞到了才升级 */
  let todo: { t: number; run: () => void }[] = [];
  /** 慢动作加拉近只留给一局里的头一回；接着打的局，出过的不再算 */
  let first = { gold: true, five: true };
  function fresh(b: Battle | null) {
    first = { gold: !b?.stats.golds, five: !Object.values(b?.book ?? {}).some((x) => x.tier === 5) };
  }
  fresh(useStore.getState().battle);
  /** 说一声要紧的：红横幅、一声警铃、门口两圈红光。text 短一点，12 个字以内 */
  const warn = (text: string) => {
    overlay.warn(text);
    view.warnFx();
    sfx.warn();
    navigator.vibrate?.([25, 60, 25]);
  };
  let paidT = 0;
  let critT = 0;
  /** 正往门口走的大老板；hush 是已经静下来了 */
  let boss: { g: Guest; hush: boolean } | null = null;
  let bossAt = 0;
  /** 这一扫一共捡了多少，停手就清零 */
  let swept = 0;
  let sweptT = 0;
  /** 收钱的地方在屏幕哪儿，硬币往那儿飞 */
  let cash = { x: 200, y: 30 };
  /** 盯着大老板走路：快到门口先静下来，两脚迈进门、整个人都露出来了才放排场 */
  const watchBoss = (b: Battle) => {
    if (!boss) return;
    const { g } = boss;
    const { board } = b.def.map;
    if (!b.guests.includes(g)) {
      view.hush = 0;
      boss = null;
    } else if (!boss.hush) {
      if (g.dist < BOSS_HUSH) return;
      boss.hush = true;
      sfx.hush(0.6);
      view.hush = 1;
      tempo.grab(2.2);
    } else if (g.dist >= BOSS_IN) {
      boss = null;
      view.hush = 0;
      sfx.alarm();
      view.bossFx(g);
      overlay.float('大老板来了！', view.cellWorld(g.x + (board.entryX ? -1.6 : 1.6), g.y + 0.9, 0.4), 'hot huge', 1.8);
      navigator.vibrate?.([30, 40, 60]);
    }
  };
  /** 升了一级。自己合的比白送的响亮；慢动作和拉近只给头一件黄金、头一件璀璨 */
  const merged = (bay: number, tier: Tier, jump: boolean, free: boolean, loud: boolean) => {
    const debut = !free && (tier === 5 ? first.five : tier === 4 && first.gold);
    const grand = debut && loud && tempo.grab(0.9);
    view.mergeFx(bay, tier, free ? 'free' : grand ? 'grand' : 'plain');
    if (!loud) return;
    const at = view.topOf(bay);
    if (free) {
      overlay.float(`升到${TIER_NAME[tier - 1]}`, at, 'gold', 1);
      sfx.lift(tier);
      return;
    }
    if (tier >= 4) first.gold = false;
    if (tier === 5) first.five = false;
    const name = TIER_NAME[tier - 1];
    overlay.float(jump ? `连跳！${name}` : grand ? `头一件${name}！` : name, at, `${tier === 5 ? 'prism' : tier === 4 ? 'gold' : ''} ${grand ? 'huge' : 'big'}`, grand ? 1.6 : 1.1);
    sfx.upgrade(tier);
    navigator.vibrate?.(grand ? [20, 40, 40] : 18);
    // 越高级顿得越久
    if (tier >= 3) tempo.hit(0.04 + tier * 0.015);
    if (grand) {
      tempo.slow(tier === 5 ? 0.5 : 0.36, 0.28);
      focus(at.x, at.z, 1.35, 0.8);
    }
  };
  /** 下一波明显比前面的都难，就说一声；老板那波门口自有排场 */
  const rough = (b: Battle): string | null => {
    const w = b.wave + 1;
    if (b.endless || w >= b.def.waves || w < 4) return null;
    const load = (n: number) => b.preview(n).reduce((k, g) => k + g.n * GUESTS[g.kind].hp, 0);
    const next = b.preview(w);
    if (next.some((g) => g.kind === 'boss')) return null;
    let most = 0;
    for (let i = Math.max(1, w - 3); i < w; i++) if (!b.preview(i).some((g) => g.kind === 'boss')) most = Math.max(most, load(i));
    return most > 0 && load(w) > most * 1.2 ? `下一波人多，先备货！` : null;
  };
  /** 这一批里白送的升级；gifted 是厂家来那回点的；way 是快递的光还要飞几秒 */
  let frees = new Set<BattleEvent>();
  let gifted: BattleEvent | null = null;
  let way = 0;
  /** 规则那边新加的几种，单独接 */
  const onComing = (raw: BattleEvent, b: Battle, loud: boolean): boolean => {
    const e = coming(raw);
    if (e.kind === 'parcel') {
      const { x, y } = e;
      todo.push({ t: LAND, run: () => view.thudFx(x, y) });
      if (!loud) return true;
      sfx.parcel();
      overlay.float('厂家快递到了，点开它', view.cellWorld(x, y, 1), 'note', 2.2);
    } else if (e.kind === 'unpack') {
      const at = view.cellWorld(e.x, e.y, 0.6);
      way = view.unpackFx(e.x, e.y, e.bay ?? null);
      if (!loud) return true;
      sfx.unpack();
      navigator.vibrate?.([12, 40, 22]);
      const { coins } = e;
      if (coins) todo.push({ t: 0.18, run: () => {
        overlay.float(`+${coins}`, at, 'gold big', 1.1);
        for (let i = 0; i < 6; i++) view.coinTo(at, cash.x, cash.y, i * 0.06);
        sfx.coin();
      } });
    } else if (e.kind === 'helper') {
      if (loud && b.bays[e.bay]) overlay.float('店员帮忙升一级', view.bayWorld(e.bay, 0.1), 'note', 1.8);
    } else return false;
    return true;
  };
  /** 一批事件一起看：先认出哪些升级是白送的，快递要先于它带来的升级 */
  const digest = (list: BattleEvent[], b: Battle, loud: boolean) => {
    frees = freeMerges(list);
    way = 0;
    for (const e of list) if (coming(e).kind === 'unpack') onComing(e, b, loud);
    for (const e of list) if (coming(e).kind !== 'unpack' && !onComing(e, b, loud)) onEvent(e, b, loud);
  };
  const onEvent = (e: Seen, b: Battle, loud: boolean) => {
    if (e.kind === 'shot') view.kick(e.bay);
    else if (e.kind === 'hit') {
      const at = view.cellWorld(e.x, e.y, 0.8);
      if (e.splash) view.fx.burst(at.x, 0.3, at.z, 9, ['#ff6b4a', '#ffd43b', '#ffffff'], 0.75 * e.splash);
      else if (e.shelf === 'bulk') view.fx.burst(at.x, 0.8, at.z, 8, ['#ffe1a0', '#ffffff'], 0.8);
      else view.fx.emit({ x: at.x, y: at.y, z: at.z, size: e.crit ? 0.6 : 0.3, color: KINDS[e.shelf].color, max: 0.22 });
      if (e.crit) {
        at.y += 0.7;
        if (loud && critT <= 0) {
          critT = 0.8;
          overlay.float('爆单！', at, 'hot', 0.7);
        }
        view.fx.burst(at.x, at.y, at.z, 5, ['#ff8a2a', '#ffe27a'], 0.7, 'star');
      }
      if (loud) sfx.hit(e.shelf === 'bulk' || e.splash > 0, e.shelf);
    } else if (e.kind === 'pulse') {
      const at = view.bayWorld(e.bay);
      const n = view.fx.busy > 0.5 ? 6 : 12;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        view.fx.emit({ x: at.x, y: 0.25, z: at.z, vx: Math.cos(a) * e.range * 2.1, vz: Math.sin(a) * e.range * 2.1, size: 0.34, color: i % 2 ? '#aeefff' : '#ffffff', max: 0.42 });
      }
    } else if (e.kind === 'paid') {
      const at = view.cellWorld(e.x, e.y, 1.4);
      const boss = e.guest === 'boss';
      view.fx.coins(at.x, 1, at.z, boss ? 22 : e.guest === 'cart' ? 6 : 2);
      view.fx.emit({ icon: 'heart', x: at.x, y: 1.3, z: at.z, vy: 1.5, size: boss ? 1.2 : 0.66, color: '#ffffff', max: 0.75 });
      if (loud) {
        // 连招牌子亮着的时候，零碎的钱数就不飘了
        if (boss || e.guest === 'cart' || (paidT <= 0 && b.streak < 3)) {
          overlay.float(`+${e.coins}`, at, boss ? 'gold big' : 'gold', 0.9);
          paidT = 0.12;
        }
        sfx.coin(boss);
      }
      if (boss) {
        view.fx.burst(at.x, 1.4, at.z, 60, ['#ffd23f', '#fff6c8', '#ff8a3d'], 1.7, 'star');
        view.bump(0.6);
        if (loud) {
          tempo.grab(1, true);
          tempo.slow(0.5, 0.28);
          focus(at.x, at.z, 1.35, 0.9);
        }
      }
    } else if (e.kind === 'leak' && loud) {
      overlay.float(`口碑 −${e.hearts}`, view.cellWorld(e.x, e.y - 0.6, 1.6), 'bad big', 1.4);
      view.bump(0.8);
      navigator.vibrate?.(60);
      sfx.lost();
    } else if (e.kind === 'place' && loud) sfx.place();
    else if (e.kind === 'merge') {
      const free = e === gifted || frees.has(e);
      const wait = free && way ? way : 0;
      const show = () => merged(e.bay, e.tier, e.jump, free, loud);
      if (wait) todo.push({ t: wait, run: show });
      else show();
    } else if (e.kind === 'evolve') {
      view.evolveFx(e.bay, KINDS[e.shelf].color);
      if (!loud) return;
      // 一局里最大的一刻：别的大场面都给它让路
      tempo.grab(1.6, true);
      // 放的时候生意先停一下，玩家一位顾客都不亏
      tempo.wait(0.6);
      const at = view.topOf(e.bay);
      focus(at.x, at.z, 1.4, 0.85);
      overlay.float(SIGS[e.shelf].name, at, 'gold giant', 2.1);
      overlay.float(SIGS[e.shelf].desc, view.bayWorld(e.bay, 0.1), 'note', 2.6);
      sfx.evolve();
      navigator.vibrate?.([30, 50, 30, 50, 90]);
    } else if (e.kind === 'sweep') {
      const at = view.cellWorld(e.x, e.y, 0.3);
      const lucky = e.n % 10 === 0;
      const n = Math.min(4, 1 + Math.floor(e.coins / 6));
      view.fx.burst(at.x, 0.3, at.z, lucky ? 16 : 4, ['#fff6c8', '#ffd23f'], lucky ? 0.9 : 0.5, lucky ? 'star' : 'spark');
      if (!loud) return;
      for (let i = 0; i < n; i++) view.coinTo(at, cash.x, cash.y, i * 0.06);
      swept += e.coins;
      sweptT = 1.1;
      sfx.sweep(e.n);
      overlay.badge('sweep', `+${swept}`, drag?.finger ?? at, lucky ? 'sweep lucky' : 'sweep', 0.9);
      if (lucky) navigator.vibrate?.(22);
      else if (e.n % 2) navigator.vibrate?.(7);
    } else if (e.kind === 'half') {
      const at = view.cellWorld(e.x, e.y, 1.2);
      if (loud) view.coinTo(at, cash.x, cash.y, 0, 0.22);
    } else if (e.kind === 'lure') {
      const at = view.cellWorld(e.x, e.y, 1.9);
      view.fx.burst(at.x, 1.8, at.z, 5, ['#ff8fb0', '#ffd23f'], 0.6, 'star');
    } else if (e.kind === 'rally') {
      if (!loud) return;
      const { cols, rows } = b.def.map.board;
      overlay.float('街坊来帮忙，大促攒满了！', view.cellWorld(cols / 2, rows * 0.4, 1.2), 'hot big', 2);
      sfx.order();
    } else if (e.kind === 'drop') {
      // 没扫到的自己进来一半：安安静静飞一枚，不抢戏
      const at = view.cellWorld(e.x, e.y, 0.25);
      if (loud) view.coinTo(at, cash.x, cash.y, 0.12, 0.22);
    } else if (e.kind === 'streak') {
      const prize = e.coins > 0;
      const at = view.cellWorld(e.x, e.y, 1.7);
      if (!loud) return;
      if (prize) {
        view.fx.burst(at.x, 1.4, at.z, 22, ['#ffd23f', '#ff8a3d', '#ffffff'], 1.2, 'star');
        for (let i = 0; i < 5; i++) view.coinTo(at, cash.x, cash.y, i * 0.07);
      }
      sfx.streak(e.n, prize);
      if (e.n >= 3) overlay.badge('streak', `连招 <b>×${e.n}</b>${prize ? `<i>+${e.coins}</i>` : ''}`, at, `streak s${Math.min(4, Math.floor(e.n / 8))}${prize ? ' prize' : ''}`, prize ? 1.9 : 1.6);
      if (prize) {
        tempo.hit(0.05);
        navigator.vibrate?.(24);
      }
    } else if (e.kind === 'order') {
      if (!loud) return;
      const { cols, rows } = b.def.map.board;
      // 牌子上自己会亮，这里只放一把彩纸
      const at = view.cellWorld(cols / 2, rows * 0.3, 1.2);
      view.fx.burst(at.x, 1.6, at.z, 20, ['#ffd23f', '#6fd6a4', '#ffffff'], 1.3, 'star');
      if (e.order.reward === 'coins') for (let i = 0; i < 4; i++) view.coinTo(at, cash.x, cash.y, i * 0.07);
      sfx.order();
    } else if (e.kind === 'deposit') {
      // 大老板买满一截先付一笔：钱袋子一鼓一鼓的
      const at = view.cellWorld(e.x, e.y, 1.6);
      view.fx.coins(at.x, 1.3, at.z, 8);
      view.fx.burst(at.x, 1.5, at.z, 14, ['#ffd23f', '#fff6c8'], 1, 'star');
      if (!loud) return;
      overlay.float(`老板买账 +${e.coins}`, at, 'gold big', 1.3);
      for (let i = 0; i < 4; i++) view.coinTo(at, cash.x, cash.y, i * 0.07);
      sfx.coin(true);
      tempo.hit(0.05);
      navigator.vibrate?.(20);
    } else if (e.kind === 'pop') view.popFx(e.x, e.y, e.r);
    else if (e.kind === 'zone') {
      const at = view.cellWorld(e.x, e.y);
      view.fx.burst(at.x, 0.3, at.z, 7, ['#ff4d3d', '#ffd23f'], 0.8);
    } else if (e.kind === 'freeze') {
      view.freezeFx(e.bay, e.range);
      if (loud) sfx.freeze();
    } else if (e.kind === 'risk' && loud) {
      const { cols, rows } = b.def.map.board;
      overlay.float(`${RISKS[e.risk].name}！`, view.cellWorld(cols / 2, rows * 0.4, 1.2), 'hot huge', 1.6);
      sfx.risk();
      view.bump(0.4);
    } else if (e.kind === 'stun' && loud) {
      overlay.float('被弄乱了', view.topOf(e.bay), 'bad', 1);
      sfx.no();
    } else if (e.kind === 'wave' && loud) {
      sfx.bell();
    } else if (e.kind === 'boss' && loud) {
      const now = performance.now();
      // 一波来好几位老板，隔得近的不重复摆排场
      if (now - bossAt < 5000) return;
      bossAt = now;
      const g = b.guests.filter((x) => x.kind === 'boss').sort((x, y) => x.dist - y.dist)[0];
      if (g) boss = { g, hush: false };
    } else if (e.kind === 'clear' && loud) {
      overlay.float(`这一波招呼完了 +${e.coins}`, view.cellWorld(b.def.map.board.cols / 2, b.def.map.board.rows / 2, 1.5), 'gold big', 1.4);
      sfx.star(1);
      const text = rough(b);
      if (text) todo.push({ t: 1.5, run: () => warn(text) });
    } else if (e.kind === 'shout') {
      view.shoutAt(e.bay, Math.min(3, b.bays[e.bay]?.hot || 2.7), loud);
      if (loud) {
        overlay.float('走过路过！', view.topOf(e.bay), 'hot big', 0.95);
        sfx.shout();
        tempo.hit(0.05);
        navigator.vibrate?.([18, 40, 26]);
        markSeen('shout');
      }
    } else if (e.kind === 'fever') {
      // 自己放的大促才慢放、拉一下镜头；求情送的那场不算
      const mine = loud && e.n !== undefined && tempo.grab(0.9);
      view.goldFx(!loud || mine ? 50 : 24);
      if (mine) {
        tempo.slow(0.4, 0.3);
        focus(0, 0, 1.12, 0.7);
      }
      if (loud) {
        sfx.gold();
        navigator.vibrate?.(40);
        markSeen('sale');
        if ((e.n ?? 0) >= 3) {
          const { cols, rows } = b.def.map.board;
          overlay.float(e.boss ? '开抢！老板也抢了一轮' : `开抢！${e.n} 位一起抢`, view.cellWorld(cols / 2, rows * 0.4, 1.2), 'hot huge', 1.6);
        }
      }
    } else if (e.kind === 'charged' && loud) sfx.bell();
    else if (e.kind === 'tip' && loud) overlay.float(`+${e.coins}`, view.topOf(e.bay), 'tip', 0.8);
    else if (e.kind === 'won' && loud) {
      view.goldFx();
    } else if (e.kind === 'lost' && loud) sfx.over();
  };

  // ---------- 主循环 ----------
  let shown = false;
  let insetT = 0;
  let panelTop = Infinity;
  let phase: Phase = 'ready';
  let rest = false;
  let giftT = 0;
  const tagIds: { rent: string; ripe: string }[] = [];
  let endT = 0;
  let coachKey = '';
  let coachT = 0;
  const loop = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(loop);
    const real = (now - last) / 1000;
    last = now;
    const dt = Math.min(0.1, real);
    const pace = tempo.rate(dt);
    paidT -= dt;
    critT -= dt;
    if (todo.length && !useStore.getState().paused) {
      const due = todo.filter((x) => (x.t -= dt) <= 0);
      todo = todo.filter((x) => x.t > 0);
      due.forEach((x) => x.run());
    }
    if ((sweptT -= dt) <= 0) swept = 0;
    const s = useStore.getState();
    let b = s.battle;
    const playing = s.screen === 'battle' && !!b;
    view.sway = !b;
    if (playing && b) {
      // 嗓子歇好、店里又有人的那一下，轻轻叮一声
      const hoarse = b.shoutT > 0;
      if (rest && !hoarse && b.phase === 'wave' && b.guests.length > 2) sfx.ready();
      rest = hoarse;
    }
    if (playing && b) {
      view.setBattle(b);
      if (!s.paused && !tempo.held) for (let n = stepper.take(dt * pace, s.speed); n > 0; n--) b.update(STEP);
      view.lead = s.paused || b.halted || tempo.held ? 0 : stepper.lead;
      if (b.phase !== phase) {
        phase = b.phase;
        if (phase === 'gift') giftT = now;
        // 停下来等玩家拿主意了，手上拖着的先放下
        if (b.halted || b.over) drop();
      }
      digest(b.drain(), b, true);
      watchBoss(b);
      view.setTime(b.over ? 3 : Math.min(2.6, 0.4 + (b.wave / Math.min(16, b.def.waves)) * 2.2));
      if (b.over) {
        endT += dt;
        if (endT > (b.phase === 'won' ? 1.5 : 0.7)) {
          endT = 0;
          s.finish();
        }
      } else endT = 0;
    } else if (!b) {
      const d = demoOf(s.level);
      b = d.b;
      view.setBattle(b);
      for (let n = stepper.take(dt); n > 0; n--) b.update(STEP);
      view.lead = stepper.lead;
      d.cd -= dt;
      if (b.phase === 'perk') b.pick(0);
      if (b.phase === 'gift') b.gift(b.bays.findIndex((x) => x && x.tier < 5));
      if (b.phase === 'down') b.giveUp();
      if (d.cd <= 0) {
        d.cd = 0.9;
        act(b, 'skilled', d.rng.next());
      }
      digest(b.drain(), b, false);
      view.setTime(1);
    }
    if (b) {
      const { cols, rows } = b.def.map.board;
      const look = rig.update(dt, playing ? lean(b.guests.map((g) => ({ x: g.x - cols / 2, z: g.y - rows / 2, k: g.dist / b.length }))) : { x: 0, z: 0, zoom: 1 });
      view.lookAt(look);
      const box = parcelOf(b);
      if (box) {
        const at = view.cellWorld(box.x, box.y);
        view.parcel.show(at.x, at.z, box.t);
      } else if (view.parcel.at) view.parcel.take();
      const left = view.parcel.left;
      overlay.timer(box && left !== null ? view.cellWorld(box.x, box.y, 0.32) : null, left ?? 0);
      b.def.map.bays.forEach((bay, i) => {
        const { rent, ripe } = tagIds[i] ?? (tagIds[i] = { rent: `rent${i}`, ripe: `ripe${i}` });
        if (playing && !b.rented[i]) overlay.tag(rent, `<i>旺铺 ${primeText()}</i><b>租 ¥${bay.rent}</b>`, view.bayWorld(i, 0.1), b.coins >= bay.rent ? 'rent can' : 'rent');
        else overlay.tag(rent, null);
        if (playing && !b.halted && !b.over && drag?.from !== i && b.ripe(i)) overlay.tag(ripe, '<b>点我变身</b>', view.topOf(i), 'ripe');
        else overlay.tag(ripe, null);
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
        const p = 'card' in c.at ? spot(`[data-card="${c.at.card}"]`) : 'call' in c.at ? spot('[data-call]') : 'sale' in c.at ? spot('[data-sale]') : 'floor' in c.at ? view.project(view.cellWorld(c.at.floor.x, c.at.floor.y, 0.1)) : view.project(view.bayWorld(c.at.bay, 0.7));
        if (p) hand = { a: p, b: p };
      }
    }
    overlay.point(hand, coachT);

    insetT -= dt;
    if (insetT <= 0) {
      insetT = 0.25;
      const top = document.querySelector('[data-inset="top"]')?.getBoundingClientRect();
      const bot = document.querySelector('[data-inset="bottom"]')?.getBoundingClientRect();
      panelTop = bot ? bot.top - base.top : Infinity;
      const purse = document.querySelector('.cash')?.getBoundingClientRect();
      if (purse) cash = { x: purse.left - base.left + 16, y: purse.top - base.top + purse.height / 2 };
      view.setInsets({ top: top ? top.bottom - base.top + 4 : 130, bottom: bot ? Math.round(base.bottom - bot.top) + (playing ? 12 : 0) : playing ? 216 : 300 });
    }
    view.frame(dt * pace, dt);
    if (!shown) canvas.classList.add('on');
    shown = true;
    overlay.update(view, dt);

    fps.n++;
    fps.t += real;
    if (fps.t >= 1) {
      fps.value = fps.n / fps.t;
      fps.n = 0;
      fps.t = 0;
      // 跑不动就一档一档省；省了没用（锁帧、省电模式）就退回来，不白白糊掉
      if (document.hidden) governor.skip();
      const q = document.hidden ? quality : governor.feed(fps.value);
      if (q !== quality) {
        quality = q;
        dpr = Math.min(sharp, QUALITY[q].dpr);
        view.setLite(QUALITY[q].lite);
        resize();
      }
      const tag = document.getElementById('fps');
      if (tag) tag.textContent = `${fps.value.toFixed(0)} 帧/秒 · 清晰度 ${dpr.toFixed(2)} · 省电 ${quality} · 绘制 ${view.drawCalls} 次 · ${(view.triangles / 1000).toFixed(0)}k 面`;
    }
  };
  setView(view);

  // ---------- 手势：点货架吆喝或变身，点快递箱就拆，拖货架合成，从卡片往上拖就是自己挑位置，在地上划就是扫小费 ----------
  interface Drag {
    id: number;
    grab: Grab | 'card';
    from: number;
    card: CardDrag | null;
    /** 按着的那张卡片在哪儿：松手还在上面就算点它 */
    rect: DOMRect | null;
    sx: number;
    sy: number;
    at: number;
    phase: Phase;
    /** 离按下的地方最远到过多少像素 */
    far: number;
    live: boolean;
    hold: Hold | null;
    sell: boolean;
    /** 扫小费时手指的位置 */
    finger: { x: number; y: number } | null;
  }
  let drag: Drag | null = null;
  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function drop() {
    drag = null;
    rig.still = false;
    view.broom = null;
    view.setHold(null);
    useStore.getState().setHolding(null);
  }
  const usable = () => {
    const s = useStore.getState();
    return s.screen === 'battle' && s.battle && !s.paused && !s.battle.over && s.battle.phase !== 'perk' && s.battle.phase !== 'down' ? s.battle : null;
  };
  const grabbed = (e: { pointerId: number; clientX: number; clientY: number }, b: Battle, d: Pick<Drag, 'grab' | 'from' | 'card' | 'rect'>) => {
    rig.still = true;
    drag = { ...d, id: e.pointerId, sx: e.clientX, sy: e.clientY, at: performance.now(), phase: b.phase, far: 0, live: false, hold: null, sell: false, finger: null };
  };
  /** 从上一个位置扫到 p，中间不漏 */
  const sweepTo = (b: Battle, d: Drag, p: { x: number; y: number }) => {
    for (const q of between(d.finger ?? p, p, 14)) {
      const c = view.cellAt(q.x, q.y);
      d.finger = q;
      view.broom = { ...c, r: REACH };
      b.sweep(c.x, c.y, REACH);
    }
    d.finger = p;
    const f = view.floorAt(p.x, p.y);
    view.fx.emit({ x: f.x, y: 0.12, z: f.z, size: 0.4, color: '#ffe9a0', max: 0.3, vr: 3 });
  };
  const down = (e: PointerEvent) => {
    sfx.unlock();
    const b = usable();
    if (!b || drag) return;
    const p = local(e);
    const bay = view.pickBay(p.x, p.y);
    const shelf = bay !== null && !!b.bays[bay];
    const gift = b.phase === 'gift';
    const box = parcelHit(view.parcelGap(p.x, p.y), view.hitBay(p.x, p.y) !== null);
    const grab = box && !gift ? 'parcel' : grabOf({ shelf, locked: bay !== null && !b.rented[bay], coin: b.tips.length ? view.tipGap(p.x, p.y) : Infinity, gift });
    grabbed(e, b, { grab, from: bay ?? -1, card: null, rect: null });
    if (grab === 'sweep') sweepTo(b, drag!, p);
  };
  setCardHandler((card, e) => {
    sfx.unlock();
    const b = usable();
    if (!b || drag) return;
    grabbed(e, b, { grab: 'card', from: -1, card, rect: document.querySelector(`[data-card="${card.offer}"]`)?.getBoundingClientRect() ?? null });
  });
  const move = (e: PointerEvent) => {
    const b = usable();
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    if (!b) return drop();
    d.far = Math.max(d.far, Math.hypot(e.clientX - d.sx, e.clientY - d.sy));
    const p = local(e);
    // 从没租的货位、快递箱上划出去，也是在扫地
    if ((d.grab === 'pad' || d.grab === 'parcel') && d.far > COIN_PX) d.grab = 'sweep';
    if (d.grab === 'sweep') return sweepTo(b, d, p);
    if (d.grab === 'pad' || d.grab === 'parcel') return;
    if (!d.live) {
      if (d.far < SLOP) return;
      const s = d.card ? null : b.bays[d.from];
      if (!d.card && !s) return;
      d.live = true;
      d.hold = { from: d.from, kind: d.card?.kind ?? s!.kind, tier: d.card?.tier ?? s!.tier, sig: s?.sig, over: null, x: 0, z: 0 };
      if (s) useStore.getState().setHolding({ from: d.from, refund: b.refundOf(d.from) });
      sfx.tap();
    }
    const at = view.floorAt(p.x, p.y - LIFT);
    const low = p.y > panelTop;
    d.sell = !d.card && low;
    const over = overOf(d.far, d.card ? null : d.from, low ? null : view.nearBay(at));
    d.hold = { ...d.hold!, x: at.x, z: at.z, over: over !== null && b.rented[over] ? over : null };
    view.setHold(d.hold);
    document.querySelector('.bin')?.classList.toggle('on', d.sell);
  };
  const tapBay = (b: Battle, bay: number) => {
    const { showToast } = useStore.getState();
    if (b.phase === 'gift') {
      if (b.gift(bay)) gifted = [...b.events].reverse().find((x) => x.kind === 'merge') ?? null;
      else {
        sfx.no();
        showToast(b.bays[bay] ? '这件已经到顶了，换一件' : GIFT);
      }
    } else if (!b.rented[bay]) {
      if (b.rent(bay)) sfx.place();
      else {
        sfx.no();
        showToast('钱不够租这个货位');
      }
    } else if (b.bays[bay] && !b.evolve(bay) && !b.shout(bay)) {
      sfx.no();
      if (b.shoutT > 0) showToast(`嗓子还要歇 ${Math.ceil(b.shoutT)} 秒`);
    }
  };
  const up = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    const b = usable();
    const { showToast } = useStore.getState();
    const now = performance.now();
    drop();
    if (!b || e.type === 'pointercancel' || stale(d.phase, b.phase, now - giftT)) return;
    const tap = isTap(now - d.at, d.far);
    if (d.grab === 'parcel') {
      if (!unpack(b)) sfx.no();
      return;
    }
    if (d.grab === 'sweep') {
      // 硬币正好贴着货架：捡了钱，这一点也照样算点货架
      if (tap && d.from >= 0 && b.bays[d.from]) tapBay(b, d.from);
      return;
    }
    if (d.card) {
      const o = b.offers[d.card.offer];
      // 按着的时候换了一批，手底下已经不是那张了
      if (!o || o.kind !== d.card.kind || o.tier !== d.card.tier) return;
      const r = d.rect;
      const home = !!r && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
      if (tap || home) return purchase(b, d.card.offer);
      const to = d.hold?.over ?? null;
      if (to !== null) purchase(b, d.card.offer, to);
      return;
    }
    if (tap || !d.live) return tapBay(b, d.from);
    if (d.sell) {
      const n = b.refundOf(d.from);
      if (b.sell(d.from)) {
        sfx.coin();
        showToast(`拆掉了，退回 ¥${n}`);
      }
      return;
    }
    const to = d.hold!.over;
    if (to === null || to === d.from) return;
    const r = b.drag(d.from, to);
    if (r === 'move' || r === 'swap') sfx.place();
    else if (r === 'no') sfx.no();
  };
  const purchase = (b: Battle, i: number, bay?: number) => {
    if (b.phase === 'gift') {
      sfx.no();
      useStore.getState().showToast(GIFT);
      return;
    }
    const r = b.buy(i, bay);
    if (r === 'ok') return;
    sfx.no();
    useStore.getState().showToast(r === 'poor' ? '钱不够，先招呼几位顾客' : r === 'full' ? '货位满了，合成或拆掉一件' : '这里放不下');
  };
  canvas.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  // 切到后台、来电话：手上拖着的先放下，不然回来再也点不动
  const hide = () => {
    drop();
    const s = useStore.getState();
    if (document.hidden && s.screen === 'battle') s.setPaused(true);
  };
  const blur = () => drop();
  document.addEventListener('visibilitychange', hide);
  window.addEventListener('blur', blur);
  const lost = () => {
    const s = useStore.getState();
    if (s.screen === 'battle') s.setPaused(true);
  };
  const restored = () => view.restore();
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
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
    window.removeEventListener('blur', blur);
    canvas.removeEventListener('webglcontextlost', lost);
    canvas.removeEventListener('webglcontextrestored', restored);
    calmQuery?.removeEventListener?.('change', setCalm);
    setCardHandler(null);
    setView(null);
    view.dispose();
  };
}
