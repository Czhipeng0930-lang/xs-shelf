import { useState } from 'react';
import type { GameState } from '../game/engine';
import { shareText } from '../game/share';
import { useStore } from '../game/store';

/** 只有正式网址才带链接：试玩页的地址别人打不开 */
function linkBase() {
  return /\.github\.io$/.test(location.hostname) ? location.origin + location.pathname : '';
}

export function ShareButton({ game }: { game: GameState }) {
  const toast = useStore((s) => s.showToast);
  const [text, setText] = useState('');
  const share = async () => {
    const t = shareText(game, linkBase());
    try {
      await navigator.clipboard.writeText(t);
      toast('成绩复制好了，去群里粘贴吧');
    } catch {
      // 有的浏览器不让网页碰剪贴板，摆出来让玩家自己长按复制
      setText(t);
    }
  };
  return (
    <>
      <button className="btn" onClick={() => void share()}>
        分享
      </button>
      {text && (
        <div className="veil copy" onClick={() => setText('')}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2>长按复制</h2>
            <textarea readOnly value={text} rows={12} onFocus={(e) => e.target.select()} />
            <button className="btn go wide" onClick={() => setText('')}>
              好了
            </button>
          </div>
        </div>
      )}
    </>
  );
}
