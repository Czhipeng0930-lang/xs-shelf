/** 游戏里叫得到的全部音效 */
import type { KindId } from '../game/kinds';
import type { Theme } from '../game/levels';
import { FX, type Effect } from './effects';
import { engine } from './engine';

class Sfx {
  private last: Record<string, number> = {};
  private enabled = true;
  /** 每种货架递到第几下了 */
  private beats: Record<string, number> = {};

  /** 总开关：音乐音效一起管 */
  get on() {
    return this.enabled;
  }
  set on(v: boolean) {
    this.enabled = v;
    engine.setMuted(!v);
  }

  /** 在点击事件里叫，手机浏览器才放行；随便叫几次都行 */
  unlock() {
    engine.touch();
  }

  /** 离上次不到 gap 秒就不响 */
  private rare(id: string, gap: number): boolean {
    const now = engine.now;
    const t = this.last[id];
    if (t !== undefined && now >= t && now - t < gap) return false;
    this.last[id] = now;
    return true;
  }

  /** 挤在一起来的排成一串，一个个响；排太长就丢掉 */
  private line(id: string, gap: number, max: number): number | null {
    const now = engine.now;
    const at = Math.max(now, Math.min(this.last[id] ?? 0, now + max + gap));
    if (at - now > max) return null;
    this.last[id] = at + gap;
    return at - now;
  }

  private play(e: Effect, delay = 0) {
    if (this.enabled) engine.effect(e, delay);
  }

  tap() {
    this.play(FX.tap(engine.scale));
  }
  place() {
    this.play(FX.place(engine.scale));
  }
  no() {
    if (this.rare('no', 0.12)) this.play(FX.no(engine.scale));
  }
  /** big = 大老板买单 */
  coin(big = false) {
    if (big || this.rare('coin', 0.09)) this.play(FX.coin(engine.scale, big));
  }
  /** 货递到手上：很轻的一声，密了就少响几下。kind 不给就用通用的 */
  hit(heavy: boolean, kind?: KindId) {
    const id = kind ?? String(heavy);
    if (!this.rare(`hit${id}`, heavy ? 0.12 : 0.11) || !this.rare('hit', 0.045)) return;
    const beat = (this.beats[id] = (this.beats[id] ?? Math.floor(Math.random() * 32)) + 1);
    this.play(FX.hit(engine.scale, heavy, kind, Math.random(), beat));
  }
  /** 嗓子歇好了 */
  ready() {
    if (this.rare('ready', 2)) this.play(FX.ready(engine.scale));
  }
  /** 厂家快递掉下来，0.36 秒后落地 */
  parcel() {
    this.play(FX.parcel(engine.scale));
  }
  /** 拆快递 */
  unpack() {
    this.play(FX.unpack(engine.scale));
  }
  /** 白送的升级 */
  lift(level: number) {
    this.play(FX.lift(engine.scale, level));
  }
  /** 要紧的话：难的一波要来了 */
  warn() {
    if (this.rare('warn', 1.5)) this.play(FX.warn(engine.scale));
  }
  shout() {
    this.play(FX.shout(engine.scale));
  }
  /** 老板进门；who 是哪家店的那位，尾巴各不相同 */
  alarm(who?: Theme) {
    if (this.rare('alarm', 1)) this.play(FX.alarm(engine.scale, who));
  }
  /** 老板使招 */
  trick(who: Theme) {
    if (this.rare('trick', 0.4)) this.play(FX.trick(engine.scale, who));
  }
  /** 合到顶了，“顶级”的牌子盖下来；peak 是头一件璀璨 */
  top(peak = false) {
    if (this.rare('top', 0.3)) this.play(FX.top(engine.scale, peak));
  }
  /** 没守住 */
  over() {
    this.play(FX.over(engine.scale));
  }
  /** 有人空手走了 */
  lost() {
    if (this.rare('lost', 0.15)) this.play(FX.lost(engine.scale));
  }
  /** 合成到第几级，1~5 */
  upgrade(level: number) {
    this.play(FX.upgrade(engine.scale, level));
  }
  gold() {
    this.play(FX.gold(engine.scale));
  }
  star(i: number) {
    this.play(FX.star(engine.scale, i));
  }
  /** 扫到小费：n 是连着第几份，越扫音越高。一下扫到好几份就一个个响 */
  sweep(n: number) {
    const wait = this.line('sweep', 0.05, 0.3);
    if (wait !== null) this.play(FX.sweep(engine.scale, n), wait);
  }
  /** 连着招呼到第 n 位；prize = 到了有奖的一档 */
  streak(n: number, prize: boolean) {
    const wait = this.line('streak', 0.06, 0.18);
    if (wait !== null || prize) this.play(FX.streak(engine.scale, n, prize), wait ?? 0);
  }
  /** 做成一张街坊小单 */
  order() {
    this.play(FX.order(engine.scale));
  }
  /** 货架变身 */
  evolve() {
    this.play(FX.evolve(engine.scale));
  }
  /** 冰雪屋定住一圈人 */
  freeze() {
    if (this.rare('freeze', 0.4)) this.play(FX.freeze(engine.scale));
  }
  /** 接下冒险牌 */
  risk() {
    this.play(FX.risk(engine.scale));
  }
  /** 大事件来之前，音乐收到几乎没声，过 seconds 秒再回来 */
  hush(seconds: number) {
    engine.hush(seconds);
  }
  bell() {
    if (this.rare('bell', 0.3)) this.play(FX.bell(engine.scale));
  }
}

export const sfx = new Sfx();
