import * as THREE from 'three';
import type { Theme } from '../game/levels';
import type { Board } from '../game/types';
import { Geo } from './geo';
import { frontOf } from './street';

const BIRDS = 3;
const CARS = 3;

/** 店门口的小动静：晃着的灯笼、墙头坐着的橘猫、啄食的鸽子。不影响玩法，跑不动时鸽子先飞走 */
export class Life {
  readonly group = new THREE.Group();
  private lamps: THREE.Mesh;
  private cat: THREE.Mesh;
  private tail: THREE.Mesh;
  private birds: THREE.InstancedMesh;
  private at = { x: 0, z: 0 };
  private cars: THREE.InstancedMesh;
  private road = { z: 0, theme: 'corner' as Theme };
  private c = new THREE.Color();
  private scare = 0;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private s = new THREE.Vector3();

  constructor(body: THREE.Material) {
    const l = new Geo();
    for (const s of [-1, 1]) l.at(s * 1.06, 0, 0, 0, () => {
      l.box(0.012, 0.14, 0.012, 0, -0.14, 0, '#7a4a26');
      l.lathe([[0.06, -0.17, '#ffc62e'], [0.075, -0.14, '#ffc62e'], [0, -0.13, '#ffc62e']], 0, 0, 0, 8);
      l.ball(0.14, 0.12, 0.14, 0, -0.28, 0, '#ff5a3c', 10, 7);
      l.lathe([[0, -0.41, '#ffc62e'], [0.065, -0.4, '#ffc62e'], [0.06, -0.37, '#ffc62e']], 0, 0, 0, 8);
      l.box(0.03, 0.12, 0.03, 0, -0.53, 0, '#ffc62e');
    });
    this.lamps = new THREE.Mesh(l.build(), body);
    const c = new Geo();
    const fur = '#f59a3c';
    const pale = '#fff1da';
    // 端正坐着：圆身子、白肚皮、大脑袋、两只尖耳朵
    c.ball(0.17, 0.2, 0.15, 0, 0.17, 0, fur, 12, 8);
    c.ball(0.1, 0.14, 0.06, 0, 0.16, 0.11, pale, 9, 6);
    c.ball(0.175, 0.15, 0.15, 0, 0.46, 0.03, fur, 13, 9);
    c.ball(0.07, 0.05, 0.05, 0, 0.42, 0.155, pale, 8, 5);
    c.ball(0.016, 0.012, 0.012, 0, 0.445, 0.2, '#e4607a', 5, 3);
    for (let i = 0; i < 3; i++) c.ball(0.018, 0.05, 0.13, (i - 1) * 0.055, 0.565, 0.02, '#c9661f', 5, 5);
    for (const s of [-1, 1]) {
      c.at(s * 0.105, 0.57, 0.02, 0, () => c.lathe([[0.062, 0, fur], [0.004, 0.13, '#c9661f']], 0, 0, 0, 4), 1, 0, -s * 0.2);
      c.ball(0.024, 0.03, 0.012, s * 0.07, 0.48, 0.165, '#2e1d12', 7, 5);
      c.ball(0.05, 0.035, 0.07, s * 0.075, 0.03, 0.13, pale, 7, 4);
    }
    this.cat = new THREE.Mesh(c.build(), body);
    const t = new Geo();
    for (let i = 0; i < 6; i++) t.ball(0.042 - i * 0.003, 0.05, 0.042 - i * 0.003, -i * 0.012, -0.05 * i, 0.012 * i, i > 3 ? pale : fur, 6, 4);
    this.tail = new THREE.Mesh(t.build(), body);
    const b = new Geo();
    b.ball(0.075, 0.07, 0.115, 0, 0.1, 0, '#8fa3bb', 8, 5);
    b.at(0, 0.11, -0.13, 0, () => b.box(0.07, 0.018, 0.1, 0, 0, 0, '#5e7089'), 1, 0.2);
    b.ball(0.05, 0.05, 0.05, 0, 0.19, 0.09, '#5fae9a', 7, 5);
    b.lathe([[0.012, 0, '#f0b04a'], [0, 0.04, '#f0b04a']], 0, 0.185, 0.14, 4);
    for (const s of [-1, 1]) {
      b.box(0.012, 0.05, 0.012, s * 0.03, 0, 0, '#e8604c');
      b.ball(0.02, 0.05, 0.09, s * 0.07, 0.11, -0.01, '#6b7f99', 5, 4);
    }
    this.birds = new THREE.InstancedMesh(b.build(), body, BIRDS);
    this.birds.frustumCulled = false;
    // 门前马路上来来往往的小车：车身白的，颜色一辆一辆给
    const v = new Geo();
    v.box(1.9, 0.42, 0.92, 0, 0.12, 0, '#ffffff', 0.12);
    v.box(1.15, 0.36, 0.8, -0.1, 0.5, 0, '#bfe4f2', 0.12);
    v.box(1.0, 0.06, 0.72, -0.1, 0.84, 0, '#ffffff', 0.03);
    for (const s of [-1, 1]) {
      v.box(0.05, 0.1, 0.16, 0.95, 0.3, s * 0.28, '#fff3b0');
      v.box(0.05, 0.1, 0.16, -0.95, 0.3, s * 0.28, '#e2342f');
      for (const w of [-0.58, 0.58]) v.ball(0.2, 0.2, 0.08, w, 0.16, s * 0.44, '#2b2f33', 9, 6);
    }
    this.cars = new THREE.InstancedMesh(v.build(), body, CARS);
    for (let i = 0; i < CARS; i++) this.cars.setColorAt(i, this.c.set(['#ff6a4d', '#4a90e2', '#ffc62e'][i % 3]));
    this.cars.frustumCulled = false;
    this.group.add(this.cars, this.lamps, this.cat, this.tail, this.birds);
  }

  place(board: Board, theme: Theme) {
    const f = frontOf(board);
    const z = board.rows / 2;
    this.at = { x: f.sign, z };
    this.lamps.position.set(f.door, 0.96, z + 0.3);
    // 猫坐在门边的矮墙头上，离招牌远一点
    const x = f.door - f.side * 1.55;
    this.cat.position.set(Math.abs(x) < board.cols / 2 - 0.2 ? x : f.sign - f.side * (f.w / 2 + 0.05), 0.4, z + 0.06);
    this.tail.position.set(this.cat.position.x - 0.17, 0.44, z + 0.1);
    this.cars.visible = true;
    this.road = { z: z + 4.8, theme };
  }

  /** 大老板来了，鸽子扑棱棱飞走，过一会儿再落回来 */
  startle() {
    this.scare = 6;
  }

  update(t: number, dt: number, lite: number) {
    this.scare = Math.max(0, this.scare - dt);
    this.lamps.rotation.x = Math.sin(t * 1.7) * 0.13;
    this.lamps.rotation.z = Math.sin(t * 1.1) * 0.025;
    this.cat.scale.set(1.15, 1.15 + Math.sin(t * 1.9) * 0.03, 1.15);
    // 一会儿看看街，一会儿看看店里
    this.cat.rotation.y = Math.sin(t * 0.45) * 0.5;
    this.tail.rotation.z = Math.sin(t * 1.3) * 0.25 + Math.max(0, Math.sin(t * 0.7)) * Math.sin(t * 9) * 0.25;
    this.cars.visible = lite < 1;
    if (this.cars.visible) {
      const slow = this.road.theme === 'fresh' ? 0.9 : 1.7;
      for (let i = 0; i < CARS; i++) {
        const dir = i === 1 ? -1 : 1;
        const x = (((t * slow * (1 + i * 0.13) + i * 11) % 30) - 15) * dir;
        this.m.compose(this.p.set(x, -0.08, this.road.z + (dir < 0 ? -1.15 : 0.75)), this.q.setFromEuler(this.e.set(0, dir < 0 ? Math.PI : 0, 0)), this.s.set(1, 1, 1));
        this.cars.setMatrixAt(i, this.m);
      }
      this.cars.instanceMatrix.needsUpdate = true;
    }
    this.birds.visible = lite < 2;
    if (!this.birds.visible) return;
    const fly = this.scare > 0 ? Math.min(1, (6 - this.scare) * 1.4, this.scare * 1.2) : 0;
    for (let i = 0; i < BIRDS; i++) {
      const u = t * 0.35 + i * 2.1;
      const hop = Math.max(0, Math.sin(t * 5 + i * 2)) * (Math.sin(u * 1.7) > 0.3 ? 0.08 : 0);
      const peck = Math.sin(u * 2.3) > 0.2 ? Math.max(0, Math.sin(t * 7 + i)) * 0.5 : 0;
      const side = this.at.x > 0 ? -1 : 1;
      this.p.set(this.at.x + side * (i * 0.55 - 0.4) + Math.sin(u) * 0.35 + fly * side * 3, -0.08 + hop + fly * 3.5, this.at.z + 1.95 + (i % 2) * 0.2 + Math.cos(u * 0.8) * 0.2 + fly * 2);
      this.e.set(peck, u + fly * 2, fly ? Math.sin(t * 40) * 0.5 : 0);
      this.m.compose(this.p, this.q.setFromEuler(this.e), this.s.set(1.15, 1.15, 1.15));
      this.birds.setMatrixAt(i, this.m);
    }
    this.birds.instanceMatrix.needsUpdate = true;
  }
}
