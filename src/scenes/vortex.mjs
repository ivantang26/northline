import * as THREE from 'three';
import { random, rand, spread, TAU, fract, repeat, uniform, v3 } from '../math.mjs';
import { light, surface, flock, basis, particles } from '../drawing.mjs';

// I. Looking straight up through the circulating flock.
export function buildVortex(stage) {
  const { assets, viewport } = stage.ctx;
  const { scene } = stage;
  scene.background = new THREE.Color(0x1d1b1d);
  scene.fog = new THREE.Fog(0x55525a, 12, 42);
  scene.add(new THREE.HemisphereLight(0xf4f4f8, 0xc9c8cf, 2.4));
  light(stage, 0xffffff, 1.4, .3, 1, .2);
  const sky = surface(stage, new THREE.PlaneGeometry(90, 90), `
    uniform sampler2D uSky;
    void main(){
      vec2 c = (vUv-.5)/.13;
      float a = uTime*.01;
      vec2 uv = mat2(cos(a),-sin(a),sin(a),cos(a))*c*.42+.5;
      vec3 sky = pow(texture2D(uSky,uv).rgb,vec3(1.3))*.8;
      gl_FragColor = vec4(mix(sky,vec3(.13,.125,.135),smoothstep(.35,1.25,length(c))*.85),1.);
    }`, { uSky: uniform(assets.sky) });
  sky.rotation.x = Math.PI * .5;
  sky.renderOrder = -10;

  const path = new THREE.CatmullRomCurve3(repeat(8, i => {
    const a = i / 8 * TAU;
    return v3(-.1145 + 4.5 * Math.cos(a), -6.0547, 4.5 * Math.sin(a));
  }), true, 'catmullrom', .85);
  const samples = repeat(513, i => ({ p: path.getPointAt(i / 512), t: path.getTangentAt(i / 512) }));
  const mesh = flock(stage, 'vortex', 2000, .16, 13, 0x2a2a2e);
  const birds = repeat(2000, () => ({
    start: random(), speed: Math.max(.5, random()),
    across: spread(1), vertical: spread(3), forward: spread(1), size: rand(.3, 1) * .78
  }));
  const b = basis();
  const snow = particles(stage, 3000, [10, -16, 0, -10, 10], [.022, .066], .352);
  stage.tick.push(time => {
    mesh.count = viewport.phone ? 1000 : 2000;
    snow.points.geometry.setDrawRange(0, viewport.phone ? 1500 : 3000);
    for (let i = 0; i < mesh.count; ++i) {
      const bird = birds[i];
      const u = fract(bird.start + time * .1 * bird.speed) * 512;
      const j = Math.floor(u), a = samples[j], next = samples[j + 1];
      b.x.lerpVectors(a.t, next.t, u - j);
      b.p.lerpVectors(a.p, next.p, u - j);
      b.orient();
      b.place(mesh, i, bird.size, bird.across, bird.vertical, bird.forward);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
}
