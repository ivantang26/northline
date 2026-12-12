import { pointer } from './pointer.mjs';

export const duration = 7;
export const fps = 60;
export const frames = duration * fps;

// Seconds to distance along each exported path. The screen recording accelerates
// unevenly, so the cameras, transitions and titles have independent cues.
const cameras = [
  [[0,0],[1.13,0],[1.24,.035],[1.34,.14],[1.42,.244],[1.5,.357],[1.6,.535],[1.68,.6]],
  [[0,0],[1.56,0],[1.6,.037],[1.7,.095],[1.82,.161],[2,.202],[2.16,.273],
   [2.3,.42],[2.48,.589],[2.6,.634],[2.7,.674],[2.8,.708],[2.9,.742],[3,.78],[3.18,.82]],
  [[0,0],[2.96,0],[3.1,.107],[3.2,.264],[3.3,.39],[3.4,.497],[3.5,.572],
   [3.6,.643],[3.7,.689],[3.8,.727],[3.86,.766],[3.9,.794],[4,.854],[4.1,1]],
  [[0,0],[3.69,0],[3.8,.02],[3.9,.044],[4,.095],[4.1,.191],[4.2,.323],
   [4.3,.433],[4.4,.544],[4.5,.658],[4.6,.755],[4.7,.833],[4.8,.909],[4.9,.96],[5,.99],[7,.99]]
];

const blends = [
  [[0,0],[1.535,0],[1.6,.387],[1.667,1]],
  [[0,0],[2.88,0],[2.9,.045],[3,.4],[3.1,.82],[3.2,.956],[3.31,1]],
  [[0,0],[3.57,0],[3.6,.036],[3.7,.105],[3.8,.185],[3.9,.41],[3.96,.658],[4,.868],[4.06,1]]
];

// Title values are normalised GSAP timeline positions, with .5 fully legible.
const captions = {
  landing:   [[0,.43],[.65,.50],[1.16,.55],[1.24,.652],[1.32,.837],[1.38,1]],
  intro:     [[0,0],[1.395,0],[1.46,.36],[1.51,.50],[1.56,.666],[1.62,1]],
  project:   [[0,0],[1.58,0],[1.693,.50],[1.719,.5],[1.78,1]],
  flyways:   [[0,0],[2.565,0],[2.69,.5],[2.89,.5],[2.965,1]],
  capture:   [[0,0],[3.076,0],[3.19,.5],[3.995,.5],[4.06,1]],
  ice:       [[0,0],[3.77,0],[3.89,.5],[4,.5],[4.06,1]],
  formation: [[0,0],[4.455,0],[4.51,.5],[4.553,.5],[4.61,1]],
  finish:    [[0,0],[4.742,0],[4.806,.5],[7,.5]]
};

// Monotone cubic Hermite interpolation preserves holds without overshooting the endpoints.
function sample(keys, t, channel = 1) {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1][0] < t) i++;
  if (i === keys.length - 1 || t <= keys[i][0]) return keys[i][channel];
  const slope = j => (keys[j+1][channel] - keys[j][channel]) / (keys[j+1][0] - keys[j][0]);
  function tangent(j) {
    if (j === 0) return slope(0);
    if (j === keys.length - 1) return slope(j-1);
    const a = slope(j-1), b = slope(j);
    return a*b <= 0 ? 0 : 2*a*b / (a+b);
  }
  const dt = keys[i+1][0] - keys[i][0], u = (t-keys[i][0])/dt;
  const a = keys[i][channel], b = keys[i+1][channel];
  return a + (b-a)*u*u*(3-2*u) + dt*u*(1-u)*((1-u)*tangent(i)-u*tangent(i+1));
}

export function atTime(seconds) {
  const t = Math.min(duration, Math.max(0, seconds));
  const titles = {};
  for (const [key, marks] of Object.entries(captions)) titles[key] = sample(marks,t);
  return {
    seconds: t, paths: cameras.map(keys => sample(keys,t)), blends: blends.map(keys => sample(keys,t)),
    titles, x: sample(pointer,t*fps)/1440, y: sample(pointer,t*fps,2)/810
  };
}

export function stageFilm(ctx, stages, pipeline) {
  const timelines = [...stages, ...pipeline.transitions];
  for (const {trigger} of timelines) trigger.disable(false);
  const pointerIcon = document.querySelector('#film-pointer');
  const root = document.documentElement;
  root.classList.add('film');
  document.querySelector('header').inert = false;
  Object.assign(ctx.intro, { unlocked: true, z: 0, progress: .5, prompt: 0 });
  let last;
  function seek(seconds) {
    const cue = atTime(seconds);
    ctx.titles = cue.titles;
    ctx.seconds = cue.seconds;
    ctx.clock.value = 4 + cue.seconds;
    for (const [i, stage] of stages.entries()) {
      stage.timeline.progress(cue.paths[i] / stage.shot.limit);
      // The two titles can overlap the wipe even when the camera is at rest.
      ctx.layers[i].style.opacity = '1';
      ctx.layers[i].style.visibility = 'visible';
    }
    pipeline.transitions.forEach((transition, i) => transition.timeline.progress(cue.blends[i]));
    const { w, h } = ctx.viewport;
    pointerIcon.style.transform = `translate3d(${cue.x*w}px, ${cue.y*h}px, 0)`;
    const dt = last ? seconds - last.seconds : 0;
    if (dt > 0 && dt < .1) {
      // The recorded pointer travels 28 pixels per frame. Limit the impulse to
      // keep the moon's limb round once the pointer has come to rest.
      const strength = .075 * Math.min(1, 1 / (fps * dt));
      pipeline.fluid.add(cue.x*w, cue.y*h, (cue.x-last.x)*w*strength, (cue.y-last.y)*h*strength);
    } else if (last) pipeline.fluid.resize();
    // Sample lagged positions directly so camera parallax is the same at any refresh rate.
    const a = atTime(seconds-.19), b = atTime(seconds-.25);
    ctx.smooth0.set(2*a.x-1, 1-2*a.y);
    ctx.smooth1.set(2*b.x-1, 1-2*b.y);
    pipeline.paint(1000/fps);
    last = cue;
  }

  function release(lenis) {
    if (!ctx.film) return;
    ctx.film = false;
    root.classList.remove('film','locked');
    ctx.intro.prompt = 1;
    const active = last.blends.filter(n => n >= 1).length;
    const stage = stages[active];
    const pos = stage.trigger.start + stage.driver.scrollPosition*(stage.trigger.end-stage.trigger.start);
    lenis.start();
    lenis.resize();
    lenis.scrollTo(pos, { immediate: true });
    for (const {trigger, timeline} of timelines) {
      trigger.enable(false);
      trigger.update();
      trigger.getTween()?.progress(1);
      timeline.progress(trigger.progress);
    }
    ctx.layers.forEach((layer,i) => {
      const show = i === 0 ? stages[i].camPath < .599 : stages[i].camPath > 0;
      layer.style.opacity = show ? '1' : '0';
      layer.style.visibility = show ? 'visible' : 'hidden';
    });
  }
  return { seek, release };
}
