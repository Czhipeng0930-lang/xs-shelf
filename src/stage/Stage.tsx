import { useEffect, useRef, useState } from 'react';
import type { WebGLRenderer } from 'three';
import { sfx } from '../audio/sfx';
import type { Battle, BattleEvent, Guest, Phase } from '../game/battle';
import { act } from '../game/bots';
import { BOSSES, KINDS, SIGS, TIER_NAME, type Tier } from '../game/kinds';
import { RISKS } from '../game/perks';
import { createRng } from '../game/rng';
import { decorNow } from '../game/save';
import { coachOf, demoBattle, markSeen, useStore } from '../game/store';
import { ShopView, type Hold } from '../three/view';
import { LAND } from '../three/parcel';
import { setCardHandler, setView, type CardDrag } from './bridge';
import { bossNote, freeMerges, primeText, trickWord, type Trick } from './coming';
import { between, COIN_PX, grabOf, isTap, overOf, parcelHit, SLOP, stale, TAP_PX, type Grab } from './gesture';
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
    overlay.say({ text, cls: 'warn', hold: 2.4, prio: 3 });
    view.warnFx();
    sfx.warn();
    navigator.vibrate?.([25, 60, 25]);
  };
  let paidT = 0;
  let critT = 0;
  /** 正往门口走的大老板；hush 是已经静下来了 */
  let boss: { g: Guest; hush: boolean } | null = null;
  let bossAt = -Infinity;
  /** 这一扫一共捡了多少，停手就清零 */
  let swept = 0;
  let sweptT = 0;
  /** 收钱的地方在屏幕哪儿，硬币往那儿飞 */
  let cash = { x: 200, y: 30 };
  /** 盯着大老板走路：快到门口先静下来，两脚迈进门、整个人都露出来了才放排场 */
  const watchBoss = (b: Battle) => {
    if (!boss) return;
    const { g } = boss;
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
      sfx.alarm(b.def.theme);
      view.bossFx(g);
      overlay.say({ text: `${BOSSES[b.def.theme].name}来了！`, cls: 'peak', hold: 2, prio: 3 });
      navigator.vibrate?.([30, 40, 60]);
    }
  };
  /** 老板使招：他举手一蹦冒徽章，旁边一句短话说清干了什么 */
  const onTrick = (t: Trick, loud: boolean) => {
    view.trickFx(t);
    if (!loud) return;
    sfx.trick(t.who);
    overlay.say({ text: `${BOSSES[t.who].name}${trickWord(t)}`, cls: 'trick', hold: 1.9, prio: 2 });
    navigator.vibrate?.([15, 30, 15]);
    if (t.coins) for (let i = 0; i < 6; i++) view.coinFrom(cash.x, cash.y, t, i * 0.06);
  };
  /**
   * 升了一级。自己合的比白送的响亮；慢动作和拉近只给头一件黄金、头一件璀璨。
   * 头一件璀璨是整架梯子的顶：别的大场面都给它让路，全店跟着荡一圈。
   */
  const merged = (bay: number, tier: Tier, jump: boolean, free: boolean, loud: boolean) => {
    const debut = !free && (tier === 5 ? first.five : tier === 4 && first.gold);
    const peak = debut && tier === 5;
    const grand = debut && loud && tempo.grab(peak ? 1.6 : 0.9, peak);
    view.mergeFx(bay, tier, free ? 'free' : grand ? 'grand' : 'plain');
    if (!loud) return;
    const b = useStore.getState().battle;
    const top = !!b && tier >= b.maxTier;
    const at = view.topOf(bay);
    if (free) {
      overlay.float(`升到${TIER_NAME[tier - 1]}`, view.faceOf(bay), 'gold', 1);
      sfx.lift(tier);
      return;
    }
    if (tier >= 4) first.gold = false;
    if (tier === 5) first.five = false;
    const name = TIER_NAME[tier - 1];
    if (grand) overlay.say({ text: `头一件${name}！`, sub: top ? '顶级，不能再高了' : undefined, cls: peak ? 'prism peak' : 'gold peak', hold: peak ? 2.4 : 1.8, prio: 3 });
    else overlay.float(jump ? `连跳！${name}` : name, view.faceOf(bay), `${tier === 5 ? 'prism' : tier === 4 ? 'gold' : ''} big`, 1.1);
    sfx.upgrade(tier);
    // “顶级”那块牌子盖下来的一声
    if (top) todo.push({ t: grand ? 0.75 : 0.42, run: () => sfx.top(peak) });
    navigator.vibrate?.(peak ? [30, 40, 30, 40, 80] : grand ? [20, 40, 40] : 18);
    // 越高级顿得越久
    if (tier >= 3) tempo.hit(0.04 + tier * 0.015);
    if (grand) {
      tempo.slow(peak ? 0.6 : 0.36, 0.28);
      focus(at.x, at.z, peak ? 1.4 : 1.35, peak ? 1.1 : 0.8);
      if (peak) view.peakFx(bay);
    }
  };
  /** 这一批里白送的升级；gifted 是厂家来那回点的；way 是快递的光还要飞几秒 */
  let frees = new Set<BattleEvent>();
  let gifted: BattleEvent | null = null;
  let way = 0;
  /** 规则那边新加的几种，单独接 */
  const onComing = (e: BattleEvent, loud: boolean): boolean => {
    if (e.kind === 'parcel') {
      const { x, y } = e;
      todo.push({ t: LAND, run: () => view.thudFx(x, y) });
      if (!loud) return true;
      sfx.parcel();
    } else if (e.kind === 'unpack') {
      const at = view.cellWorld(e.x, e.y, 0.6);
      way = view.unpackFx(e.x, e.y, e.bay ?? null);
      if (!loud) return true;
      sfx.unpack();
      navigator.vibrate?.([12, 40, 22]);
      const { coins, bay, tier } = e;
      // 快递升级不另发 merge：光飞到了再亮一下
      if (bay !== undefined && tier) todo.push({ t: way, run: () => merged(bay, tier, false, true, loud) });
      if (coins) todo.push({ t: 0.18, run: () => {
        overlay.float(`+${coins}`, at, 'gold big', 1.1);
        for (let i = 0; i < 6; i++) view.coinTo(at, cash.x, cash.y, i * 0.06);
        sfx.coin();
      } });
    } else return false;
    return true;
  };
  /** 一批事件一起看：先认出哪些升级是白送的，快递要先于它带来的升级 */
  const digest = (list: BattleEvent[], b: Battle, loud: boolean) => {
    frees = freeMerges(list);
    way = 0;
    for (const e of list) if (e.kind === 'unpack') onComing(e, loud);
    // 贴封条后面跟着一条“弄乱了”，同一件事不说两遍
    const taped = new Set(list.map((e) => (e.kind === 'trick' ? e.bay : undefined)));
    for (const e of list) {
      const t = e.kind === 'trick' ? e : null;
      if (t) onTrick(t, loud);
      else if (e.kind !== 'unpack' && !(e.kind === 'stun' && taped.has(e.bay)) && !onComing(e, loud)) onEvent(e, b, loud);
    }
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
    } else if (e.kind === 'stock') {
      view.stockFx(e.bay);
      if (loud) {
        overlay.float('补货！', view.topOf(e.bay), 'gold big', 1);
        sfx.place();
        sfx.lift(3);
        tempo.hit(0.05);
        navigator.vibrate?.(22);
        markSeen('stock');
      }
    } else if (e.kind === 'evolve') {
      view.evolveFx(e.bay, KINDS[e.shelf].color);
      if (!loud) return;
      // 一局里最大的一刻：别的大场面都给它让路
      tempo.grab(1.6, true);
      // 放的时候生意先停一下，玩家一位顾客都不亏
      tempo.wait(0.6);
      const at = view.topOf(e.bay);
      focus(at.x, at.z, 1.4, 0.85);
      overlay.say({ text: `${SIGS[e.shelf].name}！`, sub: SIGS[e.shelf].desc, cls: 'gold peak', hold: 2.6, prio: 3 });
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
      overlay.say({ text: '街坊来帮忙，大促攒满了！', hold: 2, prio: 2 });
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
      overlay.float(`买账 +${e.coins}`, view.cellWorld(e.x, e.y + 0.5, 0.1), 'gold big', 1.2);
      for (let i = 0; i < 4; i++) view.coinTo(at, cash.x, cash.y, i * 0.07);
      sfx.coin(true);
      tempo.hit(0.05);
      navigator.vibrate?.(20);
    } else if (e.kind === 'praise') {
      if (loud) overlay.float('老板夸它卖得好！', view.bayWorld(e.bay, 0.1), 'note', 2);
    } else if (e.kind === 'pop') view.popFx(e.x, e.y, e.r);
    else if (e.kind === 'zone') {
      const at = view.cellWorld(e.x, e.y);
      view.fx.burst(at.x, 0.3, at.z, 7, ['#ff4d3d', '#ffd23f'], 0.8);
    } else if (e.kind === 'freeze') {
      view.freezeFx(e.bay, e.range);
      if (loud) sfx.freeze();
    } else if (e.kind === 'risk' && loud) {
      overlay.say({ text: `${RISKS[e.risk].name}！`, hold: 1.6, prio: 2 });
      sfx.risk();
      view.bump(0.4);
    } else if (e.kind === 'stun' && loud) {
      overlay.float('被弄乱了', view.faceOf(e.bay), 'bad', 1);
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
      overlay.say({ text: `这一波招呼完了 +${e.coins}`, cls: 'gold quiet', hold: 1.4 });
      sfx.star(1);
      if (b.rushNext) {
        // 挑完本事、面板收起来了再喊，不然全让面板挡住
        const say = () => {
          if (b.halted) todo.push({ t: 0.4, run: say });
          else if (!b.over && b.rushNext) warn('下一波是大考，先备货！');
        };
        todo.push({ t: 1.5, run: say });
      }
    } else if (e.kind === 'shout') {
      view.shoutAt(e.bay, Math.min(3, b.bays[e.bay]?.hot || 2.7), loud);
      if (loud) {
        overlay.float(e.loud ? '都来看！' : '走过路过！', view.faceOf(e.bay), 'hot big', 0.9);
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
        if ((e.n ?? 0) >= 3) overlay.say({ text: e.boss ? '开抢！老板也抢了一轮' : `开抢！${e.n} 位一起抢`, hold: 1.6, prio: 2 });
      }
    } else if (e.kind === 'charged' && loud) sfx.bell();
    else if (e.kind === 'tip' && loud) overlay.float(`+${e.coins}`, view.topOf(e.bay), 'tip', 0.8);
    else if (e.kind === 'won' && loud) {
      view.goldFx();
    } else if (e.kind === 'lost' && loud) sfx.over();
  };

  /** 老板脚边一直挂着的小字 */
  let noted = new Set<number>();
  const notes = (b: Battle, on: boolean) => {
    const now = new Set<number>();
    if (on && !b.over) for (const g of b.guests) {
      const text = g.kind === 'boss' && g.dist > 1.2 ? bossNote(g) : null;
      if (!text) continue;
      now.add(g.id);
      overlay.tag(`boss${g.id}`, text, view.cellWorld(g.x, g.y + 0.5, 0), 'boss');
    }
    for (const id of noted) if (!now.has(id)) overlay.tag(`boss${id}`, null);
    noted = now;
  };

  // ---------- 主循环 ----------
  let shown = false;
  let insetT = 0;
  let panelTop = Infinity;
  let phase: Phase = 'ready';
  let rest = false;
  let giftT = 0;
  const tagIds: { rent: string; ripe: string; stock: string }[] = [];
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
      if (rest && !hoarse && b.phase === 'wave' && b.guests.length > 2) {
        sfx.ready();
        view.hail();
      }
      rest = hoarse;
    }
    view.setHard(!!b && (s.hard && s.mode === 'level'));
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
      if (b.phase === 'gift') b.gift(b.bays.findIndex((x) => x && x.tier < b!.maxTier));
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
      const box = b.parcel;
      if (box) {
        const at = view.cellWorld(box.x, box.y);
        view.parcel.show(at.x, at.z, box.t);
      } else if (view.parcel.at) view.parcel.take();
      const left = view.parcel.left;
      const carried = drag?.grab === 'parcel' && drag.live;
      // 拎在手里的时候到点了、被收走了：放手
      if (carried && !box) drop();
      overlay.timer(box && left !== null && !carried ? view.cellWorld(box.x, box.y, 0.32) : null, left ?? 0);
      // 能变身的只给最好的那件挂整块牌子，别的亮颗星
      const ready = playing && !b.halted && !b.over && !carried ? b.bays.flatMap((x, i) => (x && drag?.from !== i && b.ripe(i) ? [{ i, v: x.tier * 1e6 + b.dps(i) }] : [])) : [];
      const best = ready.reduce((a, x) => (x.v > a.v ? x : a), { i: -1, v: -1 }).i;
      notes(b, playing);
      b.def.map.bays.forEach((bay, i) => {
        const { rent, ripe, stock } = tagIds[i] ?? (tagIds[i] = { rent: `rent${i}`, ripe: `ripe${i}`, stock: `stock${i}` });
        if (playing && !b.rented[i]) overlay.tag(rent, `<i>旺铺 ${primeText()}</i><b>租 ¥${bay.rent}</b>`, view.bayWorld(i, 0.1), b.coins >= bay.rent ? 'rent can' : 'rent');
        else overlay.tag(rent, null);
        if (i === best) overlay.tag(ripe, '<b>点我变身</b>', view.faceOf(i), 'ripe');
        else if (ready.some((x) => x.i === i)) overlay.tag(ripe, '<b>★</b>', view.faceOf(i), 'ripe-star');
        else overlay.tag(ripe, null);
        const left = b.bays[i]?.stock ?? 0;
        overlay.tag(stock, playing && left > 0 ? `<b>猛卖 ${Math.ceil(left)}</b>` : null, view.faceOf(i), 'stock');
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

  // ---------- 手势：点货架吆喝或变身，点快递箱就拆，拎着快递箱放到哪件货架上就升哪件，拖货架合成，从卡片往上拖就是自己挑位置，在地上划就是扫小费 ----------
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
    /** 拎着的快递箱放下去会给哪件 */
    over: number | null;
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
    view.gift = null;
    view.parcel.carry(null);
    overlay.tag('lift', null);
    useStore.getState().setHolding(null);
  }
  const usable = () => {
    const s = useStore.getState();
    return s.screen === 'battle' && s.battle && !s.paused && !s.battle.over && s.battle.phase !== 'perk' && s.battle.phase !== 'down' ? s.battle : null;
  };
  const grabbed = (e: { pointerId: number; clientX: number; clientY: number }, b: Battle, d: Pick<Drag, 'grab' | 'from' | 'card' | 'rect'>) => {
    rig.still = true;
    drag = { ...d, id: e.pointerId, sx: e.clientX, sy: e.clientY, at: performance.now(), phase: b.phase, far: 0, live: false, hold: null, over: null, sell: false, finger: null };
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
  /** 拎着快递箱走：能收的货架都亮着，手底下那件写明会升到几级 */
  const carryTo = (b: Battle, d: Drag, p: { x: number; y: number }) => {
    if (!d.live) {
      if (d.far < SLOP || !b.parcel) return;
      d.live = true;
      sfx.tap();
    }
    const at = view.floorAt(p.x, p.y - LIFT);
    const near = overOf(d.far, null, p.y > panelTop ? null : view.nearBay(at));
    const s = near === null ? null : b.bays[near];
    const over = near !== null && b.canUnpack(near) ? near : null;
    if (over !== null && over !== d.over) navigator.vibrate?.(8);
    d.from = near ?? -1;
    d.over = over;
    view.gift = { over };
    view.parcel.carry(at);
    if (over !== null) overlay.tag('lift', `升到${TIER_NAME[Math.min(4, s!.tier)]}`, view.faceOf(over), 'lift');
    else overlay.tag('lift', s ? '这件升不了' : null, near === null ? undefined : view.faceOf(near), 'lift no');
  };
  const move = (e: PointerEvent) => {
    const b = usable();
    const d = drag;
    if (!d || e.pointerId !== d.id) return;
    if (!b) return drop();
    d.far = Math.max(d.far, Math.hypot(e.clientX - d.sx, e.clientY - d.sy));
    const p = local(e);
    // 从没租的货位上划出去，也是在扫地
    if (d.grab === 'pad' && d.far > COIN_PX) d.grab = 'sweep';
    if (d.grab === 'sweep') return sweepTo(b, d, p);
    if (d.grab === 'pad') return;
    if (d.grab === 'parcel') return carryTo(b, d, p);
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
      // 明明放到了亮着的货架上，动作再快也听他的
      if (!d.live || d.far <= TAP_PX || (tap && d.over === null)) {
        if (!b.unpack()) sfx.no();
      } else if (d.over !== null) {
        if (!b.unpack(d.over)) sfx.no();
      } else if (d.from >= 0 && b.bays[d.from]) {
        sfx.no();
        showToast(b.bays.some((_, i) => b.canUnpack(i)) ? '放到亮着的货架上' : '没有能升的了，点一下箱子换钱');
      }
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
    const card = b.offers[i]?.kind;
    const r = b.buy(i, bay);
    if (r === 'ok') return;
    sfx.no();
    useStore.getState().showToast(r === 'poor' ? '钱不够，先招呼几位顾客' : r === 'full' ? (b.guests.length && b.offers.some((o) => b.stockSpot(o.kind) >= 0) ? '货位满了，换张写着“补货”的' : b.bays.every((s, i) => !b.rented[i] || (s && s.tier >= b.maxTier)) ? b.guests.length ? '都在猛卖，等几秒再补' : '都是顶级了，等有客人再补货' : '货位满了，合成或拆掉一件') : bay !== undefined && !b.guests.length && b.bays[bay]?.kind === card && b.bays[bay]!.tier >= b.maxTier ? '等有客人再补货' : '这里放不下');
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
