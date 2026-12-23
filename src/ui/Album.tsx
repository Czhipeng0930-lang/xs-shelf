import { useEffect, useState } from 'react';
import { sfx } from '../audio/sfx';
import { ALBUM_SIZE, ALBUM_TYPES, DECOR, albumKey, albumSet } from '../game/album';
import { FIXTURES, LEVELS, LEVEL_NAME } from '../game/catalog';
import { useStore } from '../game/store';
import { Thumb } from './Thumb';

/** 货架图鉴：摆出来过的就点亮，集够几张店面多一样装饰 */
export function Album() {
  const open = useStore((s) => s.albumOpen);
  return open ? <Book /> : null;
}

function Book() {
  const close = useStore((s) => s.setAlbum);
  const [rows, setRows] = useState(1);
  const have = albumSet();
  // 小图是现拍的 3D，一帧拍一排，打开时才不卡
  useEffect(() => {
    if (rows >= ALBUM_TYPES.length) return;
    const id = requestAnimationFrame(() => setRows(rows + 1));
    return () => cancelAnimationFrame(id);
  }, [rows]);
  const next = DECOR.find((d) => have.size < d.need);
  return (
    <div className="veil" onClick={() => close(false)}>
      <div className="sheet album" onClick={(e) => e.stopPropagation()}>
        <h2>
          货架图鉴 {have.size}/{ALBUM_SIZE}
        </h2>
        <p>{next ? `再集 ${next.need - have.size} 张，${next.name}` : '全集齐了，店面装饰都归你'}</p>
        <div className="decor">
          {DECOR.map((d) => (
            <span key={d.need} className={have.size >= d.need ? 'on' : ''}>
              <b>{d.need} 张</b>
              {d.name}
            </span>
          ))}
        </div>
        <div className="book">
          {ALBUM_TYPES.map((t, i) => (
            <div key={t} className="page">
              <b>{FIXTURES[t].name}</b>
              <div className="ladder">
                {LEVELS.map((l) => {
                  const got = have.has(albumKey(t, l));
                  return (
                    <div key={l} className={`rung lv${l} ${got ? '' : 'unseen'}`}>
                      {i < rows ? <Thumb typeId={t} level={l} /> : <span className="thumb" />}
                      <i>{got ? LEVEL_NAME[l - 1] : '没摆过'}</i>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <button className="btn go big" onClick={() => close(false)}>
          好了
        </button>
      </div>
    </div>
  );
}

/** 刚集够一档：停一下，告诉玩家店面多了什么 */
export function DecorNews() {
  const news = useStore((s) => s.decorNews);
  const screen = useStore((s) => s.screen);
  const seen = useStore((s) => s.seenDecor);
  useEffect(() => {
    if (!news || screen !== 'prep') return;
    sfx.gold();
    const id = setTimeout(seen, 3600);
    return () => clearTimeout(id);
  }, [news, screen, seen]);
  if (!news || screen !== 'prep') return null;
  return (
    <button className="won" onClick={seen}>
      <b>图鉴奖励</b>
      {news}
    </button>
  );
}
