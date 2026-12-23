import { DIR_DX, DIR_DY, LEVEL_STOCK } from './catalog';
import type { GameState } from './engine';
import { eventOf, GOODS_NAME, goodsOf, type Goods } from './events';
import { doorCells, idx, inBounds, sideCells, worldFaces } from './grid';
import { createRng, type Rng } from './rng';
import type { Dir, FixtureTypeId, Level } from './types';

/**
 * 营业时段：顾客真的会把货买空，玩家要亲手补货。
 * 纯逻辑，不碰画面；同样的布局 + 同样的点击时刻，结果一定相同。
 */

type Cell = { x: number; y: number };

export const RUSH = {
  /** 开门接客多久（秒） */
  open: 40,
  /** 下班高峰的起止时刻 */
  peakFrom: 18,
  peakTo: 30,
  boxMax: 5,
  /** 多久补回一箱货 */
  boxEvery: 1.7,
  /** 顾客在空货架前愿意等多久 */
  patience: 2.4,
  comboStep: 0.04,
  comboMax: 10,
  /** 黄金货架卖出多少件后可以放一次大促 */
  goldCharge: 10,
  /** 每放一次，下一次要多攒这么多 */
  goldChargeStep: 6,
  goldTime: 6,
  goldRate: 2,
  vipRate: 3,
  walk: 2.9,
  /** 一天最多来几位；货架超过 bigShop 件后逐件放宽 */
  crowd: 34,
  crowdMax: 44,
  bigShop: 14,
  /** 顾客正等着的时候补上货，这一单多赚多少 */
  saveTip: 0.6,
  /** 每连补这么多次，白送一箱货 */
  streakEvery: 5,
  /** 理货员跑得多快（只影响画面） */
  clerk: 8,
  /** 第几天起有推车大客户 */
  cartFrom: 3,
  /** 大客户每样要几件 */
  cartEach: 2,
  /** 大客户的货配齐了，整单再加多少 */
  cartBonus: 0.8,
} as const;

export interface ShelfStock {
  id: string;
  typeId: FixtureTypeId;
  level: Level;
  goods: Goods;
  cap: number;
  stock: number;
  /** 每卖一件进账多少（已含布局加成） */
  value: number;
  /** 金光攒满时亮起、可以点的那一件 */
  charged: boolean;
  sold: number;
}

interface Stop {
  shelf: number;
  cell: Cell;
  dir: Dir;
}

export interface Shopper {
  id: number;
  x: number;
  y: number;
  /** 面朝方向（弧度，0 = 朝南） */
  face: number;
  moving: boolean;
  look: { skin: number; shirt: number; pants: number; hair: number; style: number };
  vip: boolean;
  /** 在队伍里横向错开一点，避免重叠 */
  off: Cell;
  mood: 'none' | 'want' | 'wait' | 'happy' | 'sad' | 'pay';
  /** 正盯着哪件货架 */
  target: number;
  basket: number;
  items: number;
  state: 'shop' | 'pay' | 'leave' | 'done';
  path: Cell[];
  stops: Stop[];
  at: Stop | null;
  timer: number;
  waited: number;
  /** 推车大客户的购物单；普通顾客没有 */
  cart: Order | null;
}

export interface OrderLine {
  shelf: number;
  goods: Goods;
  need: number;
  got: number;
  miss: number;
}

export interface Order {
  lines: OrderLine[];
  /** 结完账才有：配齐了没有、多赚多少 */
  result: { ok: boolean; bonus: number; at: number } | null;
}

export type RushEvent =
  | { kind: 'sale'; shelf: string; x: number; y: number }
  | { kind: 'pay'; amount: number; x: number; y: number; vip: boolean }
  | { kind: 'lost'; shelf: string; x: number; y: number }
  | { kind: 'restock'; shelf: string; combo: number }
  /** 顾客等着的时候补上了，救回来几位 */
  | { kind: 'save'; shelf: string; count: number }
  | { kind: 'streak'; shelf: string; combo: number }
  | { kind: 'charged'; shelf: string }
  | { kind: 'gold'; shelf: string }
  /** 推车大客户进门、配齐一样、结账 */
  | { kind: 'cart'; x: number; y: number }
  | { kind: 'cartline'; shelf: string; x: number; y: number }
  | { kind: 'cartpay'; ok: boolean; bonus: number; x: number; y: number }
  | { kind: 'peak' }
  | { kind: 'closing' }
  | { kind: 'goal'; index: number };

export interface DayGoal {
  kind: 'sell' | 'restock' | 'combo' | 'serve' | 'nolost';
  /** 卖哪一类货的订单 */
  goods?: Goods;
  target: number;
  label: string;
  reward: number;
  progress: number;
  done: boolean;
}

/** 今天会来多少人 */
function crowdOf(customers: number, shelves: number) {
  // 店越大，同时来的人越多；上限跟着货架数走，手机上人再多就看不清了
  const most = Math.min(RUSH.crowdMax, RUSH.crowd + Math.max(0, shelves - RUSH.bigShop));
  return shelves === 0 ? 5 : Math.max(8, Math.min(most, Math.round(customers * 0.62)));
}

/** 所有顾客加起来要拿几次货。货架多的大店每人多逛几处，不然大店反而比小店清闲 */
function visitsOf(crowd: number, shelves: number) {
  return Math.round(crowd * (3 + Math.min(1.2, Math.max(0, shelves - RUSH.bigShop) * 0.09)));
}

/** 今天这一类货大约会被拿几次 */
function plannedSales(g: Pick<GameState, 'preview' | 'placements'>, goods: Goods) {
  const list = g.preview.fixtures.filter((f) => f.total > 0);
  const visits = visitsOf(crowdOf(g.preview.customers, list.length), list.length);
  let all = 0;
  let mine = 0;
  for (const f of list) {
    const p = g.placements.find((q) => q.id === f.id);
    if (!p) continue;
    const w = Math.sqrt(f.total);
    all += w;
    if (goodsOf(p.typeId, p.variant) === goods) mine += w;
  }
  return all > 0 ? (visits * mine) / all : 0;
}

/** 当天的两个小目标，开门前就能看到 */
export function goalsFor(g: Pick<GameState, 'seed' | 'day' | 'preview' | 'placements'>): DayGoal[] {
  const rng = createRng((g.seed ^ Math.imul(g.day, 0x9e3779b1) ^ 0x77) >>> 0);
  const reward = Math.max(20, Math.round((g.preview.total * 0.08) / 10) * 10);
  // 自由经营没有尽头，目标涨到第 8 天为止
  const day = Math.min(g.day, 8);
  const pool: Omit<DayGoal, 'reward' | 'progress' | 'done'>[] = [
    { kind: 'restock', target: 5 + day, label: `补货 ${5 + day} 次` },
    { kind: 'combo', target: 4 + Math.floor(day / 2), label: `连续补货 ×${4 + Math.floor(day / 2)}` },
    { kind: 'serve', target: 8 + day * 2, label: `接待 ${8 + day * 2} 位` },
    { kind: 'nolost', target: 2, label: '最多 2 次断货' },
  ];
  const list = rng.shuffle(pool).slice(0, 2);
  // 第二天起，第一个目标换成订单：从最早摆下的几类货里挑一类，当天再摆新货架也不会变来变去
  const kinds = [...new Set(g.placements.filter((p) => p.typeId !== 'checkout').map((p) => goodsOf(p.typeId, p.variant)))].slice(0, 3);
  const goods = kinds[rng.int(Math.max(1, kinds.length))];
  if (g.day >= 2 && goods) {
    const target = Math.max(3, Math.min(5 + day * 2, Math.floor(plannedSales(g, goods) * 0.7)));
    list[0] = { kind: 'sell', goods, target, label: `卖出 ${target} 件${GOODS_NAME[goods]}` };
  }
  return list.map((p) => ({ ...p, reward, progress: 0, done: false }));
}

export class Rush {
  t = 0;
  phase: 'open' | 'closing' | 'done' = 'open';
  shelves: ShelfStock[] = [];
  people: Shopper[] = [];
  goals: DayGoal[];
  boxes: number;
  readonly boxMax: number;
  boxT = 0;
  combo = 0;
  bestCombo = 0;
  restocks = 0;
  lost = 0;
  lostValue = 0;
  served = 0;
  earned = 0;
  goldLeft = 0;
  /** 全店共用的金光进度：黄金货架每卖一件 +1 */
  goldCharge = 0;
  goldNeed: number = RUSH.goldCharge;
  /** 救场次数：顾客正等着时补上货 */
  saves = 0;
  /** 理货员：跟着补货跑，给画面用 */
  clerk = { x: 0, y: 0, face: Math.PI, path: [] as Cell[], carry: 0 };
  events: RushEvent[] = [];
  /** 店里那位大客户的购物单，结完账留几秒给玩家看结果 */
  order: Order | null = null;
  /** 今天来过的所有大客户 */
  orders: Order[] = [];
  /** 每一类货卖了几件 */
  soldBy: Record<Goods, number> = { snack: 0, drink: 0, daily: 0, cold: 0, fresh: 0 };
  /** 当天总共会来多少人 */
  readonly total: number;

  private rng: Rng;
  private spots: Cell[] = [];
  private queue: { at: number; stops: Stop[]; vip: boolean; cart: Order | null }[] = [];
  private byId = new Map<string, number>();
  private pay: Cell[] = [];
  private payBusy: number[] = [];
  private readonly doors: Cell[];
  private readonly boxEvery: number;
  private readonly comboStep: number;
  private nextId = 1;
  private peaked = false;

  constructor(private g: GameState) {
    this.rng = createRng((g.seed ^ Math.imul(g.day, 0x9e3779b1) ^ 0x51ed270b) >>> 0);
    this.doors = doorCells(g.board);
    const extra = g.promos.includes('extra-boxes');
    this.boxMax = RUSH.boxMax + (extra ? 3 : 0);
    this.boxes = this.boxMax;
    this.boxEvery = RUSH.boxEvery * (extra ? 0.75 : 1);
    this.comboStep = RUSH.comboStep * (g.promos.includes('combo-master') ? 2 : 1);
    this.goals = goalsFor(g);

    const faces: Stop[][] = [];
    const totals: number[] = [];
    for (const f of g.preview.fixtures) {
      const p = g.placements.find((q) => q.id === f.id);
      if (!p || f.total <= 0) continue;
      const stops: Stop[] = [];
      for (const face of f.faces) {
        if (!face.alive) continue;
        for (const c of sideCells(p, face.dir)) {
          if (this.reachable(c.ox, c.oy)) stops.push({ shelf: this.shelves.length, cell: { x: c.ox, y: c.oy }, dir: ((face.dir + 2) % 4) as Dir });
        }
      }
      if (stops.length === 0) continue;
      const cap = LEVEL_STOCK[p.level - 1];
      this.byId.set(p.id, this.shelves.length);
      this.shelves.push({ id: p.id, typeId: p.typeId, level: p.level, goods: goodsOf(p.typeId, p.variant), cap, stock: cap, value: 0, charged: false, sold: 0 });
      faces.push(stops);
      this.spots.push(stops[0].cell);
      totals.push(f.total);
    }
    for (const p of g.placements) {
      if (p.typeId !== 'checkout') continue;
      for (const dir of worldFaces(p)) {
        const spots = sideCells(p, dir).filter((s) => this.reachable(s.ox, s.oy));
        if (spots[0]) this.pay.push({ x: spots[0].ox, y: spots[0].oy });
      }
    }
    this.payBusy = this.pay.map(() => 0);
    const start = this.pay[0] ?? this.doors[0];
    this.clerk.x = start.x;
    this.clerk.y = start.y;

    const n = this.shelves.length;
    this.total = crowdOf(g.preview.customers, n);
    if (n > 0) this.plan(faces, totals);
    else for (let i = 0; i < this.total; i++) this.queue.push({ at: 1 + i * 2, stops: [], vip: false, cart: null });
  }

  /** 把“今天每件货架要卖几次”先排好，再分给每位顾客，保证全接住 = 预估营业额 */
  private plan(faces: Stop[][], totals: number[]) {
    const { rng } = this;
    const visits = visitsOf(this.total, this.shelves.length);
    const w = totals.map((t) => Math.sqrt(t));
    const sum = w.reduce((a, b) => a + b, 0);
    const gross = totals.reduce((a, b) => a + b, 0);
    const scale = gross > 0 ? this.g.preview.total / gross : 0;
    const bag: Stop[] = [];
    this.shelves.forEach((s, i) => {
      const count = Math.max(2, Math.round((visits * w[i]) / sum));
      s.value = (totals[i] * scale) / count;
      for (let k = 0; k < count; k++) bag.push(rng.pick(faces[i]));
    });
    rng.shuffle(bag);
    const people: Stop[][] = Array.from({ length: this.total }, () => []);
    bag.forEach((stop, i) => people[i % this.total].push(stop));
    // 头几位只逛一两件就去结账，开门几秒就能听到收钱声
    for (let i = 0; i < 2 && this.total > 6; i++) while (people[i].length > 1 + i) people[this.total - 1 - i].push(people[i].pop()!);

    const vips = (this.g.day >= 5 ? 2 : this.g.day >= 2 ? 1 : 0) + (eventOf(this.g.seed, this.g.day)?.vips ?? 0);
    const peak = Math.round(this.total * 0.45);
    const calm = this.total - peak;
    const times: number[] = [];
    for (let i = 0; i < peak; i++) times.push(RUSH.peakFrom + ((RUSH.peakTo - RUSH.peakFrom - 2) * (i + rng.next() * 0.7)) / peak);
    for (let i = 0; i < calm; i++) {
      const u = (i + 0.2 + rng.next() * 0.6) / calm;
      const span = RUSH.peakFrom - 0.6 + (RUSH.open - RUSH.peakTo - 3);
      const at = 0.6 + u * span;
      times.push(at < RUSH.peakFrom ? at : at - RUSH.peakFrom + RUSH.peakTo);
    }
    times.sort((a, b) => a - b);
    times.forEach((at, i) => this.queue.push({ at, stops: people[i], vip: false, cart: null }));

    // 贵客只认最高级的货架
    const best = this.shelves.map((_, i) => i).sort((a, b) => this.shelves[b].level - this.shelves[a].level || this.shelves[b].value - this.shelves[a].value);
    for (let i = 0; i < vips; i++) {
      const stops = best.slice(0, 2).map((s) => rng.pick(faces[s]));
      this.queue.push({ at: RUSH.peakFrom + 1 + i * Math.min(6, 12 / vips), stops, vip: true, cart: null });
    }
    // 推车大客户：错开高峰来，照着单子拿三样
    const carts = this.g.day < RUSH.cartFrom || this.shelves.length < 3 ? 0 : this.g.day >= 6 ? 2 : 1;
    for (let i = 0; i < carts; i++) {
      const picks: number[] = [];
      const pool = rng.shuffle(this.shelves.map((_, k) => k));
      for (const k of pool) if (picks.length < 3 && !picks.some((p) => this.shelves[p].goods === this.shelves[k].goods)) picks.push(k);
      for (const k of pool) if (picks.length < 3 && !picks.includes(k)) picks.push(k);
      const lines = picks.map((shelf) => ({ shelf, goods: this.shelves[shelf].goods, need: RUSH.cartEach, got: 0, miss: 0 }));
      const stops = picks.flatMap((s) => {
        const stop = rng.pick(faces[s]);
        return Array.from({ length: RUSH.cartEach }, () => stop);
      });
      this.queue.push({ at: i === 0 ? 6.5 : 27, stops, vip: false, cart: { lines, result: null } });
    }
    this.queue.sort((a, b) => a.at - b.at);
  }

  private reachable(x: number, y: number) {
    return inBounds(this.g.board, x, y) && this.g.flow.dist[idx(this.g.board, x, y)] >= 0;
  }

  get rate() {
    return (1 + this.comboStep * Math.min(this.combo, RUSH.comboMax)) * (this.goldLeft > 0 ? RUSH.goldRate : 1);
  }

  get inPeak() {
    return this.t >= RUSH.peakFrom && this.t < RUSH.peakTo;
  }

  /** 剩余要接待的人（含还没进门的） */
  get waitingOutside() {
    return this.queue.length;
  }

  shelf(id: string): ShelfStock | undefined {
    const i = this.byId.get(id);
    return i === undefined ? undefined : this.shelves[i];
  }

  needs(s: ShelfStock): 'ok' | 'low' | 'empty' {
    return s.stock === 0 ? 'empty' : s.stock <= Math.max(1, Math.floor(s.cap / 3)) ? 'low' : 'ok';
  }

  /** 点一下货架补满。货还多的时候补，不算连击 */
  restock(id: string): 'ok' | 'full' | 'nobox' {
    const s = this.shelf(id);
    if (!s || this.phase === 'done' || s.stock >= s.cap) return 'full';
    if (this.boxes <= 0) return 'nobox';
    const timely = this.needs(s) !== 'ok';
    this.boxes--;
    s.stock = s.cap;
    this.restocks++;
    if (timely) {
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
    }
    this.events.push({ kind: 'restock', shelf: id, combo: timely ? this.combo : 0 });
    const i = this.byId.get(id)!;
    this.clerk.path = this.route({ x: Math.round(this.clerk.x), y: Math.round(this.clerk.y) }, this.spots[i]);
    this.clerk.carry = 0.8;
    // 有人正等着这件货：算救场，这一单多给点
    let saved = 0;
    for (const p of this.people) if (p.at?.shelf === i && p.mood === 'wait') {
      saved++;
      p.basket += s.value * RUSH.saveTip * this.rate * (p.vip ? RUSH.vipRate : 1);
    }
    if (saved > 0) {
      this.saves += saved;
      this.events.push({ kind: 'save', shelf: id, count: saved });
    }
    if (timely && this.combo % RUSH.streakEvery === 0) {
      this.boxes = Math.min(this.boxMax, this.boxes + 1);
      this.events.push({ kind: 'streak', shelf: id, combo: this.combo });
    }
    this.checkGoals();
    return 'ok';
  }

  /** 黄金货架攒满后放「金光大促」：全店收入翻倍一会儿，顺便补满自己 */
  goldRush(id: string): boolean {
    const s = this.shelf(id);
    if (!s || !s.charged || this.phase === 'done') return false;
    s.charged = false;
    this.goldCharge = 0;
    this.goldNeed += RUSH.goldChargeStep;
    s.stock = s.cap;
    this.goldLeft = RUSH.goldTime;
    this.events.push({ kind: 'gold', shelf: id });
    return true;
  }

  drain(): RushEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  /** 收工时的总进账，含完成的小目标奖金 */
  get result() {
    return Math.round(this.earned + this.goals.reduce((s, g) => s + (g.done ? g.reward : 0), 0));
  }

  update(dt: number) {
    if (this.phase === 'done') return;
    this.t += dt;
    this.goldLeft = Math.max(0, this.goldLeft - dt);
    if (this.boxes < this.boxMax) {
      this.boxT += dt;
      if (this.boxT >= this.boxEvery) {
        this.boxT -= this.boxEvery;
        this.boxes++;
      }
    } else this.boxT = 0;
    for (let i = 0; i < this.payBusy.length; i++) this.payBusy[i] = Math.max(0, this.payBusy[i] - dt);
    if (!this.peaked && this.t >= RUSH.peakFrom) {
      this.peaked = true;
      this.events.push({ kind: 'peak' });
    }
    if (this.phase === 'open' && this.t >= RUSH.open) {
      this.phase = 'closing';
      this.queue = [];
      this.events.push({ kind: 'closing' });
    }
    while (this.queue.length > 0 && this.queue[0].at <= this.t) this.spawn(this.queue.shift()!);
    this.runClerk(dt);
    for (const p of this.people) this.step(p, dt);
    this.people = this.people.filter((p) => p.state !== 'done');
    // 打烊后留 14 秒让店里的人结账，超时直接收工，绝不卡住
    if (this.phase === 'closing' && (this.people.length === 0 || this.t > RUSH.open + 14)) {
      for (const p of this.people) this.collect(p, true);
      this.phase = 'done';
      for (const g of this.goals) if (g.kind === 'nolost') g.done = this.lost <= g.target && this.served > 0;
    }
  }

  private spawn(q: { stops: Stop[]; vip: boolean; cart: Order | null }) {
    const { rng } = this;
    const door = rng.pick(this.doors);
    this.people.push({
      id: this.nextId++,
      x: door.x,
      y: door.y + 2.2,
      face: Math.PI,
      moving: true,
      look: { skin: rng.int(4), shirt: rng.int(8), pants: rng.int(4), hair: rng.int(5), style: rng.int(3) },
      vip: q.vip,
      off: { x: (rng.next() - 0.5) * 0.36, y: (rng.next() - 0.5) * 0.3 },
      mood: 'none',
      target: -1,
      basket: 0,
      items: 0,
      state: 'shop',
      path: [door],
      stops: q.stops,
      at: null,
      timer: 0,
      waited: 0,
      cart: q.cart,
    });
    if (q.cart) {
      this.order = q.cart;
      this.orders.push(q.cart);
      this.events.push({ kind: 'cart', x: door.x, y: door.y });
    }
  }

  private runClerk(dt: number) {
    const c = this.clerk;
    c.carry = c.path.length > 0 ? 0.8 : Math.max(0, c.carry - dt);
    this.follow(c, RUSH.clerk * dt);
  }

  private walk(p: Shopper, dt: number) {
    this.follow(p, RUSH.walk * (p.vip ? 0.85 : 1) * (this.phase === 'closing' ? 1.35 : 1) * dt);
  }

  private follow(p: { x: number; y: number; face: number; path: Cell[] }, left: number) {
    while (left > 0 && p.path.length > 0) {
      const t = p.path[0];
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > 1e-4) p.face = Math.atan2(dx, dy);
      if (d <= left) {
        p.x = t.x;
        p.y = t.y;
        p.path.shift();
        left -= d;
      } else {
        p.x += (dx / d) * left;
        p.y += (dy / d) * left;
        left = 0;
      }
    }
  }

  private step(p: Shopper, dt: number) {
    if (p.path.length > 0) {
      p.moving = true;
      this.walk(p, dt);
      if (p.path.length > 0) return;
    }
    p.moving = false;
    if (p.timer > 0) {
      p.timer -= dt;
      if (p.timer > 0) return;
      p.mood = 'none';
    }
    if (p.state === 'shop') {
      if (p.at) this.shopAt(p, dt);
      else this.nextStop(p);
    } else if (p.state === 'pay') this.payAt(p);
    else if (p.y > this.g.board.rows + 1) p.state = 'done';
    else this.goOut(p);
  }

  private shopAt(p: Shopper, dt: number) {
    const stop = p.at!;
    const s = this.shelves[stop.shelf];
    p.face = Math.atan2(DIR_DX[stop.dir], DIR_DY[stop.dir]);
    if (s.stock > 0) {
      s.stock--;
      s.sold++;
      this.soldBy[s.goods]++;
      p.items++;
      p.basket += s.value * this.rate * (p.vip ? RUSH.vipRate : 1);
      p.mood = 'happy';
      p.timer = 0.6;
      p.at = null;
      p.waited = 0;
      this.events.push({ kind: 'sale', shelf: s.id, x: p.x, y: p.y });
      const line = p.cart?.lines.find((l) => l.shelf === stop.shelf);
      if (line && ++line.got === line.need) this.events.push({ kind: 'cartline', shelf: s.id, x: p.x, y: p.y });
      this.checkGoals();
      if (s.level >= 4 && this.goldCharge < this.goldNeed && this.goldLeft <= 0) {
        this.goldCharge++;
        if (this.goldCharge >= this.goldNeed) {
          s.charged = true;
          this.events.push({ kind: 'charged', shelf: s.id });
        }
      }
      return;
    }
    p.mood = 'wait';
    p.waited += dt;
    if (p.waited < RUSH.patience * (p.vip || p.cart ? 1.6 : 1)) return;
    p.mood = 'sad';
    p.timer = 0.8;
    p.at = null;
    p.waited = 0;
    const line = p.cart?.lines.find((l) => l.shelf === stop.shelf);
    if (line) line.miss++;
    this.lost++;
    this.lostValue += s.value;
    this.combo = 0;
    this.events.push({ kind: 'lost', shelf: s.id, x: p.x, y: p.y });
  }

  private nextStop(p: Shopper) {
    // 大客户打烊了也让他拿完，单子不算白接
    const stop = this.phase === 'closing' && !p.cart ? undefined : p.stops.shift();
    if (stop) {
      const path = this.route({ x: Math.round(p.x), y: Math.round(p.y) }, stop.cell);
      p.path = path;
      p.at = stop;
      p.target = stop.shelf;
      p.mood = 'want';
      return;
    }
    p.target = -1;
    if (p.items === 0 || this.pay.length === 0) {
      if (p.cart) p.cart.result = { ok: false, bonus: 0, at: this.t };
      p.state = 'leave';
      this.goOut(p);
      return;
    }
    p.state = 'pay';
    p.path = this.route({ x: Math.round(p.x), y: Math.round(p.y) }, this.pay[p.id % this.pay.length]);
  }

  private payAt(p: Shopper) {
    const c = p.id % this.pay.length;
    p.face = 0;
    if (this.payBusy[c] > 0) return;
    this.payBusy[c] = 0.45;
    this.collect(p, false);
    p.mood = 'pay';
    p.timer = 0.4;
    p.state = 'leave';
  }

  private collect(p: Shopper, silent: boolean) {
    if (p.cart && !p.cart.result) {
      const ok = p.cart.lines.every((l) => l.got >= l.need);
      const bonus = ok ? Math.round(p.basket * RUSH.cartBonus) : 0;
      p.basket += bonus;
      p.cart.result = { ok, bonus, at: this.t };
      if (!silent) this.events.push({ kind: 'cartpay', ok, bonus, x: p.x, y: p.y });
    }
    if (p.basket <= 0) return;
    const amount = Math.max(1, Math.round(p.basket));
    this.earned += amount;
    this.served++;
    p.basket = 0;
    if (!silent) this.events.push({ kind: 'pay', amount, x: p.x, y: p.y, vip: p.vip });
    this.checkGoals();
  }

  private checkGoals() {
    this.goals.forEach((g, i) => {
      if (g.kind === 'sell') g.progress = Math.min(g.target, this.soldBy[g.goods!]);
      else if (g.kind === 'restock') g.progress = Math.min(g.target, this.restocks);
      else if (g.kind === 'combo') g.progress = Math.min(g.target, this.bestCombo);
      else if (g.kind === 'serve') g.progress = Math.min(g.target, this.served);
      else return;
      if (!g.done && g.progress >= g.target) {
        g.done = true;
        this.events.push({ kind: 'goal', index: i });
      }
    });
  }

  private goOut(p: Shopper) {
    const door = this.rng.pick(this.doors);
    p.path = [...this.route({ x: Math.round(p.x), y: Math.round(p.y) }, door), { x: door.x, y: door.y + 2.4 }];
  }

  private route(from: Cell, to: Cell): Cell[] {
    const b = this.g.board;
    if (!inBounds(b, from.x, from.y) || !inBounds(b, to.x, to.y)) return [];
    const parent = new Int32Array(b.cols * b.rows).fill(-2);
    const start = idx(b, from.x, from.y);
    const goal = idx(b, to.x, to.y);
    parent[start] = -1;
    const q = [start];
    for (let head = 0; head < q.length && parent[goal] === -2; head++) {
      const cur = q[head];
      const cx = cur % b.cols;
      const cy = Math.floor(cur / b.cols);
      for (let d = 0; d < 4; d++) {
        const nx = cx + DIR_DX[d];
        const ny = cy + DIR_DY[d];
        if (!inBounds(b, nx, ny)) continue;
        const ni = idx(b, nx, ny);
        if (!this.g.flow.empty[ni] || parent[ni] !== -2) continue;
        parent[ni] = cur;
        q.push(ni);
      }
    }
    if (parent[goal] === -2) return [];
    const path: Cell[] = [];
    for (let cur = goal; cur !== start; cur = parent[cur]) path.push({ x: cur % b.cols, y: Math.floor(cur / b.cols) });
    return path.reverse();
  }
}
