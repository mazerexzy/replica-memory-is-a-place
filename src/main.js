import '@fontsource/courier-prime/400.css';
import '@fontsource/libre-caslon-text/400.css';
import '@fontsource-variable/inter';
import './style.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { World } from './world.js';
import { FRAGRANCES } from './data.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const TAU = Math.PI * 2;

document.body.classList.add('loading');
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

/* ---------- content ---------- */

$('#mem').innerHTML = FRAGRANCES.map(
  (f) => `
  <div class="m">
    <div class="m__left">
      <p class="muted">${f.no} / 04</p>
      <h2 class="name">${f.name}</h2>
      <p class="muted">${f.place}, ${f.year}</p>
      <p class="story">${f.line}</p>
    </div>
    <div class="m__right">
      <dl>
        <dt>Top</dt><dd>${f.notes[0]}</dd>
        <dt>Heart</dt><dd>${f.notes[1]}</dd>
        <dt>Base</dt><dd>${f.notes[2]}</dd>
      </dl>
    </div>
  </div>`
).join('');
$('#names').innerHTML = FRAGRANCES.map((f) => `<div class="cn"><b>${f.name}</b><span>${f.place}, ${f.year}</span></div>`).join('');

const mems = $$('.m');
const names = $$('.cn');

/* ---------- start ---------- */

async function start() {
  await Promise.all([
    document.fonts.load('800 100px "Inter Variable"'),
    document.fonts.load('700 50px "Inter Variable"'),
    document.fonts.load('400 50px "Courier Prime"'),
    document.fonts.load('400 50px "Libre Caslon Text"'),
  ]);

  const world = new World($('#gl'));
  world.init();
  const S = world.S;

  const lenis = new Lenis({ lerp: 0.08 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);

  // quiet entrance
  gsap.set('.hero', { autoAlpha: 1 });
  gsap.timeline({ onComplete: () => document.body.classList.remove('loading') })
    .to('#veil', { autoAlpha: 0, duration: 1.6, ease: 'power2.inOut' })
    .from(S, { cz: 16, cy: 2.8, duration: 2.6, ease: 'power3.out' }, 0)
    .from('.hero > *, .top', { autoAlpha: 0, y: 8, duration: 1.2, stagger: 0.08, ease: 'power2.out' }, 0.8);

  /* ---------- scroll timeline: 1 unit = 1vh ---------- */
  const tl = gsap.timeline({
    defaults: { ease: 'none' },
    scrollTrigger: { trigger: '#scroll', start: 'top top', end: 'bottom bottom', scrub: 1 },
  });
  const show = (el, at, d = 18) => tl.fromTo(el, { autoAlpha: 0, y: 10 }, { autoAlpha: 1, y: 0, duration: d, ease: 'power1.out' }, at);
  const hide = (el, at, d = 14) => tl.fromTo(el, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -10, duration: d, ease: 'power1.in', immediateRender: false }, at);

  // hero -> memories
  hide('.hero', 15, 25);
  tl.to(S, { neutral: 0, duration: 40, ease: 'power1.inOut' }, 60);
  tl.set('#mem', { autoAlpha: 1 }, 0);
  show(mems[0], 95);

  // memories: a full turn hides the label swap
  const step = 110;
  for (let i = 0; i < 3; i++) {
    const at = 185 + i * step;
    hide(mems[i], at - 5);
    tl.to(S, { mem: i + 1, duration: 50, ease: 'power1.inOut' }, at);
    tl.to(S, { rotY: TAU * (i + 1), duration: 50, ease: 'power2.inOut' }, at);
    show(mems[i + 1], at + 38);
  }

  // details
  const D = 500;
  hide(mems[3], D);
  tl.to(S, { neutral: 1, sway: 0, duration: 40 }, D);
  tl.to(S, { cx: 0.7, cy: 3.35, cz: 4.6, tx: 0, ty: 3.25, duration: 60, ease: 'power2.inOut' }, D + 5);
  show('.detail--a', D + 55);
  hide('.detail--a', D + 115);
  tl.to(S, { cx: 1.4, cy: 1.6, cz: 7.6, tx: 1.25, ty: 1.45, duration: 60, ease: 'power2.inOut' }, D + 120);
  show('.detail--b', D + 170);
  hide('.detail--b', D + 225);

  // collection
  const C = 740;
  tl.to(S, { cx: 0, cy: 2.4, cz: 19, tx: 0, ty: 1.7, duration: 60, ease: 'power2.inOut' }, C);
  tl.to(S, { bx: 1.5 * 2.45, duration: 60, ease: 'power2.inOut' }, C);
  tl.to(S, { shelf: 1, sway: 1, duration: 70, ease: 'power1.out' }, C + 15);
  show('.coll', C + 60, 20);
  show('.foot', C + 120, 20);
  tl.set({}, {}, 900);

  /* nav */
  $$('[data-goto]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      lenis.scrollTo((+a.dataset.goto / 100) * window.innerHeight, { duration: 2 });
    })
  );

  /* per frame */
  gsap.ticker.add((time, deltaMs) => {
    world.update(Math.min(deltaMs / 1000, 0.05), time);
    if (S.shelf > 0.01) {
      world.collection.forEach((b, i) => {
        const p = world.toScreen(b.root.position.x, -0.25, b.root.position.z);
        names[i].style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, 0)`;
        names[i].classList.toggle('muted', world.hovered >= 0 && world.hovered !== i);
      });
      document.body.style.cursor = world.hovered >= 0 ? 'pointer' : '';
    }
  });
}

start();
