import './style.css';
import { Stage, portalSpot } from './stage.js';
import { Vortex } from './vortex.js';
import { SHOP, BATTERS, SAUCES, TOPPINGS, FLAVOURS, sauceOf, money, nameOf, priceOf } from './data.js';
import { MOST, copyOf, countOf, describe, key, messageFor, partsOf, readSaved, titleOf, totalOf, waffles, whatsappLink } from './order.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { flavour: 0, ...copyOf(FLAVOURS[0]) };

// Both stay empty until the 3D has loaded, or for good if it cannot run. Every button works without them.
let stage = null, vortex = null;

// ---- Choosing ----------------------------------------------------------------------------------

// The choices themselves are written into index.html by the build, from data.js. This only makes them work.
$('flavours').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b) dive(FLAVOURS.findIndex((f) => f.id === b.dataset.id));
});
$('batters').addEventListener('change', (e) => {
  stage?.finishArrival();
  state.batter = e.target.value;
  stage?.setBatter(state.batter);
  render();
});
$('sauces').addEventListener('change', (e) => {
  stage?.finishArrival();
  state.sauce = e.target.value === 'none' ? null : e.target.value;
  stage?.setSauce(state.sauce);
  if (state.sauce) paint(state.sauce);
  render();
});
$('toppings').addEventListener('change', (e) => {
  stage?.finishArrival();
  const id = e.target.value;
  state.toppings = e.target.checked ? [...state.toppings, id] : state.toppings.filter((t) => t !== id);
  syncToppings();
});
function syncToppings() {
  stage?.setToppings(state.toppings);
  stage?.orbit.set(state.toppings);
  render();
}

$('surprise').addEventListener('click', () => {
  stage?.finishArrival();
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  state.sauce = pick(SAUCES.filter((s) => s.id !== state.sauce)).id;
  state.batter = pick(BATTERS).id;
  state.toppings = TOPPINGS.map((t) => [Math.random(), t.id]).sort((a, b) => a[0] - b[0]).slice(0, 3 + Math.floor(Math.random() * 3)).map((x) => x[1]);
  stage?.setBatter(state.batter);
  stage?.setSauce(state.sauce);
  paint(state.sauce);
  syncToppings();
  say(`${describe(state)}, ${money(priceOf(state))}.`);
});
$('clear').addEventListener('click', () => {
  stage?.finishArrival();
  state.sauce = null;
  state.toppings = [];
  stage?.setSauce(null);
  syncToppings();
  say(`${describe(state)}, ${money(priceOf(state))}.`);
});

/** Loads a signature waffle into the builder exactly as it is on the menu. */
function customise(i) {
  const f = FLAVOURS[i];
  stage?.finishArrival();
  Object.assign(state, { flavour: i, ...copyOf(f) });
  stage?.serve(f);
  paint(f.sauce);
  render();
  $('build').scrollIntoView();
  $('build-title').focus({ preventScroll: true });
  say(`${nameOf(f)} is ready to customise.`);
}
$('list').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (b?.dataset.add) addToOrder(FLAVOURS[b.dataset.add], b);
  else if (b) customise(Number(b.dataset.customise));
});

// ---- Drawing the state -------------------------------------------------------------------------

function render() {
  const f = FLAVOURS[state.flavour], next = FLAVOURS[(state.flavour + 1) % FLAVOURS.length], price = money(priceOf(state));
  for (const b of $('flavours').querySelectorAll('[data-id]')) b.setAttribute('aria-pressed', b.dataset.id === f.id);
  for (const input of document.querySelectorAll('.panel input')) {
    input.checked = input.name === 'topping' ? state.toppings.includes(input.value) : input.value === (state[input.name] ?? 'none');
  }
  const [a, b] = $('title').children;
  if (a.textContent !== f.lines[0]) { a.textContent = f.lines[0]; b.textContent = f.lines[1]; }
  $('blurb').textContent = f.blurb;
  $('price').textContent = money(priceOf(f));
  $('next').firstElementChild.textContent = `Fall into ${nameOf(next)}`;
  $('made').textContent = titleOf(state);
  $('receipt').replaceChildren(...partsOf(state).map(([name, cost]) => el('li', {}, el('span', { textContent: name }), el('span', { textContent: money(cost) }))));
  $('total').textContent = price;
  if (!stage) drawStill(f);
  linkOrder();
}

/** Without the 3D, pictures do its job: the signature waffle up top, and the chosen parts on a plate in the builder. */
function drawStill(f) {
  const img = $('poster').querySelector('img');
  if (state.flavour || !img.src.includes(f.id)) {
    $('poster').querySelector('source')?.remove();
    img.src = `images/waffle-${f.id}.webp`;
    img.alt = `${nameOf(f)}: ${describe(f)}`;
  }
  const [plate] = $('still').children, src = `images/base-${state.batter}-${state.sauce ?? 'plain'}.webp`;
  if (!plate.src.endsWith(src)) plate.src = src;
  $('still').replaceChildren(plate, ...state.toppings.map((id, i, all) => {
    const turn = (i / all.length) * 2 * Math.PI - 1.9, far = all.length === 1 ? 0 : all.length > 7 && i % 2 ? 10 : 21;
    const t = el('img', { src: `images/topping-${id}.webp`, alt: '' });
    t.style.left = `${50 + Math.cos(turn) * far}%`;
    t.style.top = `${46 + Math.sin(turn) * far * 0.74}%`;
    return t;
  }));
}

function paint(sauceId) {
  const { theme } = sauceOf(sauceId);
  for (const k of ['bg', 'bg2', 'ink']) document.documentElement.style.setProperty(`--${k}`, theme[k]);
  theme.disc.forEach((c, i) => document.documentElement.style.setProperty(`--disc${i + 1}`, c));
  document.querySelector('meta[name=theme-color]').content = theme.bg;
  stage?.setTheme(sauceId);
}

/** Tells screen readers what just happened. */
function say(text) { $('say').textContent = text; }

// ---- The order ---------------------------------------------------------------------------------

const SAVED = 'deep-pocket-order';
let bag = [], taken = null; // `taken` is the last waffle removed, so it can be put back
try { bag = readSaved(localStorage.getItem(SAVED)); } catch { /* storage is switched off */ }

/** What Copy and WhatsApp use: the whole order, or the waffle being built while the order is empty. */
const orderText = () => messageFor(bag.length ? bag : [{ ...state, qty: 1 }], $('notes').value);
function linkOrder() {
  $('order').href = $('send').href = whatsappLink(orderText());
}

/** Shows a short answer on the button itself. */
function answer(b, text) {
  b.label ??= [...b.childNodes];
  b.style.minWidth = `${b.offsetWidth}px`; // so the button does not change size under the finger
  b.textContent = text;
  say(text);
  clearTimeout(b.timer);
  b.timer = setTimeout(() => { b.replaceChildren(...b.label); b.style.minWidth = ''; }, 1600);
}

function addToOrder(w, b) {
  const same = bag.find((x) => key(x) === key(w));
  if (same?.qty >= MOST) { answer(b, `${MOST} is the most`); return; }
  if (same) same.qty++;
  else bag.push({ ...copyOf(w), qty: 1 });
  taken = null;
  drawOrder();
  answer(b, 'Added');
  say(`${titleOf(w)} added. ${waffles(countOf(bag))} in your order, ${money(totalOf(bag))}.`);
  for (const id of ['pill', 'cart']) $(id).animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.1)' }, { transform: 'scale(1)' }], { duration: reduced ? 0 : 320 });
}

/** One waffle in the order sheet. */
function line(w, i) {
  const name = titleOf(w), button = (does, text, label, disabled, run) => {
    const b = el('button', { type: 'button', textContent: text, disabled });
    b.dataset.does = does;
    b.setAttribute('aria-label', label);
    b.addEventListener('click', run);
    return b;
  };
  const change = (by) => () => {
    w.qty += by;
    drawOrder();
    const row = $('items').children[i]; // stay on the button that was pressed, or its neighbour once it reaches its limit
    (row.querySelector(`[data-does="${by}"]:enabled`) ?? row.querySelector('.qty button:enabled')).focus();
    say(`${w.qty} x ${name}, ${money(w.qty * priceOf(w))}. Total ${money(totalOf(bag))}.`);
  };
  const remove = () => {
    taken = { w, i };
    bag.splice(i, 1);
    drawOrder();
    $('undo').lastElementChild.focus();
    say(`${name} removed. ${bag.length ? `Total ${money(totalOf(bag))}.` : 'Your order is empty.'}`);
  };
  const qty = el('div', { className: 'qty' }, button(-1, '−', `One less ${name}`, w.qty <= 1, change(-1)), el('span', { textContent: w.qty }), button(1, '+', `One more ${name}`, w.qty >= MOST, change(1)));
  qty.setAttribute('role', 'group');
  qty.setAttribute('aria-label', `How many ${name}`);
  const bin = button('remove', 'Remove', `Remove ${name}`, false, remove);
  bin.className = 'link';
  return el('li', {}, el('h3', { textContent: name }), el('strong', { textContent: money(w.qty * priceOf(w)) }),
    el('p', { textContent: describe(w) }), el('div', { className: 'controls' }, qty, el('small', { textContent: `${money(priceOf(w))} each` }), bin));
}

function drawOrder() {
  const n = countOf(bag), any = n > 0, sum = money(totalOf(bag));
  try { localStorage.setItem(SAVED, JSON.stringify(bag)); } catch { /* private window: the order lasts until the page closes */ }
  $('items').replaceChildren(...bag.map(line));
  $('items').hidden = $('checkout').hidden = !any;
  $('empty').hidden = any;
  $('undo').hidden = !taken;
  if (taken) $('undo').firstElementChild.textContent = `${titleOf(taken.w)} removed.`;
  $('count').textContent = `Total for ${waffles(n)}`;
  $('bag-total').textContent = sum;
  $('cart-count').textContent = n;
  $('cart').classList.toggle('full', any);
  // One waffle can go straight to WhatsApp. Once there is an order, it is checked first.
  $('order').hidden = any;
  $('copy').hidden = any;
  $('review').hidden = $('pill').hidden = !any;
  $('review').textContent = `View order (${n})`;
  $('pill').textContent = `View order (${n}), ${sum}`;
  $('hint').textContent = SHOP.whatsapp
    ? 'WhatsApp opens with your order written out. We get it once you press send there.'
    : "WhatsApp opens with your order written out. Choose the shop's chat, then press send. We only get it after that.";
  linkOrder();
}

const openOrder = () => { taken = null; drawOrder(); $('bag').showModal(); $('bag-title').focus(); };
for (const id of ['cart', 'pill', 'review']) $(id).addEventListener('click', openOrder);
$('add').addEventListener('click', (e) => addToOrder(state, e.currentTarget));
$('bag-close').addEventListener('click', () => $('bag').close());
$('bag').addEventListener('click', (e) => {
  if (e.target === e.currentTarget || e.target.closest('#empty a')) e.currentTarget.close(); // outside the sheet, or off to add something
});
// The button that opened the sheet can be gone by the time it closes.
$('bag').addEventListener('close', () => { if (!document.activeElement || document.activeElement === document.body) $('cart').focus({ preventScroll: true }); });
$('undo').lastElementChild.addEventListener('click', () => {
  bag.splice(taken.i, 0, taken.w);
  const { i, w } = taken;
  taken = null;
  drawOrder();
  $('items').children[i].querySelector('[data-does=remove]').focus();
  say(`${titleOf(w)} is back. Total ${money(totalOf(bag))}.`);
});
$('notes').addEventListener('input', linkOrder);
$('fresh').addEventListener('click', () => {
  const b = $('fresh');
  if (!b.sure) { // asked once more, because this cannot be undone
    b.sure = setTimeout(() => { b.sure = 0; b.textContent = 'Empty this order'; }, 4000);
    b.textContent = 'Press again to empty it';
    say(b.textContent);
    return;
  }
  clearTimeout(b.sure);
  b.sure = 0;
  b.textContent = 'Empty this order';
  bag = [];
  taken = null;
  $('notes').value = '';
  drawOrder();
  $('bag-title').focus();
  say('Your order is empty.');
});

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

// The floating buttons step aside in the builder, which has its own bar with the total.
let building = false;
function placeFloat() {
  $('float').hidden = building;
  $('up').hidden = $('questions').getBoundingClientRect().top > innerHeight * 0.7; // only once the menu's own buttons are out of its way
}
new IntersectionObserver(([e]) => { building = e.isIntersecting; placeFloat(); }).observe($('bar'));
addEventListener('scroll', placeFloat, { passive: true });

// ---- Falling between flavours ------------------------------------------------------------------

function dive(i) {
  if (vortex?.active) return;
  const f = FLAVOURS[i];
  const swap = () => {
    Object.assign(state, { flavour: i, ...copyOf(f) });
    if (scrollY > innerHeight * 0.3) scrollTo({ top: 0, behavior: 'instant' });
    readScroll();
    paint(f.sauce);
    render();
    stage?.arrive(f);
  };
  if (!vortex) { swap(); return; }
  const { x, y } = portalSpot();
  vortex.play({
    colors: sauceOf(f.sauce).swirl,
    size: stage.pixelRatio < 1 ? 820 : 1100,
    center: { x: x / innerWidth, y: y / innerHeight },
    onCovered: swap,
  });
}
const diveNext = () => dive((state.flavour + 1) % FLAVOURS.length);
$('next').addEventListener('click', diveNext);
$('portal').addEventListener('click', diveNext); // pressing the waffle itself

addEventListener('keydown', (e) => {
  if (scrollY > innerHeight * 0.5 || e.altKey || e.ctrlKey || e.metaKey || $('bag').open || e.target.closest?.('input, textarea')) return;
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

/** Loads the 3D behind the pictures, in small steps so the page keeps responding. */
async function boot() {
  const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
  const painted = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  await painted();
  const s = new Stage($('stage'), $('disc'), { reduced });
  $('stage').addEventListener('webglcontextlost', () => { if (stage) goStill('The graphics card stopped.'); });
  await s.build(pause);
  await s.compile();
  s.setTheme(state.sauce ?? FLAVOURS[state.flavour].sauce);
  s.show(state);
  await pause();
  s.warmUp();
  stage = s;
  start();
  document.body.classList.remove('loading'); // the picture fades out over the 3D, which starts in the same place
  s.open();
  // The whirlpool comes last. Until it is ready, flavours change without it.
  if (!reduced) {
    await painted();
    const v = new Vortex($('vortex'));
    await v.compile();
    await pause();
    v.warmUp();
    vortex = v;
  }
  Object.assign(window.deepPocket, { stage, vortex, ready: true });
}

function start() {
  const still = $('window');
  stage.resize(); // the window may have changed while loading
  measure();
  addEventListener('resize', () => { stage?.resize(); measure(); });
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !stage) return;
    stage.pointer.x = (e.clientX / innerWidth) * 2 - 1;
    stage.pointer.y = (e.clientY / innerHeight) * 2 - 1;
  }, { passive: true });

  // Drag the waffle round in the builder.
  let last = 0;
  still.addEventListener('pointerdown', (e) => { if (!stage) return; stage.dragging = true; last = e.clientX; still.setPointerCapture(e.pointerId); });
  still.addEventListener('pointermove', (e) => {
    if (!stage?.dragging) return;
    const d = (e.clientX - last) * 0.009;
    last = e.clientX;
    stage.yaw += d;
    stage.yawSpeed = d * 30;
  });
  for (const ev of ['pointerup', 'pointercancel']) still.addEventListener(ev, () => { if (stage) stage.dragging = false; });

  readScroll();
  stage.tick(0);
  let prev = performance.now();
  const frame = (now) => {
    if (!stage) return;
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

/** Carries on with pictures when the 3D cannot run. Everything else works the same. */
function goStill(why) {
  console.warn('3D is unavailable, showing pictures instead.', why);
  stage = vortex = null;
  document.body.classList.remove('loading');
  document.body.classList.add('no-3d');
  render();
}

// Counts visits with Vercel Web Analytics (no cookies), only on the real website and never on a copy opened from a folder.
if (location.host === new URL(SHOP.url).host) {
  window.va ??= (...a) => { (window.vaq ??= []).push(a); };
  document.head.append(el('script', { src: '/_vercel/insights/script.js', defer: true }));
}

window.deepPocket = { state, dive }; // handy in the browser console, and used by tools/pictures.mjs
boot().catch(goStill);
