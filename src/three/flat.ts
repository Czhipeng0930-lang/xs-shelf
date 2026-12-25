import * as THREE from 'three';

/**
 * 没有显卡的测试环境用的平面画法：只画每件东西的方框轮廓，位置和真画面一致。
 * 只在网址带 #flat 时加载，用来检查操作、按钮和气泡，不给玩家看。
 */
export class FlatRenderer {
  readonly isFlat = true;
  readonly shadowMap = { enabled: false, type: 0, autoUpdate: false, needsUpdate: false };
  readonly info = { render: { calls: 0, triangles: 0 } };
  toneMapping = 0;
  toneMappingExposure = 1;
  localClippingEnabled = false;
  private ctx: CanvasRenderingContext2D;
  private dpr = 1;
  private w = 1;
  private h = 1;

  constructor(readonly domElement: HTMLCanvasElement) {
    this.ctx = domElement.getContext('2d')!;
  }

  setPixelRatio(d: number) {
    this.dpr = d;
  }
  getPixelRatio() {
    return this.dpr;
  }
  setSize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.domElement.width = w * this.dpr;
    this.domElement.height = h * this.dpr;
  }
  setViewport() {}
  setScissor() {}
  setScissorTest() {}
  setClearColor() {}
  dispose() {}

  render(scene: THREE.Scene, cam: THREE.Camera) {
    if (cam.position.length() < 9 && scene.children.length < 5) return;
    const c = this.ctx;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.fillStyle = '#e9ddc6';
    c.fillRect(0, 0, this.w, this.h);
    let n = 0;
    const v = new THREE.Vector3();
    const box = new THREE.Box3();
    const quad = (pts: [number, number, number][], fill: string) => {
      c.beginPath();
      for (const p of pts) {
        v.set(...p).project(cam);
        c.lineTo((v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h);
      }
      c.closePath();
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = 'rgba(60,40,20,.55)';
      c.stroke();
    };
    const list: { d: number; draw: () => void }[] = [];
    for (const o of scene.children) {
      const flat = o.userData.flat as string | undefined;
      if (!flat || !o.visible) continue;
      box.setFromObject(o);
      const a = box.min.clone();
      const b = box.max.clone();
      list.push({
        d: (a.z + b.z) / 2 - (flat === 'floor' ? 100 : 0),
        draw: () => {
          if (flat === 'floor') {
            quad([[a.x, 0, b.z], [b.x, 0, b.z], [b.x, 0, a.z], [a.x, 0, a.z]], '#fbf0d9');
            return;
          }
          quad([[a.x, b.y, b.z], [b.x, b.y, b.z], [b.x, b.y, a.z], [a.x, b.y, a.z]], flat);
          quad([[a.x, a.y, b.z], [b.x, a.y, b.z], [b.x, b.y, b.z], [a.x, b.y, b.z]], flat);
        },
      });
      n++;
    }
    list.sort((p, q) => p.d - q.d).forEach((q) => q.draw());
    // 抢购圈和能变身的货架：贴地画一圈
    const circle = (x: number, z: number, r: number, stroke: string, fill: string) => {
      c.beginPath();
      for (let i = 0; i <= 24; i++) {
        v.set(x + Math.cos((i / 24) * Math.PI * 2) * r, 0.03, z + Math.sin((i / 24) * Math.PI * 2) * r).project(cam);
        c.lineTo((v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h);
      }
      c.fillStyle = fill;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = stroke;
      c.stroke();
      c.lineWidth = 1;
    };
    for (const z of (scene.userData.zones as { x: number; z: number; r: number }[] | undefined) ?? []) circle(z.x, z.z, z.r, '#ff3b2e', 'rgba(255,59,46,.25)');
    for (const z of (scene.userData.ripe as { x: number; z: number }[] | undefined) ?? []) circle(z.x, z.z, 1.15, '#ff9d00', 'rgba(255,190,0,.2)');
    const parcel = scene.userData.parcel as { x: number; z: number } | null | undefined;
    if (parcel) circle(parcel.x, parcel.z, 0.5, '#8a5526', '#d99a55');
    const people = scene.userData.poses as { x: number; z: number; vip: boolean }[] | undefined;
    for (const p of people ?? []) {
      v.set(p.x, 0.5, p.z).project(cam);
      c.beginPath();
      c.arc((v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h, 9, 0, 7);
      c.fillStyle = p.vip ? '#ffb300' : '#4a90e2';
      c.fill();
    }
    for (const t of (scene.userData.tips as { x: number; z: number; big: boolean }[] | undefined) ?? []) {
      v.set(t.x, 0.2, t.z).project(cam);
      c.beginPath();
      c.arc((v.x * 0.5 + 0.5) * this.w, (0.5 - v.y * 0.5) * this.h, t.big ? 8 : 5, 0, 7);
      c.fillStyle = '#ffd83a';
      c.fill();
      c.strokeStyle = '#a85a00';
      c.stroke();
    }
    this.info.render.calls = n;
  }
}
