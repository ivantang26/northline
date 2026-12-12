import { gsap } from 'gsap';
import { $ } from './dom.mjs';

export function navigation(ctx, lenis, takeControl) {
  const menu = $('#menu'), toggle = $('#open');
  const close = after => {
    toggle.setAttribute('aria-expanded', 'false');
    gsap.to(menu, { opacity: 0, duration: .5, ease: 'customInOut', overwrite: true,
      onComplete() {
        menu.close();
        lenis.start();
        after?.();
      }
    });
  };
  toggle.onclick = () => {
    takeControl();
    menu.showModal();
    toggle.setAttribute('aria-expanded', 'true');
    lenis.stop();
    gsap.to(menu, { opacity: 1, duration: .5, ease: 'customInOut', overwrite: true });
  };
  $('#close').onclick = () => close();
  menu.oncancel = e => { e.preventDefault(); close(); };
  menu.onclick = e => { if (e.target === menu) close(); };
  for (const link of document.querySelectorAll('a[href^="#"]')) {
    link.onclick = e => {
      e.preventDefault();
      takeControl();
      if (!ctx.intro.unlocked) return;
      const go = () => {
        const offset = link.hash === '#journey' ? ctx.viewport.h : 0;
        lenis.scrollTo($(link.hash).offsetTop + offset, { duration: 2.5 });
      };
      if (menu.open) close(go);
      else go();
    };
  }
}

export function pointerEvents(ctx, { transitions, fluid }) {
  const { mouse, drag } = ctx;
  const canvas = $('#view');
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || transitions[0].p.value < .5 || transitions[1].p.value > .5) return;
    drag.x = e.clientX;
    drag.id = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
  });
  window.addEventListener('pointermove', e => {
    if (!e.isPrimary || ctx.film) return;
    const { w, h } = ctx.viewport;
    mouse.set(e.clientX / w * 2 - 1, 1 - e.clientY / h * 2);
    if (e.pointerType !== 'touch') fluid.add(e.clientX, e.clientY, e.movementX, e.movementY);
    if (drag.id === e.pointerId) {
      drag.velocity += (e.clientX - drag.x) * .0004;
      drag.x = e.clientX;
    }
  }, { passive: true });
  const release = () => { drag.id = null; };
  canvas.addEventListener('lostpointercapture', release);
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  window.addEventListener('blur', () => { release(); mouse.set(0, 0); });
}

export function playIntro(ctx, lenis, stages) {
  const { intro } = ctx;
  const sequence = gsap.timeline({ defaults: { ease: 'expo.out' } });
  sequence.to(intro, { z: 0, duration: 3 }, 0)
    .to(intro, { progress: .5, duration: 2.5 }, .5)
    .call(() => {
      intro.unlocked = true;
      $('header').inert = false;
      document.documentElement.classList.remove('locked');
      lenis.start();
      lenis.resize();
    }, [], 2)
    .call(() => {
      if (stages[0].camPath > .19) { intro.prompt = 1; return; }
      gsap.fromTo('#prompt', { y: '4rem' }, { y: '0rem', duration: 1.5, ease: 'expo.out' });
      gsap.to(intro, { prompt: 1, duration: 1.5, ease: 'expo.out' });
    }, [], 3);
}
export function revealPage(ctx, lenis, stages) {
  const loader = $('#loader');
  gsap.timeline({ delay: .9, defaults: { duration: .3, ease: 'power3.inOut' } })
    .to('.meter', { autoAlpha: 0, duration: .8 }, .8)
    .to('.meter', { scale: .98, duration: .9 }, .8)
    .to(loader, { autoAlpha: 0, duration: .75 }, 1)
    .call(playIntro, [ctx, lenis, stages], 1)
    .set(loader, { pointerEvents: 'none', inert: true }, 1.5)
    .set(loader, { display: 'none' }, 1.76);
}
