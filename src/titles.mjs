import { gsap } from 'gsap';
import { range } from './math.mjs';
import { $ } from './dom.mjs';

// Re-measure actual lines after the font loads and at each viewport change.
// The explicit breaks on the large headings are preserved.
const originals = new WeakMap();
function splitLines(element) {
  if (!originals.has(element)) originals.set(element, element.innerHTML);
  element.innerHTML = originals.get(element);
  let lines;
  if (element.querySelector('br')) lines = element.innerHTML.split('<br>');
  else {
    const words = element.textContent.split(' ');
    element.replaceChildren(...words.flatMap(word => {
      const span = document.createElement('span');
      span.textContent = word;
      return [span, ' '];
    }));
    const rows = new Map();
    for (const span of element.children) {
      const y = span.offsetTop;
      rows.set(y, [...(rows.get(y) || []), span.textContent]);
    }
    lines = [...rows.values()].map(row => row.join(' '));
  }
  element.setAttribute('aria-label', lines.join(' '));
  element.replaceChildren(...lines.map(line => {
    const row = document.createElement('span'), text = document.createElement('span');
    row.className = 'line';
    text.textContent = line;
    row.append(text);
    return row;
  }));
  return element.querySelectorAll('.line > span');
}

export function buildText(ctx, stages) {
  const { intro } = ctx;
  for (const stage of stages) {
    for (const block of stage.blocks) block.tl.revert();
    stage.blocks.length = 0;
  }
  function block(index, marker, name, enter, leave, hold = 0) {
    const stage = stages[index], s = stage.shot.ui[marker][1];
    const element = $('#' + name), inner = element.querySelector('.inner');
    const tl = gsap.timeline({ paused: true });
    const fadeUp = (selector, at) => {
      const lines = splitLines(element.querySelector(selector));
      tl.fromTo(lines, { y: 30, opacity: 0 },
        { opacity: 1, y: 0, duration: 1, stagger: .1, ease: 'customInOut' }, at);
    };
    if (index === 0) {
      tl.fromTo(inner, { scale: .8 }, { scale: 1.1, duration: 1, ease: 'none' }, 0)
        .fromTo(inner, { opacity: 0 }, { opacity: 1, duration: .333, ease: 'none' }, 0)
        .to(inner, { opacity: 0, duration: .333, ease: 'none' }, .666);
    } else {
      fadeUp('h2', 0);
      if (name === 'project') {
        fadeUp('.subtitle', .6);
        fadeUp('.copy', .7);
        tl.fromTo('#project .actions', { opacity: 0 }, { opacity: 1, duration: .5 }, .8);
      } else if (name === 'finish') {
        tl.fromTo('#finish .actions', { opacity: 0 }, { opacity: 1, duration: .2 }, .4);
      } else if (name !== 'capture') fadeUp('.copy', .2);
      const half = tl.duration();
      tl.addLabel('half', half);
      if (name === 'capture') tl.to(inner, { yPercent: -100, duration: half, ease: 'sine.in' }, half);
      else tl.to(inner, { opacity: 0, duration: half, ease: 'none' }, half);
    }
    let last = -1;
    stage.blocks.push({
      tl,
      update(cam) {
        let f = .5 * (range(cam, s - enter, s) + range(cam, s + hold, s + hold + leave));
        if (ctx.film) f = ctx.titles[name];
        if (name === 'landing') {
          if (!intro.unlocked) f = intro.progress;
          const opacity = intro.prompt * (1 - range(f, .666, .966));
          const prompt = $('#prompt');
          prompt.style.visibility = opacity ? 'visible' : 'hidden';
          prompt.style.opacity = opacity;
        }
        if (f === last) return;
        last = f;
        tl.progress(f);
        element.style.visibility = f > 0 && f < 1 ? 'visible' : 'hidden';
        element.inert = f < .24 || f > .92;
      }
    });
  }
  block(0, 0, 'landing', .2, .2);
  block(0, 1, 'intro', .18, .13);
  block(1, 0, 'project', .05, .03, .03);
  block(1, 5, 'flyways', .1, .02, .03);
  block(2, 0, 'capture', .2, .6);
  block(2, 1, 'ice', .1, .03, .05);
  block(3, 2, 'formation', .05, .05, .03);
  block(3, 4, 'finish', .05, .01, 1);
}
