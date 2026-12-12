import * as THREE from 'three';
import { uniform } from './math.mjs';

// Velocity and pressure both use ping-pong buffers. Stop simulating after the trail has decayed.
export function createFluid(renderer, viewport, ratio, pass, draw) {
  const texel = uniform(new THREE.Vector2()), velocity = uniform(null), pressure = uniform(null);
  const buffer = (format, filter = THREE.NearestFilter) => new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, format, minFilter: filter, magFilter: filter, depthBuffer: false
  });
  let va = buffer(THREE.RGFormat, THREE.LinearFilter), vb = va.clone();
  let pa = buffer(THREE.RedFormat), pb = pa.clone();
  const divergence = buffer(THREE.RedFormat);
  const ops = (code, uniforms = {}) => pass(`
    uniform sampler2D velocity, pressure, divergence;
    uniform vec2 texel, point, force;
    uniform float aspect;
    void main(){
      vec2 dx = vec2(texel.x,0.), dy = vec2(0.,texel.y);
      ${code}
    }`, { texel, velocity, pressure, divergence: uniform(divergence.texture), aspect: ratio, ...uniforms });
  const point = uniform(new THREE.Vector2()), force = uniform(new THREE.Vector2());
  const splat = ops(`
    vec2 d = (vUv-point)*vec2(aspect,1.)/min(aspect,1.);
    vec2 flow = texture2D(velocity,vUv).xy + exp(-dot(d,d)/(.049*.049))*force;
    gl_FragColor = vec4(flow,0.,1.);`, { point, force });
  const advect = ops(`
    vec2 trace = vUv-texture2D(velocity,vUv).xy*texel*.22;
    gl_FragColor = vec4(texture2D(velocity,trace).xy*.969,0.,1.);`);
  const div = ops(`
    float x = texture2D(velocity,vUv+dx).x-texture2D(velocity,vUv-dx).x;
    float y = texture2D(velocity,vUv+dy).y-texture2D(velocity,vUv-dy).y;
    gl_FragColor = vec4(.5*(x+y),0.,0.,1.);`);
  const decay = ops(`gl_FragColor = texture2D(pressure,vUv)*.991;`);
  const jacobi = ops(`
    float sum = texture2D(pressure,vUv-dx).x+texture2D(pressure,vUv+dx).x
              + texture2D(pressure,vUv-dy).x+texture2D(pressure,vUv+dy).x;
    gl_FragColor = vec4((sum-texture2D(divergence,vUv).r)*.25,0.,0.,1.);`);
  const project = ops(`
    vec2 gradient = vec2(texture2D(pressure,vUv+dx).x-texture2D(pressure,vUv-dx).x,
      texture2D(pressure,vUv+dy).x-texture2D(pressure,vUv-dy).x);
    gl_FragColor = vec4(texture2D(velocity,vUv).xy-.5*gradient,0.,1.);`);

  const queue = [];
  let remaining = 0;
  function stepVelocity(op) {
    draw(op, vb);
    [va, vb] = [vb, va];
    velocity.value = va.texture;
  }
  function stepPressure(op) {
    draw(op, pb);
    [pa, pb] = [pb, pa];
    pressure.value = pa.texture;
  }
  function resize() {
    const { aspect } = viewport;
    const width = Math.round(256 * Math.max(aspect, 1)), height = Math.round(256 / Math.min(aspect, 1));
    texel.value.set(1 / width, 1 / height);
    for (const rt of [va, vb, pa, pb, divergence]) {
      rt.setSize(width, height);
      renderer.setRenderTarget(rt);
      renderer.clear();
    }
    renderer.setRenderTarget(null);
    velocity.value = va.texture;
    pressure.value = pa.texture;
    remaining = 0;
    queue.length = 0;
  }
  resize();
  return {
    resize, velocity,
    add(x, y, dx, dy) {
      const { w, h } = viewport;
      if (!dx && !dy) return;
      queue.push([x / w, 1 - y / h, dx / w * 500, -dy / h * 500]);
      remaining = 185;
    },
    step() {
      if (remaining === 0) return;
      for (const [x, y, dx, dy] of queue) {
        point.value.set(x, y);
        force.value.set(dx, dy);
        stepVelocity(splat);
      }
      queue.length = 0;
      stepVelocity(advect);
      draw(div, divergence);
      stepPressure(decay);
      for (let i = 0; i < 12; i++) stepPressure(jacobi);
      stepVelocity(project);
      if (--remaining === 0) resize();
    }
  };
}
