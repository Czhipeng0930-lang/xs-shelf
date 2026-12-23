import { sfx } from '../audio/sfx';
import { starCount, type GameState } from '../game/engine';
import { tierOf } from '../game/progress';
import { stageDef } from '../game/stages';
import { useStore } from '../game/store';
import { getView } from '../stage/bridge';
import { FONT } from '../three/atlas';
import { yuan } from './Hud';

const W = 1080;
const H = 1440;
const FRAME = 44;
const FOOT = 250;

/** 给店拍一张带相框的照片，返回图片地址；拍不成返回 null */
export function takePhoto(g: GameState): string | null {
  const shot = getView()?.snapshot((H - FRAME - FOOT) / (W - FRAME * 2));
  if (!shot || !shot.width) return null;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const c = cv.getContext('2d');
  if (!c) return null;
  c.fillStyle = '#fffaf0';
  c.fillRect(0, 0, W, H);
  const w = W - FRAME * 2;
  const h = H - FRAME - FOOT;
  // 店在画面正中，按相框比例裁掉多余的街道
  const k = Math.max(w / shot.width, h / shot.height);
  c.save();
  c.beginPath();
  c.roundRect(FRAME, FRAME, w, h, 26);
  c.clip();
  c.imageSmoothingQuality = 'high';
  c.drawImage(shot, (shot.width - w / k) / 2, (shot.height - h / k) / 2, w / k, h / k, FRAME, FRAME, w, h);
  c.restore();

  const free = g.stage === 0;
  const name = free ? tierOf(g.storeLevel).name : stageDef(g.stage).name;
  const golds = g.placements.filter((p) => p.level === 4).length;
  c.fillStyle = '#17463c';
  c.textBaseline = 'alphabetic';
  c.font = `900 66px ${FONT}`;
  c.fillText(name, FRAME + 6, H - FOOT + 92);
  c.font = `700 36px ${FONT}`;
  c.fillStyle = '#6b7d70';
  const day = g.finished ? '七天做完了' : `第 ${g.day} 天`;
  c.fillText([day, `一共赚了 ${yuan(g.totalRevenue)}`, golds ? `${golds} 件黄金货架` : ''].filter(Boolean).join('  '), FRAME + 6, H - FOOT + 156);
  c.fillText('润达货架出品', FRAME + 6, H - FOOT + 208);
  if (!free) {
    const got = starCount(g);
    for (let i = 0; i < 3; i++) star(c, W - FRAME - 250 + i * 90, H - FOOT + 76, 40, i < got);
  }
  try {
    return cv.toDataURL('image/jpeg', 0.92);
  } catch {
    return null;
  }
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number, on: boolean) {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const q = i % 2 ? r * 0.46 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
  c.lineJoin = 'round';
  c.lineWidth = 7;
  c.strokeStyle = on ? '#b86a00' : '#d8c08e';
  c.fillStyle = on ? '#ffc62e' : '#f4e8cc';
  c.stroke();
  c.fill();
}

export function snap() {
  const s = useStore.getState();
  if (!s.game) return;
  sfx.shutter();
  const src = takePhoto(s.game);
  if (src) s.setPhoto(src);
  else s.showToast('这台设备拍不了照');
}

export function Photo() {
  const src = useStore((s) => s.photo);
  const set = useStore((s) => s.setPhoto);
  if (!src) return null;
  return (
    <div className="veil shot" onClick={() => set(null)}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <img src={src} alt="你的店" />
        <p>手机上长按图片，电脑上右键，就能保存</p>
        <button className="btn go wide" onClick={() => set(null)}>
          好了
        </button>
      </div>
    </div>
  );
}
