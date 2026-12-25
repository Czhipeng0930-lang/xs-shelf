import * as THREE from 'three';
import type { KindId } from '../game/kinds';
import { setWhite, type Uv } from './geo';
import { TONES } from './tones';

export const FONT = '"PingFang SC","HarmonyOS Sans SC","MiSans","Noto Sans SC","Noto Sans CJK SC","Microsoft YaHei","WenQuanYi Zen Hei",sans-serif';
const SIZE = 2048;

type Icon = 'chip' | 'leaf' | 'ring' | 'star' | 'round' | 'bowl' | 'drop';
interface Label {
  t: string;
  bg: string;
  ac: string;
  ink?: string;
  ic: Icon;
  icc: string;
  st: 0 | 1 | 2;
}

/** 商品标签都是自己画的虚构品名 */
export const LABELS = {
  chips1: { t: '薯片', bg: '#f6b21c', ac: '#e4572e', ic: 'chip', icc: '#ffe08a', st: 0 },
  chips2: { t: '海苔脆', bg: '#2f9e5b', ac: '#d9f0c0', ic: 'leaf', icc: '#1c6a4a', st: 0 },
  chips3: { t: '虾条', bg: '#e23d3d', ac: '#ffd166', ic: 'chip', icc: '#ff8a4c', st: 0 },
  chips4: { t: '紫薯片', bg: '#7a4fc0', ac: '#f0d6ff', ic: 'chip', icc: '#a26be0', st: 0 },
  box1: { t: '麦片', bg: '#ffe39a', ac: '#f08a24', ink: '#8a3b12', ic: 'bowl', icc: '#ffffff', st: 1 },
  box2: { t: '曲奇', bg: '#2467b5', ac: '#8fd0f5', ic: 'ring', icc: '#c98a4b', st: 0 },
  box3: { t: '可可', bg: '#5b3021', ac: '#e9b872', ic: 'star', icc: '#5b3021', st: 0 },
  box4: { t: '草莓派', bg: '#ef6f8e', ac: '#ffe1ea', ic: 'round', icc: '#e23d3d', st: 0 },
  juice: { t: '橙汁', bg: '#ff9a1f', ac: '#fff1cf', ic: 'round', icc: '#ff7a00', st: 0 },
  tea: { t: '绿茶', bg: '#2f8f4e', ac: '#e6f7c8', ic: 'leaf', icc: '#2f8f4e', st: 0 },
  grape: { t: '葡萄汁', bg: '#7b3fb5', ac: '#f0dcff', ic: 'round', icc: '#7b3fb5', st: 0 },
  soda: { t: '气泡水', bg: '#1f9bd6', ac: '#e3f8ff', ic: 'ring', icc: '#1f9bd6', st: 0 },
  can1: { t: '汽水', bg: '#d92f38', ac: '#ffffff', ic: 'star', icc: '#d92f38', st: 0 },
  can2: { t: '甜玉米', bg: '#f4c430', ac: '#3e8948', ink: '#5b3a00', ic: 'leaf', icc: '#ffe680', st: 1 },
  can3: { t: '麦芽汁', bg: '#187a5b', ac: '#dcb879', ic: 'leaf', icc: '#fff5d6', st: 2 },
  milk1: { t: '鲜奶', bg: '#ffffff', ac: '#3b8ede', ink: '#2467b5', ic: 'drop', icc: '#ffffff', st: 1 },
  milk2: { t: '酸奶', bg: '#fff3ee', ac: '#f28aa5', ink: '#c93f68', ic: 'round', icc: '#ffffff', st: 1 },
  cup1: { t: '牛肉面', bg: '#e8402f', ac: '#ffd166', ic: 'bowl', icc: '#b3261a', st: 0 },
  cup2: { t: '海鲜面', bg: '#1f77c4', ac: '#d9f1ff', ic: 'bowl', icc: '#1f77c4', st: 0 },
  jam: { t: '果酱', bg: '#fff3e2', ac: '#e23d3d', ink: '#b3261a', ic: 'round', icc: '#ffffff', st: 1 },
  nut: { t: '花生酱', bg: '#fff0cf', ac: '#c98a4b', ink: '#7a4312', ic: 'round', icc: '#ffffff', st: 1 },
  det1: { t: '洗衣液', bg: '#2b7fd8', ac: '#bfe6ff', ic: 'drop', icc: '#2b7fd8', st: 0 },
  det2: { t: '柔顺剂', bg: '#ff7fa8', ac: '#ffe3ee', ic: 'star', icc: '#ff7fa8', st: 0 },
  det3: { t: '洗洁精', bg: '#35b26a', ac: '#e9ffd2', ic: 'leaf', icc: '#35b26a', st: 0 },
  tis1: { t: '抽纸', bg: '#dff1fb', ac: '#7cc3ea', ink: '#2467b5', ic: 'drop', icc: '#ffffff', st: 1 },
  tis2: { t: '柔纸巾', bg: '#fde6ec', ac: '#f4a3b8', ink: '#c93f68', ic: 'star', icc: '#ffffff', st: 1 },
  ice1: { t: '雪糕', bg: '#5fc4ef', ac: '#fff3dc', ic: 'drop', icc: '#f58aa8', st: 0 },
  ice2: { t: '水饺', bg: '#e4502e', ac: '#fff1d6', ic: 'bowl', icc: '#2f8f4e', st: 0 },
  ice3: { t: '冰淇淋', bg: '#ff9fbd', ac: '#fff6ee', ic: 'round', icc: '#ff6f91', st: 0 },
  rice: { t: '大米', bg: '#fff6df', ac: '#d9482f', ink: '#b3261a', ic: 'leaf', icc: '#ffe39a', st: 1 },
  oil: { t: '食用油', bg: '#f6b21c', ac: '#fff3c4', ink: '#7a3d00', ic: 'drop', icc: '#f08a24', st: 0 },
  water: { t: '矿泉水', bg: '#d59d5e', ac: '#f0cf9e', ink: '#5b3216', ic: 'drop', icc: '#3b8ede', st: 1 },
} satisfies Record<string, Label>;
export type LabelId = keyof typeof LABELS;

const HEADS = ['休闲零食', '清凉饮料', '日用百货', '冷藏鲜饮', '生鲜果蔬', '量贩仓储', '冰爽冻品'] as const;
export type HeadId = (typeof HEADS)[number];
/** 每块灯箱是哪种货架的：旗舰、黄金的底色跟着它走 */
const HEAD_KIND: Record<HeadId, KindId> = { 休闲零食: 'snack', 清凉饮料: 'drink', 日用百货: 'daily', 冷藏鲜饮: 'chill', 生鲜果蔬: 'fresh', 量贩仓储: 'bulk', 冰爽冻品: 'ice' };
/** 灯箱的四种款式：1 级没有灯箱，留给促销纸牌 */
const HEAD_STYLE = [
  { bg: '#ffffff', ink: '#5c6a66', edge: '#d6ddd9' },
  { bg: '#fff0cf', ink: '#e4572e', edge: '#fff0cf' },
  { bg: '#17554a', ink: '#fff6df', edge: '#dcb879' },
  { bg: '#7d1a2c', ink: '#fff1a6', edge: '#ffb51f' },
  { bg: '#4a35b4', ink: '#ffffff', edge: '#fff0c8' },
];
/** 招牌货架的灯箱字，和 kinds.ts 的 SIGS 一一对应 */
const SIG_HEADS = ['爆米花机', '畅饮喷泉', '抢购台', '冰雪屋', '整车批发', '会员柜台', '试吃专场', '冰淇淋车'] as const;
const SIG_INK = ['#d92f38', '#1273ad', '#d9341a', '#1f77c4', '#a8590a', '#6a3fb0', '#2f8a45', '#e0457b'];
export type SigHead = (typeof SIG_HEADS)[number];

type Ctx = CanvasRenderingContext2D;

function icon(c: Ctx, id: Icon, x: number, y: number, s: number, color: string) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.fillStyle = color;
  c.strokeStyle = color;
  c.beginPath();
  if (id === 'chip') {
    c.ellipse(-16, 6, 36, 24, -0.35, 0, 7);
    c.fill();
    c.beginPath();
    c.ellipse(20, -4, 34, 22, 0.44, 0, 7);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,.16)';
    c.lineWidth = 5;
    c.stroke();
  } else if (id === 'leaf') {
    c.moveTo(-40, 32);
    c.bezierCurveTo(-42, -20, -5, -42, 42, -40);
    c.bezierCurveTo(42, 12, 15, 42, -40, 32);
    c.fill();
  } else if (id === 'ring') {
    c.lineWidth = 19;
    c.arc(0, 0, 29, 0, 7);
    c.stroke();
  } else if (id === 'star') {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const r = i % 2 ? 19 : 43;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.fill();
  } else if (id === 'round') {
    c.arc(0, 2, 38, 0, 7);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)';
    c.beginPath();
    c.ellipse(-13, -11, 9, 13, 0.6, 0, 7);
    c.fill();
    c.strokeStyle = '#3e8948';
    c.lineWidth = 8;
    c.beginPath();
    c.moveTo(0, -34);
    c.quadraticCurveTo(4, -50, 20, -52);
    c.stroke();
  } else if (id === 'bowl') {
    c.moveTo(-42, -6);
    c.lineTo(42, -6);
    c.bezierCurveTo(42, 28, 20, 38, 0, 38);
    c.bezierCurveTo(-20, 38, -42, 28, -42, -6);
    c.fill();
    c.lineWidth = 8;
    for (const dx of [-24, 0, 24]) {
      c.beginPath();
      c.moveTo(dx, -14);
      c.quadraticCurveTo(dx + 8, -25, dx, -36);
      c.stroke();
    }
  } else {
    c.moveTo(0, -46);
    c.bezierCurveTo(25, -10, 33, 5, 33, 17);
    c.arc(0, 17, 33, 0, Math.PI);
    c.bezierCurveTo(-33, 5, -25, -10, 0, -46);
    c.fill();
  }
  c.restore();
}

function text(c: Ctx, t: string, x: number, y: number, size: number, fill: string, stroke?: string, sw = 0) {
  c.font = `900 ${size}px ${FONT}`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  if (stroke) {
    c.lineJoin = 'round';
    c.strokeStyle = stroke;
    c.lineWidth = sw;
    c.strokeText(t, x, y);
  }
  c.fillStyle = fill;
  c.fillText(t, x, y);
}

function drawLabel(c: Ctx, l: Label, S: number) {
  c.fillStyle = l.bg;
  c.fillRect(0, 0, S, S);
  c.fillStyle = l.ac;
  c.beginPath();
  if (l.st === 0) c.arc(S / 2, S * 0.63, S * 0.32, 0, 7);
  else if (l.st === 1) {
    c.moveTo(0, S * 0.56);
    c.quadraticCurveTo(S * 0.25, S * 0.43, S * 0.5, S * 0.56);
    c.quadraticCurveTo(S * 0.75, S * 0.69, S, S * 0.56);
    c.lineTo(S, S);
    c.lineTo(0, S);
  } else {
    c.moveTo(0, S * 0.75);
    c.lineTo(S, S * 0.42);
    c.lineTo(S, S);
    c.lineTo(0, S);
  }
  c.fill();
  icon(c, l.ic, S / 2, S * 0.67, (S / 256) * 1.1, l.icc);
  const big = l.t.length > 2 ? 0.25 : 0.33;
  text(c, l.t, S / 2, S * 0.2, S * big, l.ink ?? '#ffffff', l.bg, S * 0.05);
}

/** 门头招牌，单独一张小图：每家店的名字和底色不同 */
export function drawShopSign(c: Ctx, name: string, bg: string, gold: string) {
  c.fillStyle = bg;
  c.fillRect(0, 0, 832, 176);
  c.strokeStyle = gold;
  c.lineWidth = 8;
  c.strokeRect(12, 12, 808, 152);
  // 润达货架标：两层小货架
  c.fillStyle = gold;
  c.fillRect(52, 40, 8, 96);
  c.fillRect(136, 40, 8, 96);
  c.fillRect(52, 80, 92, 8);
  c.fillRect(52, 128, 92, 8);
  const g = ['#ef4a4a', '#ffb52e', '#6fd05a', '#3bb0ea'];
  [[66, 52, 18, 28], [90, 60, 18, 20], [114, 50, 14, 30], [68, 102, 14, 26], [88, 108, 24, 20], [116, 100, 16, 28]].forEach(([x, y, w, h], i) => {
    c.fillStyle = g[i % 4];
    c.fillRect(x, y, w, h);
  });
  [...name].forEach((ch, i) => text(c, ch, 230 + i * 122, 92, 96, '#fff3d6'));
}

export interface Atlas {
  tex: THREE.Texture;
  goods: Record<LabelId, Uv>;
  head: (id: HeadId, level: number) => Uv;
  strip: Uv[];
  sale: Uv;
  wood: Uv;
  peg: Uv;
  fruitSign: Uv;
  sig: Record<SigHead, Uv>;
}

export type MakeCanvas = (w: number, h: number) => HTMLCanvasElement;

export function makeAtlas(make: MakeCanvas): Atlas {
  const cv = make(SIZE, SIZE);
  const c = cv.getContext('2d')!;
  c.fillStyle = '#ffffff';
  c.fillRect(0, 0, SIZE, SIZE);
  const region = (x: number, y: number, w: number, h: number, inset = 2): Uv => ({
    u0: (x + inset) / SIZE,
    u1: (x + w - inset) / SIZE,
    v0: 1 - (y + h - inset) / SIZE,
    v1: 1 - (y + inset) / SIZE,
  });
  const draw = (x: number, y: number, w: number, h: number, fn: () => void) => {
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    fn();
    c.restore();
  };

  const goods = {} as Record<LabelId, Uv>;
  (Object.keys(LABELS) as LabelId[]).forEach((id, i) => {
    const x = (i % 8) * 256;
    const y = Math.floor(i / 8) * 256;
    draw(x, y, 256, 256, () => drawLabel(c, LABELS[id], 256));
    goods[id] = region(x, y, 256, 256);
  });

  // 灯箱字：7 种 × 4 款，每块 512×96。1 级没有灯箱，那一列给第五级用
  const heads = new Map<string, Uv>();
  HEADS.forEach((t, i) => {
    HEAD_STYLE.forEach((s, l) => {
      if (l === 0) return;
      const x = (l % 4) * 512;
      const y = 1024 + i * 96;
      const tone = TONES[HEAD_KIND[t]];
      const bg = l === 2 ? (tone.stripe ?? tone.three) : l === 3 ? (tone.stripe ?? tone.four) : s.bg;
      draw(x, y, 512, 96, () => {
        c.fillStyle = s.edge;
        c.fillRect(0, 0, 512, 96);
        c.fillStyle = bg;
        c.fillRect(8, 8, 496, 80);
        const chars = [...t];
        chars.forEach((ch, k) => text(c, ch, 256 + (k - (chars.length - 1) / 2) * 96, 50, 66, s.ink));
      });
      heads.set(`${t}${l + 1}`, region(x, y, 512, 96));
    });
  });

  // 价签条：每级一款
  const strip: Uv[] = [];
  const stripStyle = [
    { bg: '#2fa876', tag: '#fffdf2', ink: '#e4502e' },
    { bg: '#2b2f2e', tag: '#fff6e0', ink: '#d1421f' },
    { bg: '#e2b661', tag: '#12352d', ink: '#9dffb0' },
    { bg: '#ffb51f', tag: '#7d1a2c', ink: '#ffe27a' },
    { bg: '#d9ccff', tag: '#4a35b4', ink: '#ffffff' },
  ];
  stripStyle.forEach((s, l) => {
    const y = l < 4 ? 1700 + l * 48 : 1832;
    const x = l < 4 ? 0 : 1024 + 192;
    const w = l < 4 ? 1024 : 832;
    draw(x, y, w, 48, () => {
      c.fillStyle = s.bg;
      c.fillRect(0, 0, 1024, 48);
      for (let k = 0; k < 6; k++) {
        c.fillStyle = s.tag;
        c.fillRect(36 + k * 166, 6, 104, 36);
        text(c, `¥${[3, 5, 8, 6, 4, 9][k]}.9`, 88 + k * 166, 25, 30, s.ink);
      }
    });
    strip.push(region(x, y, w, 48));
  });

  draw(1024, 1700, 192, 256, () => {
    c.fillStyle = '#e4402f';
    c.fillRect(0, 0, 192, 256);
    c.fillStyle = '#ffd23f';
    c.beginPath();
    c.arc(96, 104, 78, 0, 7);
    c.fill();
    text(c, '特价', 96, 106, 68, '#d1301f');
    text(c, '今日堆头', 96, 218, 34, '#ffffff');
  });
  const sale = region(1024, 1700, 192, 256);


  // 招牌货架的名字：白底彩字，底色由灯箱外框给
  const sigs = {} as Record<SigHead, Uv>;
  SIG_HEADS.forEach((t, i) => {
    const x = 1216 + (i % 3) * 277;
    const y = 1700 + Math.floor(i / 3) * 44;
    draw(x, y, 276, 43, () => {
      c.fillStyle = '#fffaf0';
      c.fillRect(0, 0, 276, 43);
      const chars = [...t];
      chars.forEach((ch, k) => text(c, ch, 138 + (k - (chars.length - 1) / 2) * (chars.length > 3 ? 60 : 74), 23, 40, SIG_INK[i]));
    });
    sigs[t] = region(x, y, 276, 43);
  });

  // 木纹
  draw(0, 1900, 512, 140, () => {
    c.fillStyle = '#d9a466';
    c.fillRect(0, 0, 512, 140);
    for (let i = 0; i < 8; i++) {
      c.fillStyle = ['#d29a5b', '#dda96d', '#cf9757', '#e0ad72'][i % 4];
      c.fillRect(i * 64, 0, 62, 140);
      c.strokeStyle = 'rgba(130,78,32,.20)';
      c.lineWidth = 2;
      for (let k = 0; k < 3; k++) {
        c.beginPath();
        c.moveTo(i * 64 + 12 + k * 18, 0);
        c.bezierCurveTo(i * 64 + 20 + k * 18, 50, i * 64 + 4 + k * 18, 90, i * 64 + 14 + k * 18, 140);
        c.stroke();
      }
    }
  });
  const wood = region(0, 1900, 512, 140, 4);

  // 冲孔背板
  draw(520, 1900, 496, 140, () => {
    c.fillStyle = '#e4e8e5';
    c.fillRect(0, 0, 496, 140);
    c.fillStyle = '#c3cbc6';
    for (let y = 10; y < 140; y += 20) for (let x = 10; x < 496; x += 20) {
      c.beginPath();
      c.arc(x, y, 3.6, 0, 7);
      c.fill();
    }
  });
  const peg = region(520, 1900, 496, 140, 4);

  draw(1216, 1880, 512, 120, () => {
    c.fillStyle = '#5a9a35';
    c.fillRect(0, 0, 512, 120);
    [...'当季鲜果'].forEach((ch, i) => text(c, ch, 100 + i * 104, 62, 80, '#fffbe6'));
  });
  const fruitSign = region(1216, 1880, 512, 120);

  // 白点
  c.fillStyle = '#ffffff';
  c.fillRect(2016, 2016, 32, 32);
  const w = 1 - 2032 / SIZE;
  setWhite({ u0: 2032 / SIZE, u1: 2032 / SIZE, v0: w, v1: w });

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  return { tex, goods, head: (id, level) => heads.get(`${id}${level}`)!, strip, sale, wood, peg, fruitSign, sig: sigs };
}
