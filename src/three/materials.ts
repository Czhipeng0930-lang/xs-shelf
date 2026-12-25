import * as THREE from 'three';
import type { Atlas } from './atlas';

export interface Materials {
  body: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  /** 第五级的白金：一层会流动的七彩光 */
  pearl: THREE.MeshStandardMaterial;
  /** 钻石：自己发光，切面颜色慢慢转 */
  gem: THREE.MeshBasicMaterial;
  glow: THREE.MeshBasicMaterial;
}

/** 所有会流光的材质共用的钟 */
export const shine = { value: 0 };

function prism(m: THREE.Material, body: string) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uShine = shine;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt; uniform float uShine;').replace('#include <opaque_fragment>', `${body}\n#include <opaque_fragment>`);
  };
  return m;
}

export function makeMaterials(a: Atlas): Materials {
  return {
    pearl: prism(
      new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.35, envMapIntensity: 0.6, emissive: '#ffdca0', emissiveIntensity: 0.06, shadowSide: THREE.DoubleSide }),
      `float w = vAt.x * 0.55 + vAt.y * 0.8 - uShine * 0.22;
       vec3 pr = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.36, 0.68) + w));
       outgoingLight = mix(outgoingLight, outgoingLight * (0.5 + 0.8 * pr), 0.6);
       outgoingLight += vec3(0.9, 0.95, 1.0) * pow(max(0.0, sin(6.2832 * (vAt.x * 0.3 + vAt.y * 0.22 - uShine * 0.32))), 26.0) * 0.45;`,
    ) as THREE.MeshStandardMaterial,
    gem: prism(
      new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      `vec3 gq = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + vColor.r * 1.7 + vColor.b * 0.9 + uShine * 0.35));
       outgoingLight = mix(outgoingLight, outgoingLight * (0.7 + 0.5 * gq), 0.6);`,
    ) as THREE.MeshBasicMaterial,
    body: new THREE.MeshStandardMaterial({ map: a.tex, vertexColors: true, roughness: 0.6, metalness: 0, shadowSide: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.26, metalness: 0.62, envMapIntensity: 0.95, emissive: '#d07800', emissiveIntensity: 0.34, shadowSide: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
}

/** 一间小影棚：天光 + 两块柔光板，给金属件反光用；只算一次。反光本来就是糊的，64 见方够用，开机快一大截 */
export function makeEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const scene = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(10, 16, 12),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader:
        'varying vec3 p; void main(){ float h = normalize(p).y; vec3 c = mix(vec3(0.62,0.50,0.38), vec3(1.0,0.96,0.88), smoothstep(-0.4,0.35,h)); c = mix(c, vec3(1.25,1.3,1.4), smoothstep(0.35,1.0,h)); gl_FragColor = vec4(c,1.0); }',
    }),
  );
  scene.add(sky);
  const panel = (x: number, y: number, z: number, w: number, h: number, k: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 0.95, k * 0.85), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    scene.add(m);
  };
  panel(5, 5, 4, 4, 5, 6);
  panel(-6, 3, 2, 2, 6, 4);
  panel(0, 6, -5, 6, 2, 3);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(scene, 0.03, 0.1, 100, { size: 64 }).texture;
  pmrem.dispose();
  return tex;
}
