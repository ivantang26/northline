import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { TAU, clamp, curve, v3 } from './math.mjs';
import { target } from './targets.mjs';

// A separate time mapping for gaze and camera allows the camera to pause or turn
// without tying its rotation to the curvature of the flight path.
function track(marks, focal) {
  const state = { t: marks[0][0], f: focal?.[0][0] };
  const timeline = gsap.timeline({ paused: true });
  for (let i = 1; i < marks.length; ++i) {
    const next = { t: marks[i][0], duration: marks[i][1] - marks[i-1][1],
      ease: marks.length > 2 ? 'camInOut' : 'none' };
    if (focal) next.f = (focal[i] || focal[0])[0];
    timeline.to(state, next);
  }
  return progress => { timeline.progress(progress); return state; };
}

export function makeStage(ctx, shot, index) {
  const { renderer, layers, sections, intro, smooth0, smooth1, touch, viewport } = ctx;
  const tmpEuler = new THREE.Euler(), tmpQuat = new THREE.Quaternion();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, viewport.aspect, .012, 4500);
  camera.filmGauge = 100;
  const eyePath = curve(shot.camera), gazePath = curve(shot.target);
  const eyeTrack = track(shot.cameraMarks, shot.focal), gazeTrack = track(shot.targetMarks);
  const gaze = v3(), offset = v3(), driftRotation = new THREE.Quaternion();
  const driver = { scrollPosition: 0 };
  const layer = layers[index];
  const timeline = gsap.timeline({ paused: true });
  gsap.set(layer, { autoAlpha: index === 0 ? 1 : 0 });
  timeline.to(driver, { scrollPosition: 1, duration: 1, ease: 'none' }, 0)
    .set(layer, { autoAlpha: 1 }, .001);
  if (index !== 3) timeline.set(layer, { autoAlpha: 0 }, .999);
  const trigger = ScrollTrigger.create({
    animation: timeline, trigger: sections[index], scrub: 1.5, start: shot.start, end: shot.end
  });

  const stage = {
    index, scene, camera, ctx, timeline, trigger, buffer: target(viewport), shot, driver, tick: [], blocks: [],
    get camPath() { return driver.scrollPosition * shot.limit; },
    render(time, dt) {
      const p = this.camPath;
      const eye = eyeTrack(p), focus = gazeTrack(p);
      camera.setFocalLength(eye.f);
      eyePath.getPointAt(clamp(eye.t), camera.position);
      gazePath.getPointAt(clamp(focus.t), gaze);
      // The two exports cross during the straight retreat. Keep facing the birds
      // until the camera starts its deliberate turn beneath the owls.
      if (index === 3 && p < .8) gaze.z = Math.max(gaze.z, camera.position.z + .25);
      camera.lookAt(gaze);
      if (index === 0) camera.translateZ(intro.z);
      if (index === 1) camera.translateZ(2.5 * (1 - clamp(driver.scrollPosition / .3)));
      if (!touch || ctx.film) {
        if (shot.drift) {
          const wave = (freq, seed) => {
            const a = time * .8 * freq * TAU;
            return (.52 * Math.sin(a + seed) + .31 * Math.sin(a * 1.97 + seed * 2.3)
              + .17 * Math.sin(a * 3.91 + seed * 4.1));
          };
          offset.set(wave(.29, 4), wave(.29, 7), wave(.29, 9)).multiplyScalar(.082);
          camera.position.add(offset.applyQuaternion(camera.quaternion));
          tmpEuler.set(wave(.1, 2) * .046, wave(.1, 5) * .046, wave(.1, 8) * .046);
          camera.quaternion.multiply(driftRotation.setFromEuler(tmpEuler));
        }
        camera.translateZ(-shot.pivot);
        camera.quaternion.multiply(tmpQuat.setFromEuler(tmpEuler.set(smooth0.y * .024, -smooth0.x * .024, 0)));
        camera.rotateZ((smooth0.x - smooth1.x) * -.05);
        camera.translateZ(shot.pivot);
        if (ctx.film && index === 3) {
          const turn = THREE.MathUtils.smoothstep(p, .91, .985);
          camera.rotateY(-.05 * turn);
          camera.translateZ(.18 * turn);
        }
      }
      for (const update of this.tick) update(time, p, dt);
      renderer.setRenderTarget(this.buffer);
      renderer.render(scene, camera);
    }
  };
  return stage;
}
