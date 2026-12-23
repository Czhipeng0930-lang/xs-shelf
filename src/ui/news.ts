import { rulesOf } from '../game/engine';

/** 店面变大、上新货架这类提示要用 */
export function whatsNew(day: number, stage: number): string | null {
  if (day < 2 || stage === 0) return null;
  const a = rulesOf({ stage, day: day - 1, storeLevel: 1 });
  const b = rulesOf({ stage, day, storeLevel: 1 });
  if (b.rows > a.rows || b.cols > a.cols) return '店面扩大了，多出两排空地';
  if (b.types.length > a.types.length) return '新货架到店：立式冷柜，背靠黄色电源墙更赚';
  return null;
}
