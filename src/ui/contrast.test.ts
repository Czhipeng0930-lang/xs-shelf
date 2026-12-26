import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** 对比度：字和底都从 style.css 里现读，改了颜色这里就会叫。小字 4.5，24px 以上或 19px 粗体 3 */
const css = readFileSync('src/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** 最外层的规则：选择器 → 声明。媒体查询、动画里的不算 */
const rules: { sel: string; body: Record<string, string> }[] = [];
for (let i = 0, from = 0, depth = 0, open = 0; i < css.length; i++) {
  if (css[i] === '{' && depth++ === 0) open = i;
  if (css[i] !== '}' || --depth > 0) continue;
  const head = css.slice(from, open).trim();
  from = i + 1;
  if (head.startsWith('@')) continue;
  const body: Record<string, string> = {};
  for (const line of css.slice(open + 1, i).split(';')) {
    const at = line.indexOf(':');
    if (at > 0) body[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  for (const sel of head.split(',')) rules.push({ sel: sel.trim().replace(/\s+/g, ' '), body });
}
const get = (sel: string, prop: string) => {
  const hit = rules.filter((r) => r.sel === sel && r.body[prop]).at(-1);
  if (!hit) throw new Error(`style.css 里没有 ${sel} 的 ${prop}`);
  return hit.body[prop];
};

type Rgb = [number, number, number];
const solid = (v: string): string => v.replace(/var\((--[\w-]+)\)/g, (_, n) => solid(get(':root', n)));
/** 一个值里的所有颜色；渐变每一站都要过。半透明的叠在 under 上算 */
function colors(value: string, under: Rgb = [255, 255, 255]): Rgb[] {
  return [...solid(value).matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\(([^)]+)\)/gi)].map((m) => {
    if (m[1]) {
      const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
      return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
    }
    const [r, g, b, a = 1] = m[2].split(',').map(Number);
    return [r, g, b].map((c, i) => c * a + under[i] * (1 - a)) as Rgb;
  });
}
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: Rgb, b: Rgb) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const worst = (fg: string, bg: string) => Math.min(...colors(fg).flatMap((f) => colors(bg).map((g) => ratio(f, g))));

const ink = 'var(--ink)';
const cream = 'var(--cream)';
/** 字的颜色写在哪、垫在什么上面；第三项是“够大”，只要 3 */
const PAIRS: [string, string, boolean?][] = [
  // 叫下一波：白字、奖金、底下露出来的深绿
  ['.btn.go|color', '.call u|background'], ['.call small|color', '.call u|background'],
  ['.btn.go|color', '.btn.call:not(.wait)|background'], ['.call small|color', '.btn.call:not(.wait)|background'],
  ['.btn.go|color', '.btn.go|background'], ['.btn.call.wait|color', '.btn.call.wait|background'],
  // 大促三种样子
  ['.sale|color', '.sale|background'], ['.sale|color', '.sale u|background'], ['.sale.live|color', '.sale.live|background'], ['.sale.live|color', '.sale.live u|background'],
  // 顶上
  ['.voice.on|color', '.voice.on u|background'], [ink, '.voice|background'], [ink, '.voice u|background'], ['.fast.on|color', '.fast.on|background'], [ink, '.fast|background'],
  ['.order|color', '.order u|background'], ['.order em|color', '.order em|background'], [ink, '.fast.ask|background'],
  // 卡片
  ['.card > i|color', '.card|background'], ['.card > i|color', '.card.must|background'], ['.card > i|color', '.card.tier2:not(.off):not(.must)|background'],
  ['.card.off b|color', '.card.off|background'], ['.card.off > i|color', '.card.off|background'], ['.card.off b|color', '.card.dice|background'], ['.card.off > i|color', '.card.dice|background'], ['.card em|color', '.card small|background'],
  // 弹窗里的灰字
  ['.sheet p|color', cream], ['.sheet h2 small|color', cream], ['.promos i|color', '.promos button|background'], ['.promos i|color', '.promos button.sig|background'], ['.newcomer span|color', '.newcomer|background'], ['.newcomer.n-boss span|color', '.newcomer.n-boss|background'],
  ['.boons span:last-child|color', '.boons button|background'], ['.gap b|color', '.gap|background'], ['.gap small|color', '.gap|background'], [ink, '.why|background'], ['.facts > div|color', '.facts > div|background'], ['.giftbar|color', '.giftbar|background'], ['.sheet .ahead|color', '.sheet .ahead|background'], ['.claim.undo|color', '.claim.undo|background'], ['.more-tip|color', cream], ['.sheet p.first|color', '.sheet p.first|background'], [ink, '.near.swap-row|background'],
  // 冒险牌
  ['.risk|color', '.risk|background'], ['.risk b|color', '.risk|background'], ['.risk small|color', '.risk|background'], ['.risk|color', '.risk:disabled|background'], ['.risk small|color', '.risk:disabled|background'], ['.risk u|color', '.risk .get|background'], ['.risk u|color', '.risk .pay|background'],
  // 每日成绩单、连输的照顾
  ['.daily header|color', '.daily|background'], ['.daily h2 strong|color', '.daily|background', true], ['.tally|color', '.daily|background'], ['.sheet .daily p|color', '.daily|background'],
  // 首页
  ['.hint-line|color', cream], ['.near em|color', '.near|background'], ['.near em|color', '.near.ready|background'], ['.meter i|color', '.meter|background'], ['.meter i|color', '.meter u|background'], ['.modes span|color', '.modes button|background'], ['.modes .lock b|color', '.modes .lock|background'], ['.modes span|color', '.modes .lock|background'],
  ['.st|color', '.st1|background', true], ['.st|color', '.st2|background', true], ['.st|color', '.st3|background', true], ['.st|color', '.st4|background', true],
  // 难一档、新东西、图鉴三页
  ['.wave .rule|color', '.wave.hard|background'], ['.twist b|color', '.sheet .twist|background'], ['.newcomer.n-hard b|color', '.newcomer.n-hard|background'], ['.newcomer.n-hard span|color', '.newcomer.n-hard|background'], ['.newcomer.n-boss .how|color', '.newcomer.n-boss|background'], ['.newcomer .how|color', '.newcomer|background'], ['.newcomer span|color', '.newcomer.n-gem|background'],
  ['.grade b i|color', '.grade button|background'], ['.grade .hard.on b|color', '.grade .hard.on|background'], ['.road|color', cream], ['.again-hard b|color', '.again-hard|background'], ['.crown-moment span|color', cream],
  ['.stand|color', '.stand|background'], ['.sheet .daily .line|color', '.daily|background'], ['.daily footer|color', '.daily|background'],
  ['.cards-dex > div|color', '.cards-dex > div|background'], ['.cards-dex em|color', '.cards-dex > div|background'], ['.cards-dex > .dark b|color', '.cards-dex > .dark|background'],
  // 货架、图鉴
  ['.pick > span:last-child|color', '.kinds > div|background'], ['.pick > span:last-child|color', '.kinds > .on|background'], ['.pick > span:last-child|color', '.kinds > .lock|background'], ['.what|color', '.dex > div|background'], ['.what em|color', '.dex > div|background'],
];
const value = (spec: string) => (spec.includes('|') ? get(...(spec.split('|') as [string, string])) : spec);

describe('对比度', () => {
  it.each(PAIRS)('%s 压在 %s 上看得清', (fg, bg, big) => {
    expect(worst(value(fg), value(bg))).toBeGreaterThanOrEqual(big ? 3 : 4.5);
  });

  it('字和底写在同一条规则里的，全部过线', () => {
    const bad = rules
      .filter((r) => r.body.color && r.body.background && r.body.background !== 'none' && colors(r.body.background).length)
      .map((r) => [r.sel, worst(r.body.color, r.body.background)] as const)
      .filter(([sel, v]) => v < (sel.startsWith('.st') ? 3 : 4.5));
    expect(bad).toEqual([]);
  });

  it('字都不小于 12 像素', () => {
    const small = [...css.matchAll(/font-size:\s*([\d.]+)px/g)].map((m) => Number(m[1])).filter((n) => n < 12);
    expect(small).toEqual([]);
  });

  it('×2 按钮看着小，按着至少 48×48，也不出屏幕', () => {
    const px = (v: string) => v.split(/\s+/).map((x) => parseFloat(x));
    const [y, x] = px(get('.fast::before', 'inset'));
    const edge = parseFloat(get('.fast', 'border'));
    const w = parseFloat(get('.fast', 'width')) - edge * 2 - x * 2;
    const h = parseFloat(get('.fast', 'height')) - edge * 2 - y * 2;
    expect(Math.min(w, h)).toBeGreaterThanOrEqual(48);
    // 右边离屏幕 8 像素，多出去的不能比这还多
    expect(-x - edge).toBeLessThanOrEqual(8);
  });
});
