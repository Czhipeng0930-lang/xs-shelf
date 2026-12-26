import { GUESTS, KINDS, MAX_TIER, SIG_TIER, SIGS, TIER_POWER, type GuestKind, type KindId, type Tier } from './kinds';
import { demandOf, evenOf, giftWave, isTest, shareOf, TWISTS, waveOf, type LevelDef, type Twist, type Wave } from './levels';
import { along, bayCenter, coverage, nooks, pathLength, type Pt } from './maps';
import { drawOrder, type Order, type OrderKind } from './orders';
import { BOON_IDS, PERK_IDS, PERKS, RISK_IDS, RISKS, type BoonId, type PerkId, type RiskId } from './perks';
import { createRng, type Rng } from './rng';
import type { Theme } from './types';

/**
 * 一局营业：顾客一波波从后墙进来，沿通道往正门走。
 * 货架把货递到顾客手上，要的东西买够了就高高兴兴付钱；没买够就走出正门，掉一点口碑。
 * 两件一样的货架合成更高一级，旗舰以上加上专属本事还能变身。口碑掉光就关门。
 * 纯逻辑，不碰画面；同样的种子 + 同样的操作时刻，结果一定相同。
 */

export const RULES = {
  offers: 3,
  /** 每进一次货，下一次贵这么多 */
  inflation: 1.1,
  reroll: 6,
  /** 卡片等级越高越贵，但比自己一件件买来合便宜 */
  tierPrice: [1, 1.85, 3.5, 6.8, 13],
  /** 手上的钱够买几件，就开始来更大的件 */
  rich: 1.6,
  /** 两波之间留多久 */
  rest: 4,
  /** 提前叫下一波，每省一秒给多少 */
  hurry: 3,
  /** 攒满一次大促要接待多少（按街坊算） */
  fever: 10,
  feverTime: 5,
  feverRate: 3,
  /** 拆货架退多少 */
  refund: 0.6,
  /** 刚合成的货架要理货，停这么久 */
  setup: 0.7,
  stun: 2.6,
  /** 第几波后挑一项本事 */
  perkEvery: 2,
  /** 求街坊再给一次机会，回几点口碑 */
  plea: 2,
  /** 放出话去请来的老板，要得是平常老板的几倍 */
  boast: 0.8,
  /** 求情以后，店里的人退回到通道的几成处重逛 */
  pleaBack: 0.3,
  /** 求情送的那场大促放几秒 */
  pleaSale: 6,
  crit: 3,
  /** 一位街坊付多少：底数 + 每波多一点 */
  pay: 16,
  payGrow: 0.6,
  /** 顾客分几笔付钱，买够一截付一截：钱来得匀，一波中间也有得买 */
  payParts: 4,
  /** 推车客要得多、待得久，分得更细：他在店里的时候也一直有钱进 */
  cartParts: 10,
  /**
   * 点货架吆喝：够得着的顾客当场都抢一份（这件货架几秒的量），接着它猛出货一阵。
   * 隔好一会儿才能再喊，所以要等人走近、挑对货架再点。
   */
  shout: 3,
  shoutRate: 1.4,
  shoutEvery: 6,
  shoutGrab: 1.1,
  /** 当场那一份里，几成看全店的本事、剩下几成看喊的这件：挑得准有好处，但不至于定输赢 */
  shoutShare: 0.8,
  /** 嗓门传得比货架够得着的远一点 */
  shoutReach: 1.35,
  /** 同一位顾客这么久以内再听一遍，只当耳边风：当场那一份打几折 */
  shoutStale: 0.45,
  shoutFresh: 10,
  /** 小单奖的“下次吆喝加倍”：当场那一份乘几 */
  shoutLoud: 2,
  /** 买够的顾客留下一份小费，手指扫过去才拿得到，过一会儿就没了 */
  tipLife: 4.5,
  tipShare: 0.3,
  tipReach: 0.75,
  /** 每扫一份，嗓子早好几秒 */
  tipVoice: 0.1,
  /** 连着扫，两份之间最多隔多久 */
  sweepGap: 1.4,
  /** 连着招呼，两位之间最多隔多久 */
  streakGap: 1.7,
  zoneTime: 2.6,
  /** 花钱租来的是旺铺：摆在上面的货架更能卖 */
  prime: 1.8,
  /** 大老板每买满几分之一先付一笔 */
  parts: 5,
  partShare: 0.08,
  /** 小费没人扫，到点了自动收几成 */
  tipLate: 0.5,
  /** 歇业时手上还有事没做完（买得起、合得成），门就停在最后这几秒等一等；一次最多歇这么久 */
  hold: 1.5,
  holdMax: 16,
  /** 放大促那一下，店里每位当场抢走自己要的几成；老板少一点 */
  flash: 0.16,
  flashBoss: 0.12,
  /** 大促期间，老板多买几成 */
  feverBoss: 1.3,
  /** 老板爱凑热闹：身边每有一位买够，他跟着买几成；一共最多几成 */
  lure: 0.03,
  lureMax: 0.5,
  lureReach: 2.6,
  /** 大老板排队往前插：当他多走了通道的几成 */
  bossFirst: 0.25,
  /** 口碑头一回掉到这么低，街坊帮着把大促攒满：手忙脚乱的时候给一次翻身的机会 */
  rally: 2,
  /** 营业时冷场这么久（玩家没合成、没变身、没放大促，也没有大客户买单），送来一箱厂家快递，要玩家自己点开 */
  lull: 12,
  /** 手上明明有得合却没动的，多等一会儿再送：先让他看见能合的 */
  lullBusy: 13,
  /** 快递箱在地上放几秒；没人拆就收走，只给一半的钱 */
  parcelLife: 9,
  /** 一局最多送几箱（多数局三箱上下）。无尽平均四波一箱 */
  parcels: 4,
  /** 快递里的升级最多升到这一级；都比它高了就给钱。黄金以上要自己合出来 */
  parcelTier: 3,
  /** 快递里的钱：底数 + 每波多一点 */
  parcelPay: 20,
  parcelGrow: 6,
  /** 两张小单之间隔几秒；没做成的下一张来得早一点 */
  orderGap: 20,
  orderMiss: 12,
  /** 从第几关起有小单、有快递、有冒险牌：一关只添一样 */
  orderFrom: 3,
  parcelFrom: 4,
  /** 走神这么久没吆喝，小喇叭再亮一次 */
  tipAfter: 20,
  /** 老板隔几秒使一次自己那一招 */
  trick: 6,
  /** 房东太太的封条贴几秒；吆喝一声就撕掉 */
  seal: 5,
  /** 美食评委吃腻的那一种，只肯收几成 */
  bored: 0.35,
  /** 包工头每买满一截喊来几位工友，每位要平常街坊的几成 */
  mates: 2,
  mateWant: 0.6,
  /** 大股东一次抽走几成现钱；招呼好了还几倍 */
  skim: 0.3,
  skimBack: 2,
  /** 翻倍还的那一份，最多多还这么多：不然攥着一大笔钱等他来就行了 */
  skimMost: 150,
  /** 给已经到顶的货架补一件同类：按卡片的等级，猛卖几秒；这几秒卖得快几倍 */
  stock: [4, 6, 9, 14, 20],
  stockRate: 2.6,
  /** 被冰雪屋定住以后，几秒内不会再被定第二次 */
  thaw: 3.9,
} as const;

/** 连着招呼到这么多位，各奖一次 */
export const STREAKS = [8, 16, 30, 50, 80, 120, 180] as const;

export interface Shelf {
  id: number;
  kind: KindId;
  tier: Tier;
  /** 买下它总共花了多少，拆的时候按这个退 */
  paid: number;
  cool: number;
  stun: number;
  /** 正被吆喝，还剩几秒 */
  hot: number;
  /** 到顶以后又补了货，还能猛卖几秒 */
  stock?: number;
  /** 一共卖出多少，结算时看谁是台柱子 */
  sold: number;
  hits: number;
  /** 已经变身成招牌货架 */
  sig: boolean;
}

/** 地上的小费 */
export interface Tip {
  id: number;
  x: number;
  y: number;
  coins: number;
  t: number;
}

/** 抢购台砸出来的圈 */
export interface Zone {
  id: number;
  x: number;
  y: number;
  r: number;
  t: number;
  power: number;
  shelf: number;
}

export interface Guest {
  id: number;
  kind: GuestKind;
  /** 还想买多少 / 一共想买多少 */
  want: number;
  full: number;
  dist: number;
  x: number;
  y: number;
  face: number;
  armor: number;
  speed: number;
  slow: number;
  slowT: number;
  /** 试吃叠了几层 */
  taste: number;
  coins: number;
  /** 老板摆谱、捣蛋鬼捣乱的倒计时 */
  trick: number;
  /** 被货砸中的抖动，只给画面用 */
  bump: number;
  /** 被冰雪屋定住，还剩几秒 */
  stop: number;
  /** 放出话去多请来的那位老板 */
  extra: boolean;
  /** 大老板已经付过几笔定金 */
  part?: number;
  /** 老板凑热闹已经多买了几成 */
  lured?: number;
  /** 已经先付了多少 */
  given?: number;
  /** 几秒内不会再被冰雪屋定住 */
  thaw?: number;
  /** 刚听过吆喝，几秒内再喊他不大理 */
  heard?: number;
  /** 美食评委：这几秒各种货架各吃了多少、现在吃腻了哪一种 */
  ate?: Partial<Record<KindId, number>>;
  bored?: KindId | null;
  /** 大股东手里攥着玩家多少钱 */
  held?: number;
}

export interface Shot {
  id: number;
  kind: KindId;
  tier: Tier;
  from: Pt;
  target: number;
  to: Pt;
  t: number;
  time: number;
  power: number;
  crit: boolean;
  bounce: number;
  seen: number[];
  shelf: number;
  sig: boolean;
}

export interface Offer {
  kind: KindId;
  tier: Tier;
  /** 小单奖的，不要钱；换一批也不会换掉 */
  free?: boolean;
}

/** 厂家快递：地上的一个箱子，点一下拆开 */
export interface Parcel {
  x: number;
  y: number;
  /** 还能放几秒 */
  t: number;
}

/** gift：厂家来升级，等玩家点一件；down：口碑掉光了，还能求一次情 */
export type Phase = 'ready' | 'wave' | 'perk' | 'gift' | 'down' | 'won' | 'lost';

export type BattleEvent =
  | { kind: 'shot'; bay: number; shelf: KindId }
  | { kind: 'hit'; x: number; y: number; shelf: KindId; power: number; crit: boolean; splash: number }
  | { kind: 'pulse'; bay: number; range: number }
  | { kind: 'paid'; x: number; y: number; coins: number; guest: GuestKind }
  | { kind: 'leak'; x: number; y: number; hearts: number; guest: GuestKind }
  | { kind: 'merge'; bay: number; tier: Tier; jump: boolean }
  | { kind: 'place'; bay: number; tier: Tier }
  | { kind: 'stun'; bay: number }
  /** 开门；rush 是中场大考，每位都要得多 */
  | { kind: 'wave'; n: number; boss: boolean; rush: boolean }
  | { kind: 'clear'; n: number; coins: number }
  /** 吆喝：n 位够得着的顾客当场抢了一份，range 是够得着多远；loud 是用掉了“加倍”；stale 是其中几位刚听过、只拿了一小份 */
  | { kind: 'shout'; bay: number; n: number; range: number; loud: boolean; stale: number }
  /** 放大促；n 是当场抢了一轮的有几位，boss 是老板在不在 */
  | { kind: 'fever'; n?: number; boss?: boolean }
  | { kind: 'charged' }
  /** 老板进门；who 是哪家店的那位（BOSSES） */
  | { kind: 'boss'; who: Theme }
  /**
   * 老板使出自己那一招：corner 贴封条（bay，紧跟着还有一条 stun）；fresh 吃腻了 shelf 这种货架；
   * bulk 喊来 n 位工友；flagship 抽走 coins
   */
  | { kind: 'trick'; who: Theme; x: number; y: number; bay?: number; shelf?: KindId; n?: number; coins?: number }
  /** 小费没扫到，自动收了一半 */
  | { kind: 'drop'; x: number; y: number; coins: number }
  /** 口碑头一回告急，街坊帮着把大促攒满了（紧跟着还有一条 charged） */
  | { kind: 'rally' }
  /** 厂家快递落地，等玩家点开 */
  | { kind: 'parcel'; x: number; y: number }
  /** 拆开了：给哪件货架升到几级，或者给了多少钱（两种只有一种）。后面不再跟 merge */
  | { kind: 'unpack'; x: number; y: number; bay?: number; shelf?: KindId; tier?: Tier; coins?: number }
  /** 压轴老板买过六成，点名夸奖卖得最多的那件：白升一级（紧跟着还有一条 merge） */
  | { kind: 'praise'; bay: number }
  /** 普通顾客买够一截，先付一截的钱（老板是 deposit） */
  | { kind: 'half'; x: number; y: number; coins: number }
  /** 老板看见旁边有人买够，跟着买了一截 */
  | { kind: 'lure'; x: number; y: number }
  /** 大老板买满一截，先付一笔；part 从 1 数 */
  | { kind: 'deposit'; x: number; y: number; coins: number; part: number }
  /** 扫到一份小费，n 是连着第几份 */
  | { kind: 'sweep'; x: number; y: number; coins: number; n: number }
  /** 连着招呼到第 n 位；coins > 0 是到了一档有奖 */
  | { kind: 'streak'; x: number; y: number; n: number; coins: number }
  | { kind: 'order'; order: Order }
  /** 变身成招牌货架 */
  | { kind: 'evolve'; bay: number; shelf: KindId }
  /** 到顶的货架补了一件同类，猛卖 seconds 秒 */
  | { kind: 'stock'; bay: number; seconds: number }
  | { kind: 'zone'; x: number; y: number; r: number }
  | { kind: 'pop'; x: number; y: number; r: number }
  | { kind: 'freeze'; bay: number; range: number }
  | { kind: 'risk'; risk: RiskId }
  | { kind: 'tip'; bay: number; coins: number }
  | { kind: 'won' }
  | { kind: 'lost' };

export interface Setup {
  def: LevelDef;
  seed: number;
  /** 带哪几种货架 */
  deck: KindId[];
  /** 每种货架的熟练度（局外成长），每级 +5% */
  ranks?: Partial<Record<KindId, number>>;
  /** 抽货、抽本事用的种子；不给就跟 seed 一样 */
  luck?: number;
  /** 开局多给的钱：这一关刚输过，街坊帮衬的 */
  extra?: number;
  /** 上一局输了，这一局开局挑的帮手 */
  boon?: BoonId;
  /** 出不出街坊小单；还没教过吆喝的新手先不出。不给就是出（第一关怎么都不出） */
  orders?: boolean;
  /** 同一关输了两次：开局先摆好一件旗舰 */
  lend?: KindId;
  /** 同一关连输三次：开局送一件点一下就能变身的黄金货架 */
  rescue?: KindId;
  /** 打到第几关了：没打到的本事、冒险牌不进池子。不给就按这一关算，无尽和每日算全开 */
  reach?: number;
}

/** 打到一半存下来的一局：全是纯数据，能直接写进 JSON */
export type BattleSave = Record<string, unknown>;
/** 这几样不存：关卡定义按编号重建，事件只管当下 */
const SKIP = new Set(['def', 'events', 'onMark']);
const LATER = new Set(['parcel', 'loud', 'parcels', 'praised', 'orders', 'reach', 'dashT', 'saleIdle', 'shoutIdle', 'tipped', 'tipOn', 'quietShout']);
const isRng = (v: unknown): v is Rng => typeof v === 'object' && v !== null && 'state' in v && 'shuffle' in v;

export const RANK_POWER = 0.05;

/** 本事里的数。改了这里，perks.ts 的说明也要跟着改（测试会对） */
export const PERK = {
  heart: 6,
  /** 眼疾手快：每扫一份，全店卖得快几倍、几秒 */
  sweep: 1.2,
  sweepRate: 1.8,
  single: 4,
  bigfish: 1.5,
  small: 3.6,
  word: 0.25,
  last: 2,
  fever: 4,
  refund: 14,
  /** 人气王：攒几成就能放；放的那一下抢得少些 */
  charge: 0.3,
  chargePart: 0.6,
  /** 返场大促：放一场，马上攒回几成 */
  echo: 0.6,
  rush: 12,
  /** 接力吆喝：快多少、久几秒 */
  relay: 1.4,
  relayLong: 1,
  bulk: 0.35,
  chill: 0.15,
  ice: 2,
} as const;

export class Battle {
  readonly def: LevelDef;
  readonly seed: number;
  readonly deck: KindId[];
  readonly length: number;
  t = 0;
  phase: Phase = 'ready';
  wave = 0;
  hearts: number;
  heartsMax: number;
  coins: number;
  bays: (Shelf | null)[];
  rented: boolean[];
  guests: Guest[] = [];
  shots: Shot[] = [];
  offers: Offer[] = [];
  buys = 0;
  perks: PerkId[] = [];
  choice: PerkId[] = [];
  /** 挑本事时旁边那张冒险牌，不一定有 */
  risk: RiskId | null = null;
  tips: Tip[] = [];
  zones: Zone[] = [];
  /** 这一局出不出小单 */
  orders = true;
  /** 地上的厂家快递，没有是 null */
  parcel: Parcel | null = null;
  /** 下一次吆喝加倍（小单奖的） */
  loud = false;
  /** 正挂着的街坊小单 */
  order: Order | null = null;
  /** 连着招呼了几位、断掉还有几秒 */
  streak = 0;
  streakT = 0;
  bestStreak = 0;
  /** 连着扫了几份小费 */
  sweeps = 0;
  sweepT = 0;
  /** 最后走掉的那位还差几成没买够，输了讲给玩家听 */
  lastLeak: { kind: GuestKind; short: number; bored?: KindId | null } | null = null;
  /** 给首页的目标攒数 */
  stats = { tips: 0, golds: 0, sigs: 0, bosses: 0, orders: 0 };
  /** 送来几箱快递、拆了几箱 */
  parcels = { sent: 0, opened: 0 };
  readonly boon: BoonId | null;
  /** 打到第几关了，管哪些本事、冒险牌进池子 */
  reach: number;
  /** 大促攒满了没放、嗓子好了又有人却没喊，各闲了几秒：输了讲给玩家听 */
  saleIdle = 0;
  shoutIdle = 0;
  /** 离下一波自动开门还有几秒；第一波等玩家自己开 */
  rest = Infinity;
  fever = 0;
  feverT = 0;
  /** 这一局已经求过情了 */
  pleaded = false;
  /** 嗓子歇好还要几秒 */
  shoutT = 0;
  events: BattleEvent[] = [];
  served = 0;
  merges = 0;
  bestTier: Tier = 1;
  waveT = 0;
  sold: Partial<Record<KindId, number>> = {};
  /** 这一局每种货架最高到过几级、变没变过身；拆掉的也算 */
  book: Partial<Record<KindId, { tier: number; sig: boolean }>> = {};
  /** 该存一下了：每波开门、清完一波、挑完本事。存哪儿由外面定 */
  onMark: (() => void) | null = null;
  /** 上一位没买够就走的人，输了以后讲原因用 */
  leaks: Partial<Record<GuestKind, number>> = {};

  private rng: Rng;
  private drops: Rng;
  private queue: { at: number; kind: GuestKind; extra?: boolean }[] = [];
  private spawnT = 0;
  private nextId = 1;
  private ranks: Partial<Record<KindId, number>>;
  private charged = false;
  private jobs: Rng;
  private luck: number;
  private orderT: number = RULES.orderMiss;
  /** 上一张没做成，下一张来个最简单的 */
  private missed = false;
  /** 这一波每位多要还是少要 */
  private even = 1;
  private freeRoll = true;
  private lastOrder: OrderKind | null = null;
  private waveLeaks = 0;
  private burstT = 0;
  private rushT = 0;
  private dashT = 0;
  private taxed = false;
  /** 下一波多来一位老板；伺候好了多挑一次 */
  private boast = false;
  private again = 0;
  /** 三样全要了，下一次没得挑 */
  private skip = false;
  private gifted = 0;
  /** 冷场多久了 */
  private quiet = 0;
  private rallied = false;
  private praised = false;
  /** 这回歇业已经歇了几秒 */
  private restT = 0;
  private marked = false;
  /** 小喇叭这一局多亮过一次了没有、现在亮不亮、多久没吆喝了 */
  private tipped = false;
  private tipOn = false;
  private quietShout = 0;

  constructor(s: Setup) {
    this.def = s.def;
    this.seed = s.seed;
    this.deck = s.deck;
    this.ranks = s.ranks ?? {};
    const luck = s.luck ?? s.seed;
    this.rng = createRng(luck ^ 0x51ed270b);
    this.drops = createRng(luck ^ 0x2f6e2b1);
    this.length = pathLength(s.def.map.path);
    this.luck = luck;
    this.jobs = createRng(luck ^ 0x3c6ef372);
    this.boon = s.boon ?? null;
    this.orders = (s.def.id < 1 || s.def.id >= RULES.orderFrom) && s.orders !== false;
    this.reach = s.reach ?? (s.def.id || 99);
    this.hearts = this.heartsMax = s.def.hearts + (s.boon === 'heart' ? 2 : 0);
    this.coins = s.def.coins + (s.extra ?? 0) + (s.boon === 'cash' ? 60 : 0);
    // 开张先攒好一半人气，头一波里就能放一场大促
    this.fever = RULES.fever * 0.5;
    this.bays = s.def.map.bays.map(() => null);
    this.rented = s.def.map.bays.map((b) => b.rent === 0);
    // 头一手一定有一对，开局十秒内就能合一次
    const first = this.drops.pick(this.deck);
    const other = this.drops.pick(this.deck.filter((k) => k !== first));
    this.offers = this.drops.shuffle([{ kind: first, tier: 1 as Tier }, { kind: first, tier: 1 as Tier }, { kind: other ?? first, tier: 1 as Tier }]);
    if (s.boon === 'shelf') {
      const kind = other ?? first;
      const at = this.bestFree(kind);
      if (at !== null) this.bays[at] = { ...this.fresh(kind, 3), paid: KINDS[kind].price };
    }
    if (s.boon === 'perk') {
      // 先拿一项，头一回就不再挑：早一步，不是多一项
      this.perks.push(other && other !== s.rescue ? other : first);
      this.skip = true;
    }
    if (s.lend) {
      const at = this.bestFree(s.lend);
      if (at !== null) this.bays[at] = { ...this.fresh(s.lend, 3), paid: KINDS[s.lend].price };
    }
    if (s.rescue) {
      const at = this.bestFree(s.rescue);
      if (at !== null) this.bays[at] = { ...this.fresh(s.rescue, 4), paid: KINDS[s.rescue].price * 2 };
      if (!this.has(s.rescue)) this.perks.push(s.rescue);
    }
    for (const x of this.bays) if (x) this.note(x);
  }

  /** 把这一局原样存下来 */
  save(): BattleSave {
    const out: BattleSave = {};
    for (const [k, v] of Object.entries(this)) {
      if (SKIP.has(k)) continue;
      out[k] = isRng(v) ? { state: v.state } : v === Infinity ? 'inf' : v;
    }
    return JSON.parse(JSON.stringify(out)) as BattleSave;
  }

  /** 接着打；存的东西对不上就返回 null */
  static load(def: LevelDef, data: BattleSave): Battle | null {
    try {
      const { seed, deck } = data as { seed: number; deck: KindId[] };
      if (!Number.isFinite(seed) || !Array.isArray(deck) || deck.length < 3 || !deck.every((k) => k in KINDS)) return null;
      const b = new Battle({ def, seed, deck });
      const mine = b as unknown as Record<string, unknown>;
      for (const k of Object.keys(mine)) {
        if (SKIP.has(k)) continue;
        const v = data[k];
        const old = mine[k];
        // 第三轮才有的东西，老存档里没有就从头算
        if (v === undefined && LATER.has(k)) continue;
        if (isRng(old)) {
          const { state } = v as { state: number };
          if (!Number.isInteger(state)) return null;
          old.state = state;
        } else if (v === 'inf') mine[k] = Infinity;
        else if (v === undefined || (old !== null && (typeof v !== typeof old || Array.isArray(v) !== Array.isArray(old)))) return null;
        else mine[k] = v;
      }
      const okShelf = (x: Shelf | null) => x === null || (typeof x === 'object' && x.kind in KINDS && x.tier >= 1 && x.tier <= MAX_TIER && [x.id, x.paid, x.cool, x.stun, x.hot, x.sold, x.hits, x.stock ?? 0].every(Number.isFinite));
      // 每一行都得是个对象，要用来算的数都得是数
      const rows = (list: unknown[], ...keys: string[]) => list.every((x) => typeof x === 'object' && x !== null && keys.every((k) => Number.isFinite((x as Record<string, unknown>)[k])));
      const ok = rows(b.guests, 'id', 'dist', 'want', 'full', 'speed', 'coins', 'armor', 'slow', 'slowT', 'stop', 'trick', 'taste', 'bump') && rows(b.tips, 'x', 'y', 'coins', 't') && rows(b.zones, 'x', 'y', 'r', 't', 'power')
        && rows(b.shots, 't', 'time', 'power', 'bounce', 'target') && rows(b.queue, 'at') && b.queue.every((x) => x.kind in GUESTS) && b.shots.every((x) => Array.isArray(x.seen) && !!x.to) && rows([b.stats], 'tips', 'golds', 'sigs', 'bosses', 'orders') && rows([b.parcels], 'sent', 'opened') && (b.parcel === null || rows([b.parcel], 'x', 'y', 't'))
        && (b.order === null || rows([b.order], 't', 'need', 'have', 'coins', 'life')) && (b.risk === null || b.risk in RISKS) && ['ready', 'wave', 'perk', 'gift', 'down'].includes(b.phase) && (b.phase !== 'perk' || b.choice.length > 0)
        && b.rented.every((x) => typeof x === 'boolean') && (b.boon === null || BOON_IDS.includes(b.boon)) && b.bays.length === def.map.bays.length && b.rented.length === b.bays.length && b.bays.every(okShelf)
        && b.offers.length === RULES.offers && b.offers.every((o) => o.kind in KINDS && o.tier >= 1 && o.tier <= MAX_TIER) && b.perks.every((p) => p in PERKS) && b.choice.every((p) => p in PERKS)
        && b.guests.every((g) => g.kind in GUESTS && Number.isFinite(g.dist) && Number.isFinite(g.want)) && [b.coins, b.hearts, b.wave, b.t, b.reach, b.saleIdle, b.shoutIdle].every(Number.isFinite)
        && b.guests.every((g) => [g.heard, g.held].every((n) => n === undefined || (Number.isFinite(n) && n! >= 0)) && (!g.bored || g.bored in KINDS) && (g.ate === undefined || (typeof g.ate === 'object' && g.ate !== null)))
        && b.wave >= 0 && b.wave <= def.waves && b.hearts >= 0 && !b.over;
      return ok ? b : null;
    } catch {
      return null;
    }
  }

  private flush() {
    if (!this.marked) return;
    this.marked = false;
    if (!this.over) this.onMark?.();
  }

  private note(s: Shelf) {
    const old = this.book[s.kind];
    this.book[s.kind] = { tier: Math.max(old?.tier ?? 0, s.tier), sig: s.sig || !!old?.sig };
  }

  /** 老板已经排在这一波的队伍里、或者进了店：放出话去请来的也算 */
  get bossComing(): boolean {
    return this.queue.some((x) => x.kind === 'boss') || this.guests.some((g) => g.kind === 'boss');
  }

  /** 手上还有事能做：快递没拆、有得合、能变身、有张卡买得起又放得下 */
  get todo(): boolean {
    if (this.parcel) return true;
    for (let i = 0; i < this.bays.length; i++) if (this.ripe(i) || this.twins(i).length > 0) return true;
    const free = this.free().length > 0;
    return this.offers.some((o) => this.priceOf(o) <= this.coins && (free || this.bays.some((s) => s?.kind === o.kind && s.tier === o.tier && s.tier < this.maxTier)));
  }

  private fresh(kind: KindId, tier: Tier): Shelf {
    return { id: this.nextId++, kind, tier, paid: 0, cool: 0.2, stun: 0, hot: 0, sold: 0, hits: 0, sig: false };
  }

  // ---------- 看得见的数 ----------

  has(p: PerkId): number {
    return this.perks.filter((q) => q === p).length;
  }

  /** 难一档的附加规矩；普通局是 null */
  get twist(): Twist | null {
    return this.def.twist ? TWISTS[this.def.twist] : null;
  }

  /** 是不是难一档 */
  get hard(): boolean {
    return !!this.def.twist;
  }

  /** 这一关货架最高合到几级 */
  get maxTier(): Tier {
    return this.def.maxTier ?? MAX_TIER;
  }

  /** 现在该不该画吆喝的小喇叭：第 2、3 关一直画；往后只在走神太久没喊的时候再画一次 */
  get shoutTip(): boolean {
    return !this.hard && (this.def.id === 2 || this.def.id === 3 || this.tipOn);
  }

  /** 下一波来谁 */
  preview(w = this.wave + 1): Wave {
    const wave = waveOf(this.def, this.seed, w);
    // 放出话去了：下一波会多来一位老板，预告里得有他
    return this.boast && w === this.wave + 1 ? [...wave, { kind: 'boss', n: 1, gap: 0, wait: 0 }] : wave;
  }

  get endless() {
    return this.def.waves > 100;
  }

  priceOf(o: Offer): number {
    if (o.free) return 0;
    const step = RULES.inflation * (this.has('thrift') ? 0.5 : 1);
    const half = this.boon === 'price' && this.buys < 10 ? 0.5 : 1;
    return Math.round((KINDS[o.kind].price + this.buys * step) * half * RULES.tierPrice[o.tier - 1] * (this.taxed ? 1.1 : 1));
  }

  refundOf(bay: number): number {
    const s = this.bays[bay];
    return s ? Math.round(s.paid * RULES.refund) : 0;
  }

  rangeOf(kind: KindId, tier: Tier): number {
    return KINDS[kind].range + (tier - 1) * 0.08;
  }

  /** 一件货架每秒大约卖多少，界面上比大小用 */
  dps(bay: number): number {
    const s = this.bays[bay];
    return s ? (this.powerOf(bay) / this.paceOf(bay)) * 1 : 0;
  }

  powerOf(bay: number): number {
    const s = this.bays[bay]!;
    const k = KINDS[s.kind];
    const same = this.bays.filter((q) => q?.kind === s.kind).length;
    let p = k.power * TIER_POWER[s.tier - 1] * (1 + RANK_POWER * (this.ranks[s.kind] ?? 0));
    if (s.sig) p *= SIGS[s.kind].power;
    if (this.prime(bay)) p *= RULES.prime;
    if (same === 1 && this.has('single')) p *= PERK.single;
    if (same >= 3 && this.has('set')) p *= 1.5;
    if (s.tier <= 3 && this.has('small')) p *= PERK.small;
    if (this.has('cash')) p *= 1 + this.cashBonus;
    return p;
  }

  /** 财大气粗：照手上的钱，全店现在能加几成（0 到 0.35） */
  get cashBonus(): number {
    return Math.min(0.35, Math.floor(this.coins / 30) * 0.07);
  }

  /** 小店精神：店里有几件算小件（旗舰和旗舰以下） */
  get smallCount(): number {
    return this.bays.filter((s) => s && s.tier <= 3).length;
  }

  /** 这一波（歇业时算下一波）清完，有没有本事可挑；三样全要之后要空一次 */
  get perkNext(): boolean {
    return this.perkWave(this.phase === 'ready' ? this.wave + 1 : this.wave) && !this.skip;
  }

  /** 现在放大促正划算：老板在店里，或者人扎堆 */
  get saleNow(): boolean {
    return this.guests.length >= 8 || this.guests.some((g) => g.kind === 'boss' && g.dist > 2);
  }

  /** 租来的旺铺 */
  prime(bay: number): boolean {
    return this.def.map.bays[bay].rent > 0;
  }

  /** 隔多久出一次货 */
  paceOf(bay: number): number {
    const s = this.bays[bay]!;
    let rate = 1;
    if ((s.stock ?? 0) > 0) rate *= RULES.stockRate;
    if (s.hot > 0) rate *= RULES.shoutRate + (this.boon === 'voice' ? 0.8 : 0) + (this.has('relay') ? PERK.relay : 0);
    if (this.feverT > 0) rate *= RULES.feverRate;
    if (this.burstT > 0) rate *= 2;
    if (this.rushT > 0) rate *= 2;
    if (this.dashT > 0) rate *= PERK.sweepRate;
    if (this.has('opening') && this.waveT < 12 && this.phase === 'wave') rate *= 2;
    if (s.kind === 'bulk') rate *= 1 + PERK.bulk * this.has('bulk');
    if (s.tier >= 4) rate *= this.has('shine') ? 1.2 : 1;
    for (const n of this.near(bay)) {
      const q = this.bays[n];
      if (!q || q.stun > 0) continue;
      if (q.kind === 'daily') rate *= 1.08 + 0.04 * q.tier + (q.sig ? 0.4 : 0);
      if (q.tier >= 4) rate *= this.has('shine') ? 1.2 : 1.12;
    }
    return KINDS[s.kind].every / rate;
  }

  /** 上下左右挨着的货位 */
  near(bay: number): number[] {
    const { bays } = this.def.map;
    const a = bays[bay];
    const out: number[] = [];
    bays.forEach((b, i) => {
      if (i !== bay && ((b.y === a.y && Math.abs(b.x - a.x) === 2) || (b.x === a.x && Math.abs(b.y - a.y) === 2))) out.push(i);
    });
    return out;
  }

  /** 这件点一下就能变身 */
  ripe(bay: number): boolean {
    const s = this.bays[bay];
    return !!s && !s.sig && s.tier >= SIG_TIER && this.has(s.kind) > 0 && !this.bays.some((q) => q?.sig && q.kind === s.kind);
  }

  /** 挑本事时，这一项和店里的货架有什么关系：now 马上能变身，soon 合到旗舰就能变身 */
  noteOf(p: PerkId): 'now' | 'soon' | null {
    const kind = PERKS[p].kind;
    if (!kind || this.has(p) > 0) return null;
    const own = this.bays.filter((s) => s?.kind === kind && !s.sig);
    return own.some((s) => s!.tier >= SIG_TIER) ? 'now' : own.length ? 'soon' : null;
  }

  free(): number[] {
    return this.bays.flatMap((s, i) => (!s && this.rented[i] ? [i] : []));
  }

  /** 点一下卡片时放哪儿：空位里够得着通道最长的 */
  bestFree(kind: KindId): number | null {
    let best: number | null = null;
    let top = -1;
    for (const i of this.free()) {
      const c = coverage(this.def.map, i, this.rangeOf(kind, 1)) * (this.prime(i) ? RULES.prime : 1);
      if (c > top) {
        top = c;
        best = i;
      }
    }
    return best;
  }

  /** 能和 bay 合成的其他货架 */
  twins(bay: number): number[] {
    const a = this.bays[bay];
    if (!a || a.tier >= this.maxTier) return [];
    return this.bays.flatMap((b, i) => (i !== bay && b && b.kind === a.kind && b.tier === a.tier ? [i] : []));
  }

  /** 这件已经到顶、眼下又没在猛卖：再放一件同类上去，就能补货。店里没人的时候不收，免得白花钱 */
  canStock(bay: number, kind: KindId): boolean {
    const s = this.bays[bay];
    return !!s && this.guests.length > 0 && s.kind === kind && s.tier >= this.maxTier && !((s.stock ?? 0) > 0);
  }

  /** 店里摆满了，点一下这种卡片会补给谁：身边人最多的那件，一样多就看谁卖得多 */
  stockSpot(kind: KindId): number {
    let best = -1;
    let top = -1;
    this.bays.forEach((_, i) => {
      if (!this.canStock(i, kind)) return;
      const v = this.earsOf(i) * 1e6 + this.dps(i);
      if (v > top) {
        top = v;
        best = i;
      }
    });
    return best;
  }

  // ---------- 玩家能做的事 ----------

  /** 进货。bay 可以是空位，也可以是一件一样的货架（直接合成） */
  buy(i: number, bay?: number): 'ok' | 'poor' | 'full' | 'no' {
    const o = this.offers[i];
    if (!o || this.over || this.halted) return 'no';
    const price = this.priceOf(o);
    if (this.coins < price) return 'poor';
    let at = bay ?? this.bestFree(o.kind);
    if (at === null && bay === undefined) {
      // 满了，但有一样的：直接合上去
      const twin = this.bays.findIndex((s) => s && s.kind === o.kind && s.tier === o.tier && s.tier < this.maxTier);
      if (twin >= 0) at = twin;
      else {
        const spot = this.stockSpot(o.kind);
        if (spot >= 0) at = spot;
      }
    }
    if (at === null || at === undefined || !this.rented[at]) return 'full';
    const there = this.bays[at];
    if (this.canStock(at, o.kind)) {
      // 补货不算进新货架，往后进货不跟着涨价
      this.coins -= price;
      if (!o.free) this.freeRoll = true;
      const seconds = RULES.stock[o.tier - 1];
      there!.stock = seconds;
      there!.stun = 0;
      there!.cool = Math.min(there!.cool, 0.1);
      this.quiet = 0;
      this.offers[i] = this.draw();
      this.fit(i);
      this.events.push({ kind: 'stock', bay: at, seconds });
      return 'ok';
    }
    const lucky = o.tier === 1 && this.has('lucky') > 0 && this.rng.next() < 0.4 * this.has('lucky');
    const tier = (lucky && !there ? 2 : o.tier) as Tier;
    if (there && !(there.kind === o.kind && there.tier === tier && tier < this.maxTier)) return 'no';
    this.coins -= price;
    if (!o.free) {
      this.buys++;
      this.freeRoll = true;
    }
    const fresh: Shelf = { ...this.fresh(o.kind, tier), paid: price };
    // 先补卡再合成：合成做成小单奖的精品卡，不会被这张新卡盖掉
    this.offers[i] = this.draw();
    if (there) this.fuse(at, there, fresh);
    else {
      this.bays[at] = fresh;
      this.note(fresh);
      this.events.push({ kind: 'place', bay: at, tier });
    }
    this.fit(i);
    return 'ok';
  }

  /** 换一批要多少；有「老主顾价」时，每进一次货送一次 */
  get rerollPrice() {
    return this.has('thrift') && this.freeRoll ? 0 : RULES.reroll;
  }

  /** 换一批 */
  reroll(): boolean {
    if (this.over || this.halted || this.coins < this.rerollPrice) return false;
    this.coins -= this.rerollPrice;
    this.freeRoll = false;
    this.offers = this.offers.map((o) => (o.free ? o : this.draw()));
    this.fit();
    return true;
  }

  /** 店快摆满了，三张卡里总有一张能直接合上去：不然有钱也没事做 */
  private fit(slot: number = this.drops.int(RULES.offers)) {
    if (this.free().length > 1) return;
    const own = this.bays.filter((s): s is Shelf => !!s && s.tier < this.maxTier);
    if (!own.length) {
      // 全到顶了：总有一张能拿来补货
      if (this.free().length || this.offers.some((o) => this.bays.some((s) => s?.kind === o.kind))) return;
      if (this.offers[slot].free) slot = this.offers.findIndex((o) => !o.free);
      if (slot >= 0) this.offers[slot] = { kind: this.drops.pick(this.bays.filter((s): s is Shelf => !!s)).kind, tier: 1 };
      return;
    }
    if (this.offers.some((o) => own.some((s) => s.kind === o.kind && s.tier === o.tier))) return;
    const low = Math.min(...own.map((s) => s.tier));
    const s = this.drops.pick(own.filter((q) => q.tier === low));
    // 小单白送的那张不能动，换旁边的
    if (this.offers[slot].free) slot = this.offers.findIndex((o) => !o.free);
    if (slot < 0) return;
    this.offers[slot] = { kind: s.kind, tier: s.tier };
  }

  /** 手上钱越多，来的件越大：钱攒着没空花的人，一下就能花掉 */
  private draw(): Offer {
    const kind = this.drops.pick(this.deck);
    const luck = this.drops.next();
    const rich = (t: Tier) => this.coins >= this.priceOf({ kind, tier: t }) * RULES.rich;
    const tier: Tier = this.wave < 1 ? 1 : rich(3) && luck < 0.55 ? 3 : rich(2) && luck < 0.75 ? 2 : this.wave >= 5 && luck < Math.min(0.35, (this.wave - 4) * 0.05) ? 2 : 1;
    return { kind, tier };
  }

  /** 把一件拖到另一个货位：空位就搬过去，一样的就合成，不一样就对调 */
  drag(from: number, to: number): 'move' | 'merge' | 'swap' | 'no' {
    const a = this.bays[from];
    if (!a || from === to || this.over || this.halted || !this.rented[to]) return 'no';
    const b = this.bays[to];
    if (b && b.kind === a.kind && b.tier === a.tier && a.tier < this.maxTier) {
      this.bays[from] = null;
      this.fuse(to, b, a);
      this.fit();
      return 'merge';
    }
    if (this.def.twist === 'stay') return 'no';
    this.bays[to] = a;
    this.bays[from] = b;
    a.cool = Math.max(a.cool, 0.35);
    if (b) b.cool = Math.max(b.cool, 0.35);
    return b ? 'swap' : 'move';
  }

  private fuse(at: number, a: Shelf, b: Shelf) {
    const up = a.tier + 1;
    const jump = up < 4 && this.has('jump') > 0 && this.rng.next() < 0.2 * this.has('jump');
    const tier = Math.min(this.maxTier, up + (jump ? 1 : 0)) as Tier;
    this.bays[at] = { id: this.nextId++, kind: a.kind, tier, paid: a.paid + b.paid, cool: RULES.setup, stun: 0, hot: Math.max(a.hot, b.hot), sold: a.sold + b.sold, hits: 0, sig: a.sig || b.sig };
    this.merges++;
    this.quiet = 0;
    this.note(this.bays[at]!);
    if (this.has('refund')) this.clearOut(at, this.bays[at]!);
    if (this.has('burst')) this.burstT = 3;
    if (this.feverT > 0 && this.has('fever')) this.feverT += 2;
    this.events.push({ kind: 'merge', bay: at, tier, jump });
    this.progress('merge');
    this.reached(tier);
  }

  private reached(tier: Tier) {
    if (tier >= 4) this.stats.golds++;
    if (tier >= 3) this.progress('gold');
    this.bestTier = Math.max(this.bestTier, tier) as Tier;
  }

  /** 点一下变身：旗舰以上 + 专属本事 */
  evolve(bay: number): boolean {
    if (this.over || this.halted || !this.ripe(bay)) return false;
    const s = this.bays[bay]!;
    s.sig = true;
    s.id = this.nextId++;
    s.stun = 0;
    s.cool = 0.4;
    s.hot = RULES.shout;
    this.quiet = 0;
    this.note(s);
    this.stats.sigs++;
    this.events.push({ kind: 'evolve', bay, shelf: s.kind });
    return true;
  }

  /** 手指扫过地上：把够得着的小费都捡起来，返回捡了几份 */
  sweep(x: number, y: number, reach: number = RULES.tipReach): number {
    if (this.over || this.halted) return 0;
    let n = 0;
    this.tips = this.tips.filter((p) => {
      if (Math.hypot(p.x - x, p.y - y) > reach) return true;
      n++;
      this.sweeps++;
      this.sweepT = RULES.sweepGap;
      this.stats.tips++;
      this.shoutT = Math.max(0, this.shoutT - RULES.tipVoice);
      // 连着扫，每 10 份多给一份大的
      const coins = p.coins * (this.sweeps % 10 === 0 ? 4 : 1);
      this.coins += coins;
      this.events.push({ kind: 'sweep', x: p.x, y: p.y, coins, n: this.sweeps });
      this.progress('tips');
      if (this.has('sweep')) this.dashT = PERK.sweep;
      return false;
    });
    return n;
  }

  private progress(kind: OrderKind, n = 1) {
    const o = this.order;
    if (!o || o.kind !== kind) return;
    o.have = kind === 'streak' ? Math.max(o.have, n) : o.have + n;
    if (o.have < o.need) return;
    o.have = o.need;
    this.stats.orders++;
    this.unhang(RULES.orderGap);
    if (o.reward === 'coins') this.coins += o.coins;
    else if (o.reward === 'voice') this.loud = true;
    else if (o.reward === 'card') {
      // 换掉最小的那张；三张都是白送的（几乎不会）就给钱
      const i = this.offers.reduce((a, q, k) => (q.free ? a : a < 0 || q.tier < this.offers[a].tier ? k : a), -1);
      if (i >= 0) this.offers[i] = { kind: this.offers[i].kind, tier: o.tier ?? 2, free: true };
      else this.coins += o.coins;
    } else if (o.reward === 'lift') this.treat();
    else this.charge(this.feverNeed * 0.5);
    this.events.push({ kind: 'order', order: o });
  }

  private charge(n: number) {
    this.fever = Math.min(this.feverNeed, this.fever + n);
    if (this.charged || this.fever < this.feverNeed) return;
    this.charged = true;
    this.events.push({ kind: 'charged' });
  }

  sell(bay: number): boolean {
    if (!this.bays[bay] || this.over || this.halted) return false;
    this.coins += this.refundOf(bay);
    if (this.has('refund')) this.clearOut(bay, this.bays[bay]!);
    this.bays[bay] = null;
    return true;
  }

  /** 清仓甩卖：合掉、拆掉的那件剩下的货，当场分给身边的人 */
  private clearOut(bay: number, s: Shelf) {
    const c = bayCenter(this.def.map.bays[bay]);
    const r = this.rangeOf(s.kind, s.tier);
    const power = this.dps(bay) * PERK.refund;
    for (const g of this.guests) if (g.want > 0 && Math.hypot(g.x - c.x, g.y - c.y) <= r) this.take(g, power, s, true, s.tier);
    this.events.push({ kind: 'pop', x: c.x, y: c.y, r });
  }

  rent(bay: number): boolean {
    const price = this.def.map.bays[bay]?.rent ?? 0;
    if (price <= 0 || this.over || this.halted || this.rented[bay] || this.coins < price) return false;
    this.coins -= price;
    this.rented[bay] = true;
    this.events.push({ kind: 'place', bay, tier: 1 });
    return true;
  }

  /** 对着这件货架喊，多远听得见 */
  earshot(bay: number): number {
    const s = this.bays[bay];
    return s ? this.rangeOf(s.kind, s.tier) * RULES.shoutReach : 0;
  }

  /** 现在对着这件货架喊，有几位够得着 */
  earsOf(bay: number): number {
    const s = this.bays[bay];
    if (!s) return 0;
    const c = bayCenter(this.def.map.bays[bay]);
    const range = this.earshot(bay);
    return this.guests.filter((g) => g.want > 0 && g.dist > 0.8 && Math.hypot(g.x - c.x, g.y - c.y) <= range).length;
  }

  /** 点一下货架：吆喝。够得着的当场都抢一份，接着它卖得更快一阵；被弄乱、贴了封条的也马上理好 */
  shout(bay: number): boolean {
    const s = this.bays[bay];
    if (!s || this.over || this.halted || this.shoutT > 0) return false;
    const long = RULES.shout + (this.boon === 'voice' ? 1 : 0) + (this.has('relay') ? PERK.relayLong : 0);
    const c = bayCenter(this.def.map.bays[bay]);
    const range = this.earshot(bay);
    // 按平常的手速算，不和正在放的大促叠。两成看这件货架，八成看全店平均：喊错了也不白喊
    const own = this.bays.flatMap((q, i) => (q ? [this.powerOf(i) / KINDS[q.kind].every] : []));
    const mean = own.reduce((a, n) => a + n, 0) / own.length;
    const mine = this.powerOf(bay) / KINDS[s.kind].every;
    const grab = (mine * (1 - RULES.shoutShare) + mean * RULES.shoutShare) * RULES.shoutGrab * (this.loud ? RULES.shoutLoud : 1);
    const loud = this.loud;
    this.loud = false;
    let n = 0;
    let stale = 0;
    for (const g of this.guests) {
      if (g.want <= 0 || g.dist <= 0.8 || Math.hypot(g.x - c.x, g.y - c.y) > range) continue;
      n++;
      if (g.heard) stale++;
      this.take(g, grab * (g.heard ? RULES.shoutStale : 1), s, true, s.tier);
      g.heard = RULES.shoutFresh;
    }
    s.hot = long;
    s.stun = 0;
    s.cool = Math.min(s.cool, 0.1);
    if (this.has('relay')) for (const i of this.near(bay)) if (this.bays[i]) this.bays[i]!.hot = Math.max(this.bays[i]!.hot, long);
    this.shoutT = this.shoutEvery;
    this.shoutIdle = 0;
    this.quietShout = 0;
    this.tipOn = false;
    this.events.push({ kind: 'shout', bay, n, range, loud, stale });
    this.progress('shout');
    return true;
  }

  /**
   * 拆开地上的快递。不给 bay（点一下箱子）：最小的那件升一级，店里都够大了就给钱。
   * 给了 bay（拖到某件上）：就升那件；最多升到旗舰，升不了就返回 false，箱子还在。
   * 没有箱子、或者正停着等玩家拿主意时也返回 false。
   */
  unpack(bay?: number): boolean {
    const p = this.parcel;
    if (!p || this.over || this.halted) return false;
    if (bay !== undefined && !this.canUnpack(bay)) return false;
    this.parcel = null;
    this.parcels.opened++;
    this.quiet = 0;
    const at = bay ?? this.lowest(RULES.parcelTier - 1);
    if (at < 0) {
      const coins = this.parcelCoins;
      this.coins += coins;
      this.events.push({ kind: 'unpack', x: p.x, y: p.y, coins });
      return true;
    }
    const s = this.bays[at]!;
    this.raise(at);
    this.events.push({ kind: 'unpack', x: p.x, y: p.y, bay: at, shelf: s.kind, tier: s.tier });
    this.reached(s.tier);
    this.fit();
    return true;
  }

  /** 快递能不能拖给这件：有货架，还没到旗舰 */
  canUnpack(bay: number): boolean {
    const s = this.bays[bay];
    return !!s && s.tier < RULES.parcelTier;
  }

  /** 快递里要是钱，有多少 */
  get parcelCoins(): number {
    return RULES.parcelPay + this.wave * RULES.parcelGrow;
  }

  get shoutEvery() {
    return RULES.shoutEvery * (this.boon === 'voice' ? 0.8 : 1) * (this.def.twist === 'mute' ? 2 : 1);
  }

  get feverNeed() {
    return RULES.fever * (this.has('charge') ? PERK.charge : 1) * (this.def.twist === 'slowsale' ? 2 : 1);
  }

  /** 一场大促放多久（合成还能再延的不算） */
  get feverLong() {
    return RULES.feverTime + PERK.fever * this.has('fever');
  }

  /** 放大促：店里的人当场抢一轮，接着全店猛出货几秒。人越多、老板在，越划算 */
  sale(): boolean {
    if (this.over || this.halted || this.fever < this.feverNeed) return false;
    this.fever = this.has('echo') ? this.feverNeed * PERK.echo : 0;
    this.quiet = 0;
    this.charged = false;
    this.feverT = this.feverLong;
    let n = 0;
    let boss = false;
    // 人气王攒得快，每一场抢得就少些
    const part = this.has('charge') ? PERK.chargePart : 1;
    for (const g of this.guests) {
      if (g.want <= 0) continue;
      n++;
      if (g.kind === 'boss') boss = true;
      g.want -= g.full * (g.kind === 'boss' ? RULES.flashBoss : RULES.flash) * part;
      g.bump = 1;
    }
    this.events.push({ kind: 'fever', n, boss });
    return true;
  }

  /** 这一波的人都进门了，就可以叫下一波；该挑本事、厂家要来的时候得先招呼完 */
  get canCall() {
    return this.phase === 'ready' || (this.phase === 'wave' && this.queue.length === 0 && this.wave < this.def.waves && !this.perkDue && !this.giftDue() && !this.again);
  }

  /** 放话请来的老板伺候好了，还欠着几次挑本事 */
  get owed() {
    return this.again > 0;
  }

  /** 现在叫下一波能拿多少 */
  get callBonus() {
    if (this.wave === 0) return 0;
    // 人还没走完就叫，这一波的清场钱一起给，不吃亏
    const early = Math.round((this.phase === 'wave' ? RULES.rest + 3 : Math.max(0, RULES.rest - this.restT)) * RULES.hurry) + (this.phase === 'wave' ? this.wages : 0);
    return early * (this.def.twist === 'broke' ? 2 : 1);
  }

  /** 等人走光了清一波给多少；难一档的“清波没赏钱”不给 */
  private get clearBonus() {
    return this.def.twist === 'broke' ? 0 : this.wages;
  }

  private get wages() {
    return 14 + this.wave * 3 + (this.boon === 'cash' ? 15 : 0) + (this.has('interest') ? 50 + Math.min(100, Math.floor(this.coins / 40) * 20) : 0);
  }

  private perkWave(w: number) {
    return w > 0 && w % RULES.perkEvery === 0 && w < this.def.waves;
  }

  private get perkDue() {
    return this.perkWave(this.wave) && !this.skip;
  }

  call(): boolean {
    if (!this.canCall) return false;
    this.coins += this.callBonus;
    if (this.wave > 0) {
      // 早叫几秒，嗓子也早好几秒
      this.shoutT = Math.max(0, this.shoutT - (this.phase === 'wave' ? RULES.rest : this.rest));
      if (this.has('rush')) {
        this.rushT = PERK.rush;
      }
      // 空的那一次在这一波就过去了
      if (this.phase === 'wave' && this.perkWave(this.wave)) this.skip = false;
    }
    this.startWave();
    this.flush();
    return true;
  }

  pick(i: number): boolean {
    const p = this.choice[i];
    if (this.phase !== 'perk' || !p) return false;
    this.learn(p);
    this.resume();
    this.marked = true;
    this.flush();
    return true;
  }

  private learn(p: PerkId) {
    this.perks.push(p);
    if (p === 'heart') this.heartsMax += PERK.heart;
    if (p === 'heart') this.hearts = this.heartsMax;
    if (p === 'echo') this.charge(this.feverNeed);
  }

  private resume() {
    this.choice = [];
    this.risk = null;
    this.offer();
  }

  /** 还欠几次本事就接着挑，挑完再往下走 */
  private offer() {
    if (this.again > 0) {
      this.again--;
      this.deal();
      if (this.choice.length) {
        this.phase = 'perk';
        return;
      }
      // 本事都挑光了，欠着的也没得还
      this.again = 0;
    }
    this.next();
  }

  /** 这一波的事都办完了：厂家该来就来，不然歇一会儿等下一波 */
  private next() {
    if (this.giftDue() && this.gifted !== this.wave && this.bays.some((s) => s && s.tier < this.maxTier)) {
      this.gifted = this.wave;
      this.phase = 'gift';
      return;
    }
    this.phase = 'ready';
    this.rest = RULES.rest;
    this.restT = 0;
  }

  /** 先赊一批能到手多少 */
  get loanCoins() {
    return 120 + this.wave * 40;
  }

  /** 接下冒险牌：不挑那三样，换这个（三样全要、赊货除外） */
  gamble(): boolean {
    const r = this.risk;
    if (this.phase !== 'perk' || !r || this.hearts <= RISKS[r].hearts) return false;
    this.hearts -= RISKS[r].hearts;
    if (r === 'dare') {
      for (const p of this.choice) this.learn(p);
      this.skip = true;
    }
    else if (r === 'stake') {
      const own = this.bays.flatMap((s, i) => (s && s.tier < this.maxTier ? [i] : []));
      own.sort((x, y) => this.bays[y]!.tier - this.bays[x]!.tier).slice(0, 2).forEach((i) => this.lift(i));
    } else if (r === 'boast') this.boast = true;
    else {
      this.coins += this.loanCoins;
      this.taxed = true;
    }
    this.events.push({ kind: 'risk', risk: r });
    // 赊货不耽误挑本事
    if (r === 'loan') {
      this.risk = null;
      return true;
    }
    this.resume();
    this.marked = true;
    this.flush();
    return true;
  }

  private raise(bay: number) {
    const s = this.bays[bay]!;
    s.tier = (s.tier + 1) as Tier;
    s.id = this.nextId++;
    s.stun = 0;
    this.note(s);
  }

  private lift(bay: number) {
    const s = this.bays[bay]!;
    this.raise(bay);
    this.events.push({ kind: 'merge', bay, tier: s.tier, jump: false });
    this.reached(s.tier);
    this.fit();
  }

  private riskFor(): RiskId | null {
    // 一关只添一样：没到时候的不出；没见过大老板的人，不该被怂恿去请一位
    if (this.wave % 4 !== 0 || this.again > 0) return null;
    const rng = createRng(this.luck ^ Math.imul(this.wave, 0x51ab) ^ 0x7f4a);
    const ok = RISK_IDS.filter((r) => RISKS[r].from <= this.reach && this.hearts > RISKS[r].hearts && !(r === 'loan' && this.taxed) && !(r === 'boast' && (this.wave + 1 >= this.def.waves || (this.def.id > 0 && this.def.id < 6))) && !(r === 'stake' && !this.bays.some((s) => s && s.tier < this.maxTier)));
    return ok.length ? rng.pick(ok) : null;
  }

  /** 停下来等玩家拿主意 */
  get halted() {
    return this.phase === 'perk' || this.phase === 'gift' || this.phase === 'down';
  }

  /** 下一波（营业时是这一波）是不是中场大考：每位都要得多，撑过去厂家就来升级 */
  get rushNext(): boolean {
    return isTest(this.def, this.phase === 'wave' ? this.wave : this.wave + 1);
  }

  /** 厂家在第几波后来升级：一关一次，正好过半，刚熬过中场大考；无尽每八波一次 */
  giftDue(w = this.wave): boolean {
    return this.endless ? w % 8 === 5 : w === giftWave(this.def);
  }

  /** 点一件货架，白升一级 */
  gift(bay: number): boolean {
    const s = this.bays[bay];
    if (this.phase !== 'gift' || !s || s.tier >= this.maxTier) return false;
    this.lift(bay);
    this.phase = 'ready';
    this.rest = RULES.rest;
    this.restT = 0;
    this.marked = true;
    this.flush();
    return true;
  }

  /** 口碑掉光时求一次情：店里的人回头再逛一圈，全店大促一场，这一局最多一颗星 */
  plead(): boolean {
    if (this.phase !== 'down') return false;
    this.pleaded = true;
    this.hearts = RULES.plea;
    // 街坊把人劝回店里再逛一圈，顺手帮忙放一场大促
    for (const g of this.guests) g.dist = Math.min(g.dist, this.length * RULES.pleaBack);
    this.feverT = RULES.pleaSale;
    this.shoutT = 0;
    this.events.push({ kind: 'fever' });
    this.phase = 'wave';
    return true;
  }

  giveUp() {
    if (this.phase !== 'down') return;
    this.phase = 'lost';
    this.events.push({ kind: 'lost' });
  }

  get over() {
    return this.phase === 'won' || this.phase === 'lost';
  }

  /** 星星：最多掉一点口碑三颗，剩六成以上两颗，撑过去就有一颗 */
  get stars(): number {
    if (this.phase !== 'won') return 0;
    if (this.pleaded) return 1;
    return this.hearts >= this.heartsMax - 1 ? 3 : this.hearts >= this.heartsMax * 0.6 ? 2 : 1;
  }

  drain(): BattleEvent[] {
    const e = this.events;
    this.events = [];
    return e;
  }

  // ---------- 时间往前走 ----------

  update(dt: number) {
    if (this.over || this.halted) return;
    this.t += dt;
    this.feverT = Math.max(0, this.feverT - dt);
    this.shoutT = Math.max(0, this.shoutT - dt);
    this.burstT = Math.max(0, this.burstT - dt);
    this.rushT = Math.max(0, this.rushT - dt);
    this.dashT = Math.max(0, this.dashT - dt);
    this.sweepT = Math.max(0, this.sweepT - dt);
    if (this.sweepT === 0) this.sweeps = 0;
    this.streakT = Math.max(0, this.streakT - dt);
    if (this.streakT === 0) this.streak = 0;
    this.tips = this.tips.filter((p) => {
      if ((p.t += dt) < RULES.tipLife) return true;
      // 没空扫的，店员帮着收一半
      const coins = Math.max(1, Math.round(p.coins * RULES.tipLate));
      this.coins += coins;
      this.events.push({ kind: 'drop', x: p.x, y: p.y, coins });
      return false;
    });
    this.hang(dt);
    if (this.phase === 'ready') {
      // 手慢的不用赶：还有活就停在最后一秒多等着，想快的自己点开门
      const wait = this.wave > 0 && this.rest <= RULES.hold && this.restT < RULES.holdMax && this.todo;
      // 没事可做就早点开门
      if (!wait) this.rest -= this.wave > 0 && !this.todo ? dt * 2 : dt;
      this.restT += dt;
      if (this.rest <= 0) {
        this.startWave();
        // 趁这一波还没走时间就存：接回来是从头打
        this.flush();
      }
    }
    if (this.phase === 'wave') {
      this.waveT += dt;
      this.spawnT += dt;
      while (this.queue.length && this.queue[0].at <= this.spawnT) {
        const q = this.queue.shift()!;
        this.enter(q.kind, q.extra);
      }
    }
    this.walk(dt);
    this.serve(dt);
    this.crowd(dt);
    this.fly(dt);
    this.settle();
    this.stir(dt);
    this.loaf(dt);
    this.flush();
  }

  /** 该动没动，各闲了几秒 */
  private loaf(dt: number) {
    const crowd = this.phase === 'wave' && this.guests.some((g) => g.want > 0 && g.dist > 0.8);
    if (this.fever < this.feverNeed) this.saleIdle = 0;
    else if (crowd) this.saleIdle += dt;
    if (!crowd || this.shoutT > 0 || !this.bays.some(Boolean)) return;
    this.shoutIdle += dt;
    this.quietShout += dt;
    if (!this.tipped && this.quietShout >= RULES.tipAfter) this.tipped = this.tipOn = true;
  }

  /** 冷场太久，厂家送来一箱快递，等玩家点开；到时间没拆就收走，给一半的钱 */
  private stir(dt: number) {
    this.quiet += dt;
    const p = this.parcel;
    if (p) {
      if ((p.t -= dt) > 0) return;
      this.parcel = null;
      const coins = Math.round(this.parcelCoins / 2);
      this.coins += coins;
      this.events.push({ kind: 'drop', x: p.x, y: p.y, coins });
      return;
    }
    // 头三关不来快递：一关只添一样
    // 摊开了送：前半场最多两箱，压轴那一波留一箱。越往后空档越长，别一开头就送完
    const most = this.endless ? 1 + this.wave / 4 : this.wave === this.def.waves ? RULES.parcels : this.wave > this.def.waves / 2 ? RULES.parcels - 1 : RULES.parcels - 2;
    if (this.phase !== 'wave' || (this.def.id > 0 && this.def.id < RULES.parcelFrom) || this.parcels.sent >= most || this.quiet < (this.bays.some((_, i) => this.twins(i).length > 0) ? RULES.lullBusy : RULES.lull)) return;
    const spots = nooks(this.def.map);
    const { x, y } = spots[this.parcels.sent % spots.length];
    this.parcel = { x, y, t: RULES.parcelLife };
    this.parcels.sent++;
    this.quiet = 0;
    this.events.push({ kind: 'parcel', x, y });
  }

  /** 街坊小单：隔一阵来一张，限时做，过时不候。第一关没有 */
  private hang(dt: number) {
    if (this.phase !== 'wave' || !this.orders) return;
    if (this.order) {
      if ((this.order.t -= dt) <= 0) {
        this.unhang(RULES.orderMiss);
        this.missed = true;
      }
      return;
    }
    // 快没人了就不挂，等下一波
    if ((this.orderT -= dt) > 0 || this.queue.length + this.guests.length < 3) return;
    this.order = drawOrder(this.jobs, this.nextId++, {
      wave: this.wave, crowd: this.queue.length + this.guests.length, last: this.lastOrder,
      merge: this.bays.some((_, i) => this.twins(i).length > 0) || this.offers.some((o) => this.priceOf(o) <= this.coins && this.bays.some((s) => s?.kind === o.kind && s.tier === o.tier)),
      easy: this.missed,
      gold: this.bays.some((s, i) => !!s && s.tier >= 2 && this.twins(i).length > 0),
    });
    this.missed = false;
  }

  private unhang(wait: number) {
    this.lastOrder = this.order?.kind ?? null;
    this.order = null;
    this.orderT = wait;
  }

  private startWave() {
    this.wave++;
    this.phase = 'wave';
    this.marked = true;
    this.waveT = 0;
    this.spawnT = 0;
    this.queue = [];
    this.waveLeaks = 0;
    let at = 0;
    let boss = false;
    const wave = waveOf(this.def, this.seed, this.wave);
    this.even = evenOf(this.def, wave, this.wave);
    for (const g of wave) {
      at += g.wait;
      for (let i = 0; i < g.n; i++) {
        this.queue.push({ at, kind: g.kind });
        at += g.gap;
      }
      if (g.kind === 'boss') boss = true;
    }
    if (this.boast) {
      this.boast = false;
      this.queue.push({ at: at + 0.5, kind: 'boss', extra: true });
      boss = true;
    }
    this.queue.sort((a, b) => a.at - b.at);
    this.events.push({ kind: 'wave', n: this.wave, boss, rush: isTest(this.def, this.wave) });
  }

  private enter(kind: GuestKind, extra = false) {
    const d = GUESTS[kind];
    const base = demandOf(this.def, this.wave) * this.even;
    // 放出话去请来的老板比平常的难缠一点；撞上中场大考就不再往上加，不然是个坑
    const full = base * d.hp * (extra ? RULES.boast / (isTest(this.def, this.wave) ? this.def.test : 1) : kind === 'boss' ? this.def.boss : shareOf(this.def, kind));
    const at = along(this.def.map.path, 0, { x: 0, y: 0, face: 0 });
    this.guests.push({
      id: this.nextId++, kind, want: full, full, dist: 0, x: at.x, y: at.y, face: at.face,
      armor: base * (this.def.twist === 'picky' && kind !== 'boss' ? Math.max(0.07, d.armor * 1.2) : d.armor) * 0.5, speed: d.speed * (this.def.twist === 'hasty' ? 1.25 : 1), slow: 0, slowT: 0, taste: 0,
      coins: d.coins * shareOf(this.def, kind) * this.wage, trick: kind === 'boss' ? 4 : 1.5, bump: 0, stop: 0, extra,
    });
    if (kind === 'boss') this.events.push({ kind: 'boss', who: this.def.theme });
  }

  private walk(dt: number) {
    const stars = this.guests.filter((g) => g.kind === 'star');
    for (const g of this.guests) {
      g.slowT = Math.max(0, g.slowT - dt);
      if (g.slowT === 0) g.slow = 0;
      g.bump = Math.max(0, g.bump - dt * 5);
      g.stop = Math.max(0, g.stop - dt);
      if (g.thaw) g.thaw = Math.max(0, g.thaw - dt);
      if (g.heard) g.heard = Math.max(0, g.heard - dt);
      let v = g.stop > 0 ? 0 : g.speed * (1 - g.slow);
      if (g.kind !== 'star' && stars.some((s) => Math.hypot(s.x - g.x, s.y - g.y) < 2.4)) v *= 1.4;
      g.dist += v * dt;
      along(this.def.map.path, g.dist, g);
      if (g.kind === 'boss') {
        if ((g.trick -= dt) <= 0) this.trick(g);
      } else if (g.kind === 'naughty' && (g.trick -= dt) <= 0) {
        const near = this.round(g).sort((a, b) => a.d - b.d)[0];
        if (near) {
          this.bays[near.i]!.stun = RULES.stun;
          g.trick = 5;
          this.events.push({ kind: 'stun', bay: near.i });
        }
      }
    }
  }

  /** 这位身边伸手够得着的货架（没被弄乱的） */
  private round(g: Guest) {
    return this.bays.flatMap((s, i) => {
      const c = bayCenter(this.def.map.bays[i]);
      const d = Math.hypot(c.x - g.x, c.y - g.y);
      return s && s.stun <= 0 && d < 1.9 ? [{ i, d }] : [];
    });
  }

  /** 老板使自己那一招。包工头不看钟点：买满一截才喊人，见 pay */
  private trick(g: Guest) {
    const who = this.def.theme;
    const { x, y } = g;
    if (who === 'corner') {
      const top = this.round(g).sort((a, b) => this.dps(b.i) - this.dps(a.i))[0];
      if (!top) return;
      this.bays[top.i]!.stun = RULES.seal;
      this.events.push({ kind: 'trick', who, x, y, bay: top.i }, { kind: 'stun', bay: top.i });
    } else if (who === 'fresh') {
      // 这几秒吃得最多的那一种，接下来几秒腻了
      const [top] = (Object.entries(g.ate ?? {}) as [KindId, number][]).sort((a, b) => b[1] - a[1]);
      g.ate = {};
      g.bored = top?.[0] ?? null;
      if (g.bored) this.events.push({ kind: 'trick', who, x, y, shelf: g.bored });
    } else if (who === 'flagship') {
      const coins = Math.floor(this.coins * RULES.skim);
      if (coins >= 5) {
        this.coins -= coins;
        g.held = (g.held ?? 0) + coins;
        this.events.push({ kind: 'trick', who, x, y, coins });
      }
    }
    g.trick = RULES.trick;
  }

  /** 这一波一位街坊付多少 */
  private get wage() {
    return (RULES.pay + this.wave * RULES.payGrow) * (this.def.pay ?? 1);
  }

  /** 包工头喊来工友：就跟在他身后，要得不多，走得和街坊一样快 */
  private mates(g: Guest, n: number) {
    const d = GUESTS.normal;
    const want = demandOf(this.def, this.wave) * this.even * RULES.mateWant;
    for (let i = 0; i < n; i++) {
      const dist = Math.max(0, g.dist - 0.7 * (i + 1));
      const at = along(this.def.map.path, dist, { x: 0, y: 0, face: 0 });
      this.guests.push({
        id: this.nextId++, kind: 'normal', want, full: want, dist, x: at.x, y: at.y, face: at.face, armor: 0, speed: d.speed, slow: 0, slowT: 0, taste: 0,
        coins: d.coins * this.wage * RULES.mateWant, trick: 1.5, bump: 0, stop: 0, extra: false,
      });
    }
    this.events.push({ kind: 'trick', who: 'bulk', x: g.x, y: g.y, n });
  }

  private serve(dt: number) {
    const bays = this.def.map.bays;
    for (let i = 0; i < this.bays.length; i++) {
      const s = this.bays[i];
      if (!s) continue;
      s.hot = Math.max(0, s.hot - dt);
      if (s.stock) s.stock = Math.max(0, s.stock - dt);
      if (s.stun > 0) {
        s.stun = Math.max(0, s.stun - dt);
        continue;
      }
      s.cool -= dt;
      if (s.cool > 0) continue;
      const c = bayCenter(bays[i]);
      const range = this.rangeOf(s.kind, s.tier);
      const inside = this.guests.filter((g) => g.want > 0 && g.dist > 0.8 && Math.hypot(g.x - c.x, g.y - c.y) <= range);
      if (!inside.length) {
        s.cool = 0;
        continue;
      }
      const late = Math.max(-0.05, s.cool);
      // 先招呼走得最靠前的；大老板面子大，当他多走了一截
      const rank = (g: Guest) => g.dist + (g.kind === 'boss' ? this.length * RULES.bossFirst : 0);
      inside.sort((a, b) => rank(b) - rank(a));
      const power = this.powerOf(i);
      // 多走的零头留着，快机慢机出货一样多
      s.cool = this.paceOf(i) + late;
      s.hits++;
      if (s.kind === 'chill') {
        // 冷气一圈圈往外冒，圈里的人都慢下来
        const slow = Math.min(0.55, 0.2 + 0.03 * s.tier + (s.tier >= 3 ? 0.08 : 0));
        for (const g of inside) {
          const hold = g.kind === 'boss' ? 0.5 : 1;
          if (slow * hold >= g.slow) {
            g.slow = slow * hold;
            g.slowT = 1.7;
          }
          this.take(g, power, s, false);
        }
        this.events.push({ kind: 'pulse', bay: i, range });
        if (s.sig && s.hits % 3 === 0) {
          for (const g of inside) if (!g.thaw) {
            g.stop = Math.max(g.stop, g.kind === 'boss' ? 0.6 : 1.4);
            g.thaw = g.stop + RULES.thaw;
          }
          this.events.push({ kind: 'freeze', bay: i, range });
        }
        continue;
      }
      let targets = [inside[0]];
      if (s.kind === 'drink') {
        // 已经在路上的货够他买了，就招呼下一位
        const n = 1 + (s.tier >= 3 ? 1 : 0) + this.has('drink') + (s.sig ? 4 : 0);
        targets = inside.slice(0, n);
      } else if (s.kind === 'bulk') {
        targets = [inside.reduce((a, b) => (b.want > a.want ? b : a))];
      }
      const odds = (s.kind === 'snack' ? (s.tier >= 3 ? 0.28 : 0.16) : 0) + 0.1 * this.has('crit');
      for (const g of targets) {
        const crit = this.rng.next() < odds;
        const far = Math.hypot(g.x - c.x, g.y - c.y);
        this.shots.push({
          id: this.nextId++, kind: s.kind, tier: s.tier, from: { x: c.x, y: c.y }, target: g.id, to: { x: g.x, y: g.y }, t: 0,
          time: (s.kind === 'bulk' ? 0.42 : s.kind === 'promo' ? 0.36 : 0.2) + far * 0.03,
          power: power * (crit ? (s.kind === 'snack' && this.has('snack') ? 4.5 : RULES.crit) : 1), crit,
          bounce: s.kind === 'ice' ? (s.sig ? 8 : 2 + (s.tier >= 3 ? 2 : 0) + PERK.ice * this.has('ice')) : 0, seen: [g.id], shelf: s.id, sig: s.sig,
        });
      }
      this.events.push({ kind: 'shot', bay: i, shelf: s.kind });
      if (s.kind === 'daily') {
        const each = s.tier >= 3 ? 6 : 7;
        if (s.hits % each === 0) {
          const coins = Math.round((s.tier >= 3 ? s.tier * 3 : 3) * (this.has('daily') ? 2 : 1) * (s.sig ? 3 : 1));
          this.coins += coins;
          this.events.push({ kind: 'tip', bay: i, coins });
        }
      }
    }
  }

  /** 抢购圈里的人一直在买 */
  private crowd(dt: number) {
    this.zones = this.zones.filter((z) => {
      const s = this.bays.find((q) => q?.id === z.shelf) ?? null;
      for (const g of this.guests) if (g.want > 0 && Math.hypot(g.x - z.x, g.y - z.y) <= z.r) this.take(g, z.power * dt, s, false, 1, true);
      return (z.t -= dt) > 0;
    });
  }

  private fly(dt: number) {
    const more: Shot[] = [];
    this.shots = this.shots.filter((b) => {
      b.t += dt;
      const g = this.guests.find((q) => q.id === b.target);
      if (g) b.to = { x: g.x, y: g.y };
      if (b.t < b.time) return true;
      const s = this.bays.find((q) => q?.id === b.shelf) ?? null;
      const splash = b.kind === 'promo' ? (1.05 + (b.tier >= 3 ? 0.35 : 0)) * (this.has('promo') ? 1.6 : 1) : 0;
      if (splash) {
        for (const q of this.guests) if (q.want > 0 && Math.hypot(q.x - b.to.x, q.y - b.to.y) <= splash) this.take(q, b.power, s, b.crit);
        if (b.sig) {
          this.zones.push({ id: this.nextId++, x: b.to.x, y: b.to.y, r: splash * 0.95, t: RULES.zoneTime, power: b.power * 0.3, shelf: b.shelf });
          if (this.zones.length > 14) this.zones.shift();
          this.events.push({ kind: 'zone', x: b.to.x, y: b.to.y, r: splash * 0.95 });
        }
      } else if (g && g.want > 0) {
        const over = b.power - g.want;
        this.take(g, b.power, s, b.crit, b.tier);
        if (b.sig) this.spread(b, g, s, over, more);
      }
      this.events.push({ kind: 'hit', x: b.to.x, y: b.to.y, shelf: b.kind, power: b.power, crit: b.crit, splash });
      if (b.bounce > 0) {
        const far = (q: Guest) => Math.hypot(q.x - b.to.x, q.y - b.to.y);
        const round = this.guests.filter((q) => q.want > 0 && q.id !== b.target && far(q) < 2.6).sort((p, q) => far(p) - far(q));
        // 冰淇淋车：没接过的先传，传完一圈再传回来，越传越多；身边没别人就回头再塞给他
        const next = round.find((q) => !b.seen.includes(q.id)) ?? (b.sig ? round[0] ?? (g && g.want > 0 ? g : undefined) : undefined);
        const back = next && next.id === b.target;
        if (next) more.push({ ...b, id: this.nextId++, from: back ? b.from : b.to, target: next.id, to: { x: next.x, y: next.y }, t: 0, time: back ? 0.3 : 0.16, power: b.power * (b.sig ? 1.03 : 0.85), bounce: b.bounce - (back ? 2 : 1), seen: [...b.seen, next.id] });
      }
      return false;
    });
    this.shots.push(...more);
  }

  /** 招牌货架命中以后各自的花样 */
  private spread(b: Shot, g: Guest, s: Shelf | null, over: number, more: Shot[]) {
    if (b.kind === 'snack' && b.crit) {
      for (const q of this.guests) if (q !== g && q.want > 0 && Math.hypot(q.x - g.x, q.y - g.y) < 1.6) this.take(q, b.power * 0.5, s, false);
      this.events.push({ kind: 'pop', x: g.x, y: g.y, r: 1.6 });
    } else if (b.kind === 'bulk' && b.seen.length < 5) {
      const q = this.guests.filter((x) => x.want > 0 && !b.seen.includes(x.id) && Math.hypot(x.x - g.x, x.y - g.y) < 3).sort((x, y) => y.dist - x.dist)[0];
      if (q) more.push({ ...b, id: this.nextId++, from: b.to, target: q.id, to: { x: q.x, y: q.y }, t: 0, time: 0.18, power: Math.max(over, b.power * 0.4), seen: [...b.seen, q.id] });
    } else if (b.kind === 'fresh') {
      for (const q of this.guests) if (q !== g && q.want > 0 && q.taste < g.taste && Math.hypot(q.x - g.x, q.y - g.y) < 1.6) q.taste = Math.min(g.taste, q.taste + 1);
    }
  }

  /** 顾客收下一份货；trickle 是抢购圈里细水长流的，不按件挑剔 */
  private take(g: Guest, power: number, s: Shelf | null, crit: boolean, tier: Tier = 1, trickle = false) {
    if (g.want <= 0) return;
    let p = power;
    if (s?.kind === 'fresh') {
      const max = (tier >= 3 ? 14 : 9) * (this.has('fresh') ? 2 : 1);
      p *= 1 + 0.135 * g.taste;
      g.taste = Math.min(max, g.taste + 1);
    }
    if (s?.kind === 'bulk' && (g.kind === 'cart' || g.kind === 'boss')) p *= tier >= 3 ? 1.16 : 1.1;
    if ((g.kind === 'cart' || g.kind === 'boss') && this.has('bigfish')) p *= 1 + PERK.bigfish * this.has('bigfish');
    if (g.slowT > 0 && this.has('chill')) p *= 1 + PERK.chill;
    if (g.kind === 'boss' && this.feverT > 0) p *= RULES.feverBoss;
    if (this.has('last') && g.dist > this.length * 0.7) p *= PERK.last;
    // 冷气是冲着人去的，挑剔客也只能少挑一半
    p = trickle ? (g.armor > 0 ? p * 0.7 : p) : Math.max(p * 0.2, p - (s?.kind === 'chill' ? g.armor * 0.5 : g.armor));
    // 美食评委吃腻了这一种，只肯少买
    if (s && g.bored === s.kind) p *= RULES.bored;
    const real = Math.min(p, g.want);
    if (s && g.kind === 'boss' && this.def.theme === 'fresh') g.ate = { ...g.ate, [s.kind]: (g.ate?.[s.kind] ?? 0) + real };
    g.want -= p;
    if (!trickle) g.bump = crit ? 1 : Math.max(g.bump, 0.5);
    if (s) {
      s.sold += real;
      this.sold[s.kind] = (this.sold[s.kind] ?? 0) + real;
    }
  }

  private settle() {
    const word = this.has('word');
    const stay: Guest[] = [];
    const gone: Guest[] = [];
    for (const g of this.guests) {
      if (g.want <= 0) {
        const whole = Math.max(1, Math.round(g.coins));
        // 大股东抽走的，连本带利还回来
        const coins = Math.max(0, whole - (g.given ?? 0)) + Math.round(Math.min((g.held ?? 0) * RULES.skimBack, (g.held ?? 0) + RULES.skimMost));
        this.coins += coins;
        this.served++;
        if (g.kind === 'boss') {
          // 最后一口买得再多，该付的定金、该夸的那一句也不少
          this.pay(g, RULES.parts - 1);
          this.stats.bosses++;
        }
        if (g.kind === 'boss' || g.kind === 'cart') this.quiet = 0;
        if (g.extra) this.again = 2;
        // 大促里攒得慢；有“大促加时”就照样攒
        this.charge(GUESTS[g.kind].coins * (this.feverT > 0 && !this.has('fever') ? 0.3 : 1));
        this.events.push({ kind: 'paid', x: g.x, y: g.y, coins, guest: g.kind });
        this.drop(g, whole * RULES.tipShare, g.kind === 'boss' ? 8 : g.kind === 'cart' ? 3 : 1);
        this.streak++;
        this.streakT = RULES.streakGap;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        const step = (STREAKS as readonly number[]).indexOf(this.streak);
        const prize = step >= 0 ? 4 + step * 4 + this.wave : 0;
        this.coins += prize;
        this.events.push({ kind: 'streak', x: g.x, y: g.y, n: this.streak, coins: prize });
        this.progress('serve');
        this.progress('streak', this.streak);
        for (const q of this.guests) if (q.kind === 'boss' && q !== g && q.want > 0 && (q.lured ?? 0) < RULES.lureMax && Math.hypot(q.x - g.x, q.y - g.y) < RULES.lureReach) {
          q.lured = (q.lured ?? 0) + RULES.lure;
          q.want -= q.full * RULES.lure;
          this.events.push({ kind: 'lure', x: q.x, y: q.y });
        }
        if (word) for (const q of this.guests) if (q !== g && q.want > 0 && Math.hypot(q.x - g.x, q.y - g.y) < 1.5) q.want -= g.full * PERK.word * word;
        continue;
      }
      if (g.kind !== 'boss') {
        const parts = g.kind === 'cart' ? RULES.cartParts : RULES.payParts;
        const due = Math.floor(g.coins * Math.floor((1 - g.want / g.full) * parts) / parts) - (g.given ?? 0);
        if (due > 0) {
          g.given = (g.given ?? 0) + due;
          this.coins += due;
          this.events.push({ kind: 'half', x: g.x, y: g.y, coins: due });
        }
      }
      if (g.kind === 'cart' && !g.part && g.want < g.full / 2) {
        g.part = 1;
        this.drop(g, g.coins * RULES.partShare, 2);
      }
      if (g.kind === 'boss') {
        this.pay(g, Math.floor((1 - g.want / g.full) * RULES.parts));
      }
      if (g.dist >= this.length) {
        const hearts = GUESTS[g.kind].hearts;
        this.hearts = Math.max(0, this.hearts - hearts);
        this.leaks[g.kind] = (this.leaks[g.kind] ?? 0) + 1;
        this.lastLeak = { kind: g.kind, short: g.want / g.full, ...(g.bored ? { bored: g.bored } : {}) };
        this.waveLeaks++;
        gone.push(g);
        this.events.push({ kind: 'leak', x: g.x, y: g.y, hearts, guest: g.kind });
        continue;
      }
      stay.push(g);
    }
    this.guests = stay;
    if (this.hearts <= 0) {
      // 闯关能求一次情；每日和无尽比的是波数，不给；难一档也不给
      this.phase = 'down';
      if (this.pleaded || this.endless || this.hard) this.giveUp();
      // 害得口碑掉光的那几位也算在店里，求情时一起劝回来
      else this.guests.push(...gone);
      return;
    }
    if (this.hearts <= RULES.rally && this.hearts < this.heartsMax && !this.rallied && !this.endless) {
      this.rallied = true;
      if (this.fever < this.feverNeed) {
        this.events.push({ kind: 'rally' });
        this.charge(this.feverNeed);
      }
    }
    if (this.phase === 'wave' && this.queue.length === 0 && this.guests.length === 0) this.clearWave();
  }

  /** 老板买满一截先付一笔，顺手撒几份小费 */
  private pay(g: Guest, part: number) {
    const n = part - (g.part ?? 0);
    if (n <= 0) return;
    g.part = part;
    const coins = Math.round(g.coins * RULES.partShare) * n;
    this.coins += coins;
    this.drop(g, coins * RULES.tipShare, 2 * n);
    this.events.push({ kind: 'deposit', x: g.x, y: g.y, coins, part });
    if (this.def.theme === 'bulk' && g.want > 0) this.mates(g, RULES.mates);
    // 压轴那一波的头一位老板买过六成，点名夸奖卖得最多的那件，当场升一级；一局只有这一回（无尽每位都夸）
    if (part >= 3 && part - n < 3 && (this.endless || (this.wave === this.def.waves && !this.praised))) this.praise();
  }

  private praise() {
    let top = -1;
    this.bays.forEach((s, i) => {
      if (s && s.tier < this.maxTier && (top < 0 || s.sold > this.bays[top]!.sold)) top = i;
    });
    if (top < 0) return;
    this.praised = true;
    this.events.push({ kind: 'praise', bay: top });
    this.lift(top);
  }

  /** 最小的那件在哪儿，不高于 max 级；没有是 -1 */
  private lowest(max: number): number {
    let low = -1;
    this.bays.forEach((s, i) => {
      if (s && s.tier <= max && (low < 0 || s.tier < this.bays[low]!.tier)) low = i;
    });
    return low;
  }

  /** 店里最小的一件白升一级 */
  private treat() {
    const low = this.lowest(this.maxTier - 1);
    if (low >= 0) this.lift(low);
  }

  /** 小费撒在脚边；大客户一撒一片 */
  private drop(g: Guest, coins: number, n: number) {
    const { cols, rows } = this.def.map.board;
    for (let i = 0; i < n; i++) {
      const a = g.id + (i * 6.283) / n;
      const r = n > 1 ? 0.55 : 0;
      this.tips.push({
        id: this.nextId++, x: Math.max(0.3, Math.min(cols - 0.3, g.x + Math.cos(a) * r)), y: Math.max(-0.5, Math.min(rows - 0.3, g.y + Math.sin(a) * r)),
        coins: Math.max(1, Math.round(coins / n)), t: 0,
      });
    }
  }

  private clearWave() {
    if (this.waveLeaks === 0 && this.has('heart')) this.hearts = Math.min(this.heartsMax, this.hearts + 1);
    if (this.wave >= this.def.waves) {
      this.phase = 'won';
      this.events.push({ kind: 'won' });
      return;
    }
    const coins = this.clearBonus;
    this.coins += coins;
    this.quiet = 0;
    this.events.push({ kind: 'clear', n: this.wave, coins });
    this.shots = [];
    this.zones = [];
    if (this.perkWave(this.wave)) {
      if (!this.skip) this.again++;
      this.skip = false;
    }
    this.offer();
    this.marked = true;
  }

  /** 发三项本事。单独一套随机数：每日挑战里人人看到的都一样 */
  private deal() {
    const rng = createRng(this.luck ^ Math.imul(this.wave + this.again * 64, 0x9e3779b1) ^ 0x2545f491);
    const pool = PERK_IDS.filter((p) => {
      const d = PERKS[p];
      // 这一局没有推车客也没有老板，就不发大客户经理
      if (p === 'bigfish' && !this.def.cast.some((k) => k === 'cart' || k === 'boss')) return false;
      // 清波没赏钱的那一条规矩里，不发专加清波赏钱的本事
      if (p === 'interest' && this.def.twist === 'broke') return false;
      return (d.from ?? 0) <= this.reach && this.has(p) < d.max && (!d.kind || this.deck.includes(d.kind));
    });
    rng.shuffle(pool);
    // 没拿过的专属本事单独算机会：波数少的关来得勤，过半前大约一半人能凑成变身
    const fresh = (p: PerkId) => !!PERKS[p].kind && this.has(p) === 0;
    const tier = (p: PerkId) => Math.max(0, ...this.bays.map((s) => (s && !s.sig && s.kind === PERKS[p].kind ? s.tier : 0)));
    const mine = pool.filter(fresh);
    // 店里已经摆着的那几种优先，等级越高越先来
    const best = rng.next() < 0.6 ? mine.reduce<PerkId | undefined>((a, p) => (a && tier(a) >= tier(p) ? a : p), undefined) : mine[0];
    const own = rng.next() < Math.min(0.75, 4.5 / Math.min(12, this.def.waves)) ? best : undefined;
    const rest = pool.filter((p) => !fresh(p));
    this.choice = own ? rng.shuffle([own, ...rest.slice(0, 2)]) : rest.slice(0, 3);
    this.risk = this.riskFor();
  }
}
