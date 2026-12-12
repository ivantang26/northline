import * as THREE from 'three';

// Stable per-shot placement makes a frame reproducible in the browser and the offline renderer.
let seed = 0x43724e31;
export function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
export const TAU = 2 * Math.PI;
export const clamp = x => Math.max(0, Math.min(1, x));
export const range = (x, a, b) => clamp((x - a) / (b - a));
export const fract = x => x - Math.floor(x);
export const rand = (a, b) => a + random() * (b - a);
export const spread = n => rand(-n, n);
export const repeat = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const uniform = value => ({ value });

export const v3 = (...xyz) => new THREE.Vector3(...xyz);
export const curve = (points, closed = false) => new THREE.CatmullRomCurve3(
  points.map(p => v3(...p)), closed, 'centripetal'
);
