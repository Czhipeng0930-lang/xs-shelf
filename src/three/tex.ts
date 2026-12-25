import * as THREE from 'three';
import type { MakeCanvas } from './atlas';

/** 纯装饰的画布贴图 */
export function canvasTex(make: MakeCanvas, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = false) {
  const cv = make(w, h);
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function blobTexture(make: MakeCanvas) {
  return canvasTex(make, 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,.72)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
}
