import './style.css';
import { Stage, portalSpot } from './stage.js';
import { Vortex } from './vortex.js';
import { SHOP, BATTERS, SAUCES, TOPPINGS, FLAVOURS, batterOf, sauceOf, toppingOf, money, priceOf } from './data.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { flavour: 0, batter: 'classic', sauce: 'chocolate', toppings: [...FLAVOURS[0].toppings] };
const nameOf = (f) => f.lines.join(' ');

// Both stay empty until the 3D has loaded. Every button already works before that.
let stage = null, vortex = null;

// ---- Buttons -----------------------------------------------------------------------------------

function button(parent, { id, label, price, dot, img, onClick }) {
  const b = document.createElement('button');
  b.type = 'button';
  b.dataset.id = id;
  if (dot) {
    const d = document.createElement('span');
    d.className = 'dot';
    d.style.setProperty('--lo', dot.color);
    d.style.setProperty('--hi', dot.thin);
    b.append(d);
  }
  if (img) b.append(Object.assign(document.createElement('i'), { className: 'pic' }));
  b.append(Object.assign(document.createElement(price ? 'b' : 'span'), { textContent: label }));
  if (price) b.append(Object.assign(document.createElement('small'), { textContent: price }));
  b.addEventListener('click', () => onClick(id));
  parent.append(b);
}

FLAVOURS.forEach((f, i) => button($('flavours'), { id: f.id, label: nameOf(f), dot: sauceOf(f.sauce), onClick: () => dive(i) }));
BATTERS.forEach((b) => button($('batters'), { id: b.id, label: b.name, onClick: pickBatter }));
SAUCES.forEach((s) => button($('sauces'), { id: s.id, label: s.name, dot: s, onClick: pickSauce }));
TOPPINGS.forEach((t) => button($('toppings'), { id: t.id, label: t.name, price: money(t.price), img: true, onClick: toggleTopping }));
FLAVOURS.forEach((f, i) => {
  const li = document.createElement('li'), b = document.createElement('button');
  b.type = 'button';
  b.append(
    Object.assign(document.createElement('b'), { textContent: nameOf(f) }),
    Object.assign(document.createElement('span'), { textContent: f.blurb }),
    Object.assign(document.createElement('strong'), { textContent: money(priceOf(f)) }),
  );
  b.addEventListener('click', () => dive(i, true));
  li.append(b);
  $('list').append(li);
});

// ---- Drawing the state -------------------------------------------------------------------------

function describe() {
  const extras = [state.sauce && `${sauceOf(state.sauce).name.toLowerCase()} sauce`, ...state.toppings.map((id) => toppingOf(id).name.toLowerCase())].filter(Boolean);
  const base = `${batterOf(state.batter).name} waffle`;
  if (!extras.length) return `${base}, plain`;
  return `${base} with ${extras.length > 1 ? `${extras.slice(0, -1).join(', ')} and ${extras.at(-1)}` : extras[0]}`;
}

function render() {
  const f = FLAVOURS[state.flavour], next = FLAVOURS[(state.flavour + 1) % FLAVOURS.length];
  const mark = (box, on) => { for (const b of $(box).children) b.setAttribute('aria-pressed', on(b.dataset.id)); };
  mark('flavours', (id) => id === f.id);
  mark('batters', (id) => id === state.batter);
  mark('sauces', (id) => id === state.sauce);
  mark('toppings', (id) => state.toppings.includes(id));
  const [a, b] = $('title').children;
  if (a.textContent !== f.lines[0]) { a.textContent = f.lines[0]; b.textContent = f.lines[1]; }
  $('blurb').textContent = f.blurb;
  $('next').textContent = `Fall into ${nameOf(next)}`;
  $('recipe').textContent = `${describe()}.`;
  $('total').textContent = money(priceOf(state));
  $('order').href = `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(orderText())}`;
}

function paint(sauceId) {
  const { theme } = sauceOf(sauceId);
  for (const k of ['bg', 'bg2', 'ink']) document.documentElement.style.setProperty(`--${k}`, theme[k]);
  theme.disc.forEach((c, i) => document.documentElement.style.setProperty(`--disc${i + 1}`, c));
  document.querySelector('meta[name=theme-color]').content = theme.bg;
  stage?.setTheme(sauceId);
}

// ---- Building a waffle -------------------------------------------------------------------------

function pickBatter(id) { stage?.finishArrival(); state.batter = id; stage?.setBatter(id); render(); }

function pickSauce(id) {
  stage?.finishArrival();
  state.sauce = state.sauce === id ? null : id; // pressing the chosen sauce again takes it off
  stage?.setSauce(state.sauce);
  if (state.sauce) paint(state.sauce);
  render();
}

function toggleTopping(id) {
  stage?.finishArrival();
  state.toppings = state.toppings.includes(id) ? state.toppings.filter((t) => t !== id) : [...state.toppings, id];
  syncToppings();
}
function syncToppings() {
  stage?.setToppings(state.toppings);
  stage?.orbit.set(state.toppings);
  render();
}

$('surprise').addEventListener('click', () => {
  stage?.finishArrival();
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const sauces = SAUCES.filter((s) => s.id !== state.sauce);
  state.sauce = pick(sauces).id;
  state.batter = pick(BATTERS).id;
  state.toppings = TOPPINGS.map((t) => [Math.random(), t.id]).sort((a, b) => a[0] - b[0]).slice(0, 3 + Math.floor(Math.random() * 3)).map((x) => x[1]);
  stage?.setBatter(state.batter);
  stage?.setSauce(state.sauce);
  paint(state.sauce);
  syncToppings();
});

$('clear').addEventListener('click', () => {
  stage?.finishArrival();
  state.sauce = null;
  state.toppings = [];
  stage?.setSauce(null);
  syncToppings();
});

function orderText() { return `Hi! I'd like to order: ${describe()}. Total ${money(priceOf(state))}.`; }
$('copy').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  let ok = true;
  try { await navigator.clipboard.writeText(orderText()); } catch {
    const t = Object.assign(document.createElement('textarea'), { value: orderText() });
    document.body.append(t);
    t.select();
    ok = document.execCommand('copy');
    t.remove();
  }
  b.textContent = ok ? 'Copied' : 'Could not copy';
  setTimeout(() => { b.textContent = 'Copy order'; }, 1600);
});

// ---- Falling between flavours ------------------------------------------------------------------

function dive(i, fromMenu = false) {
  if (vortex?.active) return;
  const f = FLAVOURS[i];
  const swap = () => {
    Object.assign(state, { flavour: i, batter: f.batter, sauce: f.sauce, toppings: [...f.toppings] });
    if (fromMenu || scrollY > innerHeight * 0.3) scrollTo({ top: 0, behavior: 'instant' });
    readScroll();
    paint(f.sauce);
    render();
    stage?.arrive(f);
  };
  if (!vortex) { swap(); return; }
  const { x, y } = fromMenu ? { x: innerWidth / 2, y: innerHeight / 2 } : stage.portal();
  // The hole opens over the portal, wherever the whirlpool started.
  const end = stage.portal();
  vortex.play({
    colors: sauceOf(f.sauce).swirl,
    size: stage.pixelRatio < 1 ? 820 : 1100,
    center: { x: x / innerWidth, y: y / innerHeight },
    onCovered() { swap(); vortex.center = { x: end.x / innerWidth, y: end.y / innerHeight }; },
  });
}
const diveNext = () => dive((state.flavour + 1) % FLAVOURS.length);
$('next').addEventListener('click', diveNext);

const portal = $('portal');
function openPortal() {
  if (!stage || stage.opened) return;
  stage.open();
  placePortal();
}
portal.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') openPortal(); });
portal.addEventListener('click', () => stage && (stage.opened && stage.reveal.x > 0.7 ? diveNext() : openPortal()));
function placePortal() {
  const { x, y, r } = portalSpot();
  const size = 2 * r * (stage?.opened ? 0.72 : 0.4);
  Object.assign(portal.style, { left: `${x}px`, top: `${y}px`, width: `${size}px`, height: `${size}px` });
  portal.setAttribute('aria-label', stage?.opened ? 'Next flavour' : 'Open the waffle');
}

addEventListener('keydown', (e) => {
  if (scrollY > innerHeight * 0.5 || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowRight') diveNext();
  if (e.key === 'ArrowLeft') dive((state.flavour + FLAVOURS.length - 1) % FLAVOURS.length);
});

// ---- Scroll, pointer, frame loop ---------------------------------------------------------------

let buildTop = 1;
function measure() { buildTop = $('build').offsetTop || innerHeight; }
function readScroll() { if (stage) stage.scroll = Math.min(1, scrollY / buildTop); }

paint(state.sauce);
render();
placePortal();
{
  const { x, y, closed } = portalSpot();
  $('disc').style.transform = `translate(${x}px, ${y}px) scale(${closed})`;
}

/** Loads the 3D after the words are already on screen. */
async function boot() {
  const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  await new Promise((r) => requestAnimationFrame(r));
  await pause();
  const v = reduced ? null : new Vortex($('vortex')); // starts preparing in the background straight away
  await pause();
  const s = new Stage($('stage'), $('disc'), { reduced });
  await Promise.all([s.compile(), v?.compile()]);
  s.setTheme(state.sauce ?? FLAVOURS[state.flavour].sauce);
  s.show(state);
  for (const [id, src] of Object.entries(s.thumbnails())) {
    $('toppings').querySelector(`[data-id=${id}] .pic`).replaceWith(Object.assign(new Image(), { src, alt: '', width: 56, height: 56 }));
  }
  await pause();
  s.warmUp();
  v?.warmUp();
  stage = s;
  vortex = v;
  document.body.classList.remove('loading');
  start();
  Object.assign(window.deepPocket, { stage, vortex });
}

function start() {
  placePortal();
  measure();
  addEventListener('resize', () => { stage.resize(); placePortal(); measure(); });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    stage.pointer.x = (e.clientX / innerWidth) * 2 - 1;
    stage.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // Drag the waffle round in the builder.
  const win = $('window');
  let last = 0;
  win.addEventListener('pointerdown', (e) => { stage.dragging = true; last = e.clientX; win.setPointerCapture(e.pointerId); });
  win.addEventListener('pointermove', (e) => {
    if (!stage.dragging) return;
    const d = (e.clientX - last) * 0.009;
    last = e.clientX;
    stage.yaw += d;
    stage.yawSpeed = d * 30;
  });
  for (const ev of ['pointerup', 'pointercancel']) win.addEventListener(ev, () => { stage.dragging = false; });

  // Nobody has to find the hover: the portal opens by itself after a moment.
  if (!reduced) setTimeout(openPortal, 700);

  let prev = performance.now();
  const frame = (now) => {
    const ms = Math.max(0, now - prev), dt = Math.min(0.05, ms / 1000);
    if (!vortex?.active) stage.adapt(ms);
    prev = now;
    readScroll();
    const covered = $('menu').getBoundingClientRect().top <= 0;
    const flooded = vortex?.active && vortex.t > 0.42 && vortex.t < 0.5; // the page is fully hidden
    if (!flooded && (!covered || vortex?.active)) stage.tick(dt);
    vortex?.update(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

window.deepPocket = { state, dive }; // handy in the browser console
boot().catch((err) => {
  console.warn('3D is unavailable, showing the plain page.', err);
  stage = vortex = null;
  document.body.classList.remove('loading');
  document.body.classList.add('no-3d');
});
