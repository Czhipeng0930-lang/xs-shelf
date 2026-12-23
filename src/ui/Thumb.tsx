import { useEffect, useState } from 'react';
import type { FixtureTypeId, Level } from '../game/types';
import { getView, whenView } from '../stage/bridge';

interface Props {
  typeId: FixtureTypeId;
  level: Level;
  variant?: number;
}

/** 用同一套 3D 模型现拍的小图 */
export function Thumb({ typeId, level, variant = 0 }: Props) {
  const [src, setSrc] = useState('');
  useEffect(
    () =>
      whenView(() => {
        const v = getView();
        if (v) setSrc(v.thumb(typeId, level, variant));
      }),
    [typeId, level, variant],
  );
  return <span className={`thumb lv${level}`}>{src && <img src={src} alt="" draggable={false} />}</span>;
}
