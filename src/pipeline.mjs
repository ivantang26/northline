import * as THREE from 'three';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import { $ } from './dom.mjs';
import { uniform } from './math.mjs';
import { target } from './targets.mjs';
import { createFluid } from './fluid.mjs';
import { circleReveal, lineWipe, magnify } from './shaders.mjs';

// Only render a second scene while a blend is in progress.
export function createPipeline(ctx, stages) {
  const { renderer, viewport, clock, ratio, origin, sections } = ctx;
  const screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  let transitions;
  function pass(fragmentShader, uniforms) {
    return new THREE.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
      fragmentShader: 'varying vec2 vUv;\n' + fragmentShader
    });
  }
  function draw(material, destination) {
    quad.material = material;
    renderer.setRenderTarget(destination);
    renderer.render(quad, screenCamera);
  }

  const fluid = createFluid(renderer, viewport, ratio, pass, draw);

  function makeTransition(shader, i, params) {
    const p = uniform(0);
    const uniforms = {
      uFrom: uniform(stages[i].buffer.texture), uTo: uniform(stages[i + 1].buffer.texture),
      uTime: clock, uProgress: p, uAspect: ratio
    };
    for (const [key, value] of Object.entries(params)) uniforms[key] = uniform(value);
    const material = pass(`
      uniform sampler2D uFrom, uTo;
      uniform float uTime, uProgress, uAspect;
      ${shader}`, uniforms);
    const timeline = gsap.timeline({ paused: true });
    if (i < 2) {
      timeline.to(p, { value: 1, duration: 1, ease: 'none' });
    } else {
      const stop = () => {
        const { w, h } = viewport;
        const diameter = $('#scope').offsetWidth;
        uniforms.uLensRadius.value = diameter / (2 * h) * (ctx.film ? .71 : 1);
        uniforms.uStop.value = Math.min(.9, diameter / (w > h ? w : h) * .5 * (w > h ? .78 : .87));
        return uniforms.uStop.value;
      };
      const ring = { scale: 1, rotation: 0, transformOrigin: '50% 50%', duration: .35, ease: 'customInOut' };
      timeline.fromTo(p, { value: 0 }, { value: stop, duration: .33, ease: 'sine.out' }, 0)
        .fromTo('#lens', { autoAlpha: 0, scale: 1 }, { autoAlpha: 1, duration: .1 }, 0)
        .fromTo('#cross', { scale: 0, transformOrigin: '50% 50%' }, { scale: 1, duration: .3 }, 0)
        .fromTo('#outer', { rotation: 33, scale: 0, transformOrigin: '50% 50%' }, ring, 0)
        .fromTo('#inner', { rotation: -33, scale: 0, transformOrigin: '50% 50%' }, { ...ring }, .05)
        .fromTo('#label', { autoAlpha: 0 }, { autoAlpha: 1, duration: .1 }, .2)
        .to('#label', { autoAlpha: 0, duration: .05 }, .5)
        .to('#lens', { autoAlpha: 0, duration: .1 }, .5)
        .to('#lens', { scale: 2, duration: .15, ease: 'sine.in' }, .5)
        .to(p, { value: 1, duration: .5, ease: 'sine.in' }, .5);
    }
    const trigger = ScrollTrigger.create({
      animation: timeline, scrub: 1.5, trigger: sections[i], endTrigger: sections[i + 1],
      start: i === 2 ? 'bottom top+=120%' : 'bottom top+=75%',
      end: i === 2 ? 'top top-=100%' : 'top top-=75%', invalidateOnRefresh: i === 2
    });
    return { material, p, trigger, timeline };
  }

  function composite() {
    transitions = [
      makeTransition(circleReveal, 0, { uRevealSmoothness: .4 }),
      makeTransition(lineWipe, 1, { uAngle: .23, uLineAnimationDuration: .98 }),
      makeTransition(magnify, 2, {
        uOrigin: origin, uLensRadius: .2, uStop: .1, uRevealSmoothness: .03, uDistortionToAmount: .6,
        uDistortionExponent: 2, uBeginUndistort: .35, uNoiseScale: 10, uNoiseStrength: .217,
        uNoiseSpeed: 1.793, uZoomMaxScale: 2, uZoomMinScale: .62, uZoomRadiusEndPoint: .457,
        uRippleAmplitude: .01, uRippleSpeed: 6, uRippleFrequency: 20, uRipplePadding: .02,
        uRippleSmoothness: .1, uStartUnripple: .7, uRippleStart: .2, uRippleShakeEnd: .5,
        uRippleShakeAmount: 10
      })
    ];
    const buffer = target(viewport);
    buffer.depthBuffer = false;
    const material = pass(`
      uniform sampler2D uInput, uVelocity;
      uniform float uTime, uVignette;
      float hash(vec2 p) {
        vec3 a = fract(vec3(p.xyx)*.1031);
        a += dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      void main(){
        vec2 flow = texture2D(uVelocity,vUv).xy;
        float speed = min(length(flow),1.);
        vec2 uv = vUv-flow/max(length(flow),.00001)*speed*.02;
        vec2 d = uv-.5;
        vec3 color = vec3(0.), total = vec3(0.);
        for(int k=0; k<5; ++k) {
          float t = float(k)*.25;
          vec3 weight = vec3(1.-t,1.-abs(t-.5)*2.,t);
          vec2 tap = .5+d*(1.-.032*1.46*dot(d,d)*t);
          color += texture2D(uInput,tap).rgb*weight;
          total += weight;
        }
        color = pow(max(color/total+speed*.035,vec3(0.)),vec3(1./2.2));
        float fade = 1.-smoothstep(.2,.85,length(d)*1.15);
        color = mix(vec3(14.,13.,15.)/255.,color,mix(1.,fade,uVignette));
        float grain = hash(gl_FragCoord.xy + fract(uTime*.781)*917.);
        vec3 soft = grain < .5 ? color-(1.-2.*grain)*color*(1.-color)
                               : color+(2.*grain-1.)*(sqrt(color)-color);
        gl_FragColor = vec4(mix(color,soft,.152),1.);
      }`, { uTime: clock, uInput: uniform(null), uVignette: uniform(0), uVelocity: fluid.velocity });
    return { buffer, material };
  }

  const post = composite();
  function paint(delta) {
    const dt = Math.min(delta, 80);
    for (const stage of stages) {
      for (const block of stage.blocks) block.update(stage.camPath);
    }
    fluid.step();
    let i = 0;
    while (i < transitions.length && transitions[i].p.value >= 1) ++i;
    const stage = stages[i], progress = transitions[i]?.p.value || 0;
    stage.render(clock.value, dt);
    let vignette = stage.shot.vignette, input = stage.buffer.texture;
    if (progress > 0 && progress < 1) {
      const next = stages[i + 1];
      next.render(clock.value, dt);
      draw(transitions[i].material, post.buffer);
      input = post.buffer.texture;
      vignette += (next.shot.vignette - vignette) * progress;
    }
    post.material.uniforms.uVignette.value = vignette;
    post.material.uniforms.uInput.value = input;
    draw(post.material, null);
  }

  return { paint, fluid, transitions, buffer: post.buffer };
}
