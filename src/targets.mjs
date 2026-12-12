import * as THREE from 'three';

export function target({ w, h, dpr }) {
  return new THREE.WebGLRenderTarget(Math.floor(w * dpr), Math.floor(h * dpr), {
    type: THREE.HalfFloatType, depthBuffer: true
  });
}
