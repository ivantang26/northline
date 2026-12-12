import * as THREE from 'three';
import { formations } from '../paths.mjs';
import { rand, spread, TAU, range, repeat, uniform, v3 } from '../math.mjs';
import { dome, light, gradientSky, particles, flock, basis } from '../drawing.mjs';

// IV. Retreat through the crystal field and the three exported bird formations.
export function buildJourney(stage) {
  const { assets, origin, viewport } = stage.ctx;
  const { scene } = stage;
  const up = v3(0, 1, 0), right = v3(1, 0, 0);
  scene.fog = new THREE.Fog(0x2b292c, 6, 60);
  gradientSky(stage, [0x3a373b, 0x5f5b60, 0x1c1a1c, 0x3a383c], [.2, .35, 1], 4);
  dome(stage, 800, `
    uniform sampler2D uCloud;
    void main(){
      vec3 dir = normalize(vWorld-cameraPosition);
      vec2 uv = dir.xz/(abs(dir.y)+.35)*.35+.5+vec2(uTime*.002,0.);
      vec3 cloud = texture2D(uCloud,uv).rgb*.62;
      float alpha = smoothstep(-.05,.25,dir.y)*.55 + (1.-smoothstep(-.35,.05,dir.y))*.25;
      gl_FragColor = vec4(cloud,alpha);
    }`, { uCloud: uniform(assets.sky) }, true);
  scene.add(new THREE.HemisphereLight(0xf1f2f6, 0x9d9ba3, 2.5));
  light(stage, 0xffffff, 1.6, -.4, 1, -.6);

  const reveal = (p, start) => .5 - .5 * Math.cos(Math.PI * range(p, start, start + .08));
  function group(name, start, scale, amp, frequency, glide) {
    const { quaternion, rows } = formations[name];
    const mesh = flock(stage, name, rows.length, amp, frequency);
    const q = new THREE.Quaternion(...quaternion).normalize();
    if (name !== 'goose') q.multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI));
    const b = basis();
    b.x.copy(right).applyQuaternion(q);
    b.orient();
    const phases = rows.map(() => rand(0, TAU));
    mesh.material.transparent = true;
    mesh.material.forceSinglePass = true;
    stage.tick.push((time, p) => {
      const opacity = reveal(p, start);
      mesh.visible = opacity > 0;
      if (!mesh.visible) return;
      mesh.material.opacity = opacity;
      mesh.material.depthWrite = opacity > .98;
      rows.forEach(([x, y, z, size], i) => {
        const phase = phases[i];
        b.p.set(x, y, z);
        b.place(mesh, i, size * scale, 0, Math.sin(time * .6 + phase * 2) * glide * .4,
          Math.sin(time * .35 + phase) * glide);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }
  group('bunting', .42, 1.7, .2, 24, .12);
  group('goose', .62, .33, .13, 10, .2);
  group('owl', .78, 14, .035, 2.2, .25);

  const maps = repeat(4, i => {
    const map = assets.crystals.clone();
    map.repeat.set(.5, .5);
    map.offset.set((i % 2) * .5, Math.floor(i / 2) * .5);
    map.needsUpdate = true;
    return map;
  });
  function crystal(i, scale, x, y, z) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: maps[i % 4], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    scene.add(sprite);
    return sprite;
  }
  const main = crystal(2, 2.6, 0, -6, 39.6839);
  const dust = repeat(46, i => {
    const z = rand(30, 80), angle = rand(0, TAU), r = rand(.9, 4.5) * (z - 22) / 25;
    const y = -6 + .7 * r * Math.sin(angle);
    return { sprite: crystal(i, rand(.2, .75), Math.cos(angle) * r, y, z), y, spin: spread(.15), angle };
  });
  const lens = crystal(2, 1.9, 0, -6, 55.1432 + 9);
  const aligned = v3();
  stage.tick.push((time, p) => {
    const hh = 9 * 50 / Math.max(viewport.aspect, 1) / 80;
    const x = (origin.x * 2 - 1) * hh * viewport.aspect, y = (origin.y * 2 - 1) * hh;
    // Follow the optical axis during the hold, then release into world space.
    aligned.set(x, y, -9).applyQuaternion(stage.camera.quaternion).add(stage.camera.position);
    lens.position.set(-x, -6 + y, 55.1432 + 9)
      .lerp(aligned, stage.ctx.film ? 0 : 1 - THREE.MathUtils.smoothstep(p, .09, .23));
    lens.material.rotation = time * .06;
    main.material.rotation = -time * .08;
    for (const flake of dust) {
      flake.sprite.material.rotation = flake.angle + time * flake.spin;
      flake.sprite.position.y = flake.y + Math.sin(time * .45 + flake.angle) * .07;
    }
  });

  const motes = particles(stage, 3000, [8, -12, 0, -6, 62], [.01, .035], 0);
  const lines = [];
  for (let i = 0; i < 130; ++i) {
    const x = spread(8), y = rand(-12, 0), z = rand(-6, 66);
    lines.push(x, y, z, x, y, z + rand(1.5, 5));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  const wind = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({
    color: 0xd3d5db, transparent: true, opacity: 0, depthWrite: false
  }));
  scene.add(wind);
  stage.tick.push((time, p) => {
    const show = reveal(p, .37);
    wind.position.z = -(time * .8 % 8);
    wind.material.opacity = show * .12;
    motes.fade.value = show * .32;
    wind.visible = motes.points.visible = show > 0;
  });
}
