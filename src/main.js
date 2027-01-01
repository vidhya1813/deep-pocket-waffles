import './style.css';
import { Stage, portalSpot } from './stage.js';
import { Vortex } from './vortex.js';
import { SHOP, BATTERS, SAUCES, TOPPINGS, FLAVOURS, batterOf, sauceOf, toppingOf, money, nameOf, priceOf } from './data.js';

const $ = (id) => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { flavour: 0, batter: 'classic', sauce: 'chocolate', toppings: [...FLAVOURS[0].toppings] };

// Both stay empty until the 3D has loaded. Every button already works before that.
let stage = null, vortex = null;

// ---- Buttons -----------------------------------------------------------------------------------

// The buttons themselves are written into index.html by the build, from data.js. This only makes them work.
const onPick = (box, fn) => $(box).addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b) fn(b.dataset.id);
});
onPick('flavours', (id) => dive(FLAVOURS.findIndex((f) => f.id === id)));
onPick('batters', pickBatter);
onPick('sauces', pickSauce);
onPick('toppings', toggleTopping);
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b?.dataset.add) addToOrder(FLAVOURS[b.dataset.add], b);
  else if (b) dive(Number(b.dataset.flavour), true);
});

// ---- Drawing the state -------------------------------------------------------------------------

function describe(w = state) {
  const extras = [w.sauce && `${sauceOf(w.sauce).name.toLowerCase()} sauce`, ...w.toppings.map((id) => toppingOf(id).name.toLowerCase())].filter(Boolean);
  const base = `${batterOf(w.batter).name} waffle`;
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
  $('price').textContent = money(priceOf(f));
  $('next').textContent = `Fall into ${nameOf(next)}`;
  $('recipe').textContent = `${describe()}.`;
  $('total').textContent = money(priceOf(state));
  linkOrder();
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

// ---- The order ---------------------------------------------------------------------------------

const MOST = 20, SAVED = 'deep-pocket-order';
const key = (w) => [w.batter, w.sauce, ...[...w.toppings].sort()].join('|');
let bag = savedOrder();

/** The unfinished order from last time, minus anything no longer on the menu. Notes are never saved: they can hold allergies. */
function savedOrder() {
  const has = (list, id) => list.some((x) => x.id === id);
  try {
    return JSON.parse(localStorage.getItem(SAVED) ?? '[]').filter((w) => has(BATTERS, w.batter) && (w.sauce === null || has(SAUCES, w.sauce))
      && w.toppings.every((id) => has(TOPPINGS, id)) && Number.isInteger(w.qty) && w.qty > 0 && w.qty <= MOST);
  } catch { return []; }
}
const bagCount = () => bag.reduce((n, w) => n + w.qty, 0);
const bagTotal = () => bag.reduce((n, w) => n + w.qty * priceOf(w), 0);
const waffles = (n) => `${n} waffle${n === 1 ? '' : 's'}`;

function orderText() {
  if (!bag.length) return `Hi! I'd like to order: ${describe()}. Total ${money(priceOf(state))}.`;
  const note = $('notes').value.trim().replace(/\s+/g, ' ');
  return [`Hi! I'd like to order:`, ...bag.map((w) => `${w.qty} x ${describe(w)} (${money(w.qty * priceOf(w))})`), `Total ${money(bagTotal())}.`, note && `Allergies or requests: ${note}`]
    .filter(Boolean).join('\n');
}
function linkOrder() {
  const href = `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(orderText())}`;
  $('order').href = $('send').href = href;
}

/** Shows a short answer on the button itself, and tells screen readers. */
function answer(b, text) {
  b.dataset.label ??= b.textContent;
  b.textContent = text;
  $('say').textContent = text;
  clearTimeout(b.timer);
  b.timer = setTimeout(() => { b.textContent = b.dataset.label; }, 1600);
}

function addToOrder(w, b) {
  const same = bag.find((x) => key(x) === key(w));
  if (same?.qty >= MOST) { answer(b, `${MOST} is the most`); return; }
  if (same) same.qty++;
  else bag.push({ batter: w.batter, sauce: w.sauce, toppings: [...w.toppings], qty: 1 });
  drawOrder();
  answer(b, 'Added');
  $('say').textContent = `Added. ${waffles(bagCount())} in your order, ${money(bagTotal())}.`;
  $('pill').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: reduced ? 0 : 320 });
}

const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
function drawOrder() {
  const n = bagCount(), any = n > 0;
  try { localStorage.setItem(SAVED, JSON.stringify(bag)); } catch { /* private window: the order lasts until the page closes */ }
  $('items').replaceChildren(...bag.map((w, i) => {
    const step = (by, sign, label) => {
      const b = el('button', { type: 'button', textContent: sign, disabled: w.qty + by > MOST });
      b.setAttribute('aria-label', label);
      b.addEventListener('click', () => {
        w.qty += by;
        if (!w.qty) bag.splice(i, 1);
        drawOrder();
        ($('items').children[w.qty ? i : Math.min(i, bag.length - 1)]?.querySelectorAll('button')[by > 0 && w.qty < MOST ? 1 : 0] ?? $('bag-title')).focus();
      });
      return b;
    };
    const name = describe(w);
    return el('li', {}, el('p', { textContent: name }), el('strong', { textContent: money(w.qty * priceOf(w)) }),
      el('div', { className: 'qty' }, step(-1, '−', w.qty === 1 ? `Remove ${name}` : `One less ${name}`), el('span', { textContent: w.qty }), step(1, '+', `One more ${name}`)));
  }));
  $('empty').hidden = any;
  $('checkout').hidden = !any;
  $('count').textContent = waffles(n);
  $('bag-total').textContent = money(bagTotal());
  // One waffle can go straight to WhatsApp. Once there is an order, it is reviewed first.
  $('order').hidden = any;
  $('review').hidden = !any;
  $('review').textContent = `Review and send (${n})`;
  $('pill').hidden = !any;
  $('pill').textContent = `Your order: ${n}, ${money(bagTotal())}`;
  $('sent').hidden = true;
  linkOrder();
}

const openOrder = () => { $('bag').showModal(); $('bag-title').focus(); };
$('add').addEventListener('click', (e) => addToOrder(state, e.currentTarget));
$('review').addEventListener('click', openOrder);
$('pill').addEventListener('click', openOrder);
$('bag-close').addEventListener('click', () => $('bag').close());
$('bag').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }); // a click outside the sheet
$('notes').addEventListener('input', linkOrder);
$('send').addEventListener('click', () => {
  $('sent').hidden = false;
  $('sent').firstElementChild.textContent = SHOP.whatsapp
    ? 'WhatsApp is opening with your order written out. Press send there to place it.'
    : "WhatsApp is opening with your order written out. Choose the shop's chat, then press send.";
});
$('fresh').addEventListener('click', () => { bag = []; $('notes').value = ''; drawOrder(); $('bag').close(); });

for (const b of document.querySelectorAll('[data-copy]')) b.addEventListener('click', async () => {
  let ok = true;
  try { await navigator.clipboard.writeText(orderText()); } catch {
    const t = el('textarea', { value: orderText() });
    b.after(t); // beside the button, because an open order sheet blocks everything outside it
    t.select();
    ok = document.execCommand('copy');
    t.remove();
    b.focus();
  }
  answer(b, ok ? 'Copied' : 'Could not copy');
});

// ---- Getting around ----------------------------------------------------------------------------

$('nav').addEventListener('click', (e) => { if (e.target.closest('a') && $('nav').matches(':popover-open')) $('nav').hidePopover(); });

// The floating buttons step aside while the builder's own buttons are on screen.
let ticketShown = false;
function placeFloat() {
  $('float').hidden = ticketShown;
  $('up').hidden = scrollY < innerHeight * 0.9;
}
new IntersectionObserver(([e]) => { ticketShown = e.isIntersecting; placeFloat(); }).observe(document.querySelector('.ticket'));
addEventListener('scroll', placeFloat, { passive: true });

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
  if (scrollY > innerHeight * 0.5 || e.altKey || e.ctrlKey || e.metaKey || $('bag').open) return;
  if (e.key === 'ArrowRight') diveNext();
  if (e.key === 'ArrowLeft') dive((state.flavour + FLAVOURS.length - 1) % FLAVOURS.length);
});

// ---- Scroll, pointer, frame loop ---------------------------------------------------------------

let buildTop = 1;
function measure() { buildTop = $('build').offsetTop || innerHeight; }
function readScroll() { if (stage) stage.scroll = Math.min(1, scrollY / buildTop); }

paint(state.sauce);
render();
drawOrder();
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
  await s.build(pause);
  await Promise.all([s.compile(), v?.compile()]);
  s.setTheme(state.sauce ?? FLAVOURS[state.flavour].sauce);
  s.show(state);
  for (const [id, src] of Object.entries(await s.thumbnails(pause))) {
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
  stage.resize(); // the window may have changed while loading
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

// Counts visits with Vercel Web Analytics (no cookies), only on the real website and never on a copy opened from a folder.
if (location.host === new URL(SHOP.url).host) {
  window.va ??= (...a) => { (window.vaq ??= []).push(a); };
  document.head.append(el('script', { src: '/_vercel/insights/script.js', defer: true }));
}

window.deepPocket = { state, dive }; // handy in the browser console
boot().catch((err) => {
  console.warn('3D is unavailable, showing the plain page.', err);
  stage = vortex = null;
  document.body.classList.remove('loading');
  document.body.classList.add('no-3d');
});
