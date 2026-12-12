import * as THREE from 'three';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { CustomEase } from 'gsap/CustomEase.js';
import { $, showError } from './dom.mjs';
import { clamp, uniform } from './math.mjs';
import { shots } from './paths.mjs';
import { loadAssets } from './assets.mjs';
import { makeStage } from './stage.mjs';
import { buildVortex } from './scenes/vortex.mjs';
import { buildMoon } from './scenes/moon.mjs';
import { buildDawn } from './scenes/dawn.mjs';
import { buildJourney } from './scenes/journey.mjs';
import { createPipeline } from './pipeline.mjs';
import { buildText } from './titles.mjs';
import { navigation, pointerEvents, revealPage } from './controls.mjs';
import { duration, fps, frames, stageFilm } from './film.mjs';

history.scrollRestoration = 'manual';
window.scrollTo(0, 0);
const query = new URLSearchParams(location.search);
const frameMode = query.has('frame');

function measure(ctx) {
  const w = innerWidth, h = innerHeight, phone = w < 744;
  const dpr = Math.min(devicePixelRatio, phone ? 1.75 : 1.5);
  Object.assign(ctx.viewport, { w, h, aspect: w/h, dpr, phone });
  ctx.ratio.value = w/h;
  ctx.pixelScale.value = h*dpr*.5;
  ctx.renderer.setPixelRatio(dpr);
  ctx.renderer.setSize(w,h,false);
  const lens = $('#lens').getBoundingClientRect();
  ctx.origin.set(lens.left/w, 1-lens.top/h);
}

async function main() {
  gsap.registerPlugin(ScrollTrigger, CustomEase);
  CustomEase.create('camInOut','M0,0 C0.1,0 0.1,0.1 0.5,0.5 0.9,0.9 0.9,1 1,1');
  CustomEase.create('customInOut','M0,0 C0.32,0.02 0,1 1,1');
  gsap.ticker.lagSmoothing(0);
  const lenis = new Lenis({ duration: 2, easing: t => 1 - (1-t)**3, smoothWheel: true });
  lenis.stop();
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t*1000));

  const canvas = $('#view');
  const context = canvas.getContext('webgl2', {
    antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: frameMode
  });
  if (!context || !context.getExtension('EXT_color_buffer_float')) {
    showError('This journey needs WebGL 2. Enable graphics acceleration in your browser and try again.');
    return;
  }
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: false });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  canvas.addEventListener('webglcontextrestored', () => location.reload());
  const ctx = {
    renderer, assets: await loadAssets(), viewport: {},
    layers: [...document.querySelectorAll('.layer')], sections: [...document.querySelectorAll('main section')],
    touch: matchMedia('(pointer: coarse)').matches, film: query.has('film') || frameMode,
    clock: uniform(0), ratio: uniform(1), pixelScale: uniform(1), seconds: 0,
    origin: new THREE.Vector2(), mouse: new THREE.Vector2(), smooth0: new THREE.Vector2(), smooth1: new THREE.Vector2(),
    drag: { id: null, x: 0, velocity: 0 }, intro: { z: 3, progress: 0, unlocked: false, prompt: 0 }
  };
  await document.fonts.ready;
  measure(ctx);
  const stages = shots.map((shot,i) => makeStage(ctx, shot, i));
  [buildVortex, buildMoon, buildDawn, buildJourney].forEach((build,i) => build(stages[i]));
  const pipeline = createPipeline(ctx, stages);
  if (ctx.film) document.documentElement.classList.add('film');
  buildText(ctx, stages);
  ScrollTrigger.refresh();
  const film = ctx.film && stageFilm(ctx, stages, pipeline);
  const takeControl = () => { if (ctx.film) film.release(lenis); };
  navigation(ctx, lenis, takeControl);
  pointerEvents(ctx, pipeline);
  let paused = false, elapsed = 0;
  if (ctx.film) {
    $('#loader').style.display = 'none';
    film.seek(0);
    if (frameMode) {
      // The exporter explicitly requests a complete frame, independent of GPU speed.
      window.renderFrame = frame => {
        if (!Number.isInteger(frame) || frame < 0 || frame >= frames) throw new RangeError('Invalid frame');
        film.seek(frame / fps);
      };
      window.renderFrame(Number(query.get('frame')));
      return;
    }
    for (const event of ['wheel','touchstart']) {
      window.addEventListener(event, takeControl, { capture: true, passive: true, once: true });
    }
    window.addEventListener('keydown', event => {
      if (!ctx.film || event.target.closest('a, button')) return;
      if (event.code === 'Space') {
        event.preventDefault();
        paused = !paused;
      } else if (['ArrowDown','ArrowUp','Home','End','PageDown','PageUp'].includes(event.code)) takeControl();
    });
  } else {
    pipeline.paint(16);
    revealPage(ctx,lenis,stages);
  }

  function resize() {
    measure(ctx);
    const { w, h, aspect, dpr } = ctx.viewport;
    for (const stage of stages) {
      stage.camera.aspect = aspect;
      stage.camera.updateProjectionMatrix();
      stage.buffer.setSize(Math.floor(w*dpr), Math.floor(h*dpr));
    }
    pipeline.buffer.setSize(Math.floor(w*dpr), Math.floor(h*dpr));
    pipeline.fluid.resize();
    buildText(ctx, stages);
    lenis.resize();
    ScrollTrigger.refresh();
    if (ctx.film) {
      pipeline.transitions[2].timeline.invalidate();
      film.seek(elapsed);
    }
  }
  window.addEventListener('resize', () => {
    gsap.killTweensOf(resize);
    gsap.delayedCall(.12, resize);
  });
  let lastTime = performance.now();
  document.addEventListener('visibilitychange', () => { lastTime = performance.now(); });
  gsap.ticker.add((time,delta) => {
    if (document.hidden) return;
    if (ctx.film) {
      const now = performance.now();
      if (!paused) {
        elapsed = (elapsed + (now-lastTime)/1000) % duration;
        film.seek(elapsed);
      }
      lastTime = now;
    } else {
      const dt = Math.min(delta,80);
      ctx.clock.value += dt/1000;
      ctx.smooth0.lerp(ctx.mouse,clamp(.032*dt/16));
      ctx.smooth1.lerp(ctx.mouse,clamp(.025*dt/16));
      pipeline.paint(dt);
    }
  });
}

main().catch(error => {
  console.error(error);
  document.documentElement.classList.remove('film');
  $('#loader').style.display = 'grid';
  showError('The journey couldn’t load. Check the project files and try again.');
});
