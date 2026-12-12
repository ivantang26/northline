import * as THREE from 'three';
import { rand, spread, repeat, TAU, clamp, fract, curve } from '../math.mjs';
import { light, glow, gradientSky, particles, flock, basis } from '../drawing.mjs';

// II. Moonlight and three independent crossing paths.
export function buildMoon(stage) {
  const { assets, drag } = stage.ctx;
  const { scene } = stage;
  scene.fog = new THREE.FogExp2(0x1f1d20, .022);
  gradientSky(stage, [0x201e22, 0x3a373d, 0x0f0e10, 0x1c1b1f], [0, .55, 1], 3);
  scene.add(new THREE.AmbientLight(0xffffff, .25));
  light(stage, 0xffffff, 2.6, -2, 3, -6);
  glow(stage, 70, 50, `
    void main(){
      vec2 p = vUv-vec2(.5,1.05);
      float a = atan(p.x,-p.y);
      float rays = pow(.5+.5*sin(a*23.+uTime*.15)*sin(a*37.-uTime*.11+1.3),3.);
      float mask = (1.-smoothstep(.1,1.05,length(p)))*(1.-smoothstep(0.,.7,abs(a)));
      gl_FragColor = vec4(vec3(.85,.86,.9)*rays*mask*.06,1.);
    }`, {}, false).position.set(0, 4, 4);

  const earth = new THREE.Group();
  earth.position.set(0, -4.7923, -17.8219);
  earth.quaternion.set(-.159, 0, 0, .9873).normalize();
  earth.scale.setScalar(2.834);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(.355, 96, 64),
    new THREE.MeshStandardMaterial({ map: assets.moon, roughness: 1, metalness: 0,
      emissive: 0xffffff, emissiveMap: assets.moon, emissiveIntensity: .38 }));
  earth.add(moon);
  scene.add(earth);
  glow(stage, 2.3 * 2.834, 2.3 * 2.834, `
    void main(){
      float r = length(vUv-.5)*2.;
      float g = (1.-smoothstep(.33,1.,r))*.45 + (1.-smoothstep(.33,.5,r))*.25;
      gl_FragColor = vec4(vec3(.92,.93,.96)*g*.34,1.);
    }`).position.copy(earth.position);

  let previous = 0;
  stage.tick.push((time, p, dt) => {
    if (stage.ctx.film) moon.rotation.y = .32 + p * .95 + stage.ctx.seconds * .036;
    else moon.rotation.y += .0001 * TAU * Math.min(1 + Math.abs(p - previous) * 3000, 13.043)
      * (dt / 16) + drag.velocity;
    drag.velocity *= .92;
    previous = p;
  });
  particles(stage, 100, [7, -11, 1, -26, -12], [.2, .6], .42, .85, .35, 7);
  particles(stage, 1200, [10, -12, 3, -30, -8], [.015, .04], .35, .5, .5);
  stage.shot.flights.forEach((coords, index) => {
    const path = curve(coords), lap = rand(16, 22), b = basis();
    const birds = repeat(50, () => ({
      across: spread(.5), vertical: spread(.35), forward: spread(.6),
      jitter: spread(.06), size: rand(.22, .34)
    }));
    const mesh = flock(stage, 'goose', birds.length, .14, 11);
    stage.tick.push(time => {
      const base = fract(time / lap + index * .33);
      birds.forEach((bird, i) => {
        const t = fract(base + bird.jitter);
        path.getPointAt(t, b.p);
        path.getTangentAt(t, b.x);
        b.orient();
        const size = bird.size * clamp(Math.min(t, 1 - t) / .08);
        b.place(mesh, i, size, bird.across, bird.vertical, bird.forward);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });
}
