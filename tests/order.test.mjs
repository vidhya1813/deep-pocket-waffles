// Checks prices, the order and the WhatsApp message. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { BATTERS, FLAVOURS, SAUCES, TOPPINGS, priceOf, nameOf, money } from '../src/data.js';
import { MOST, countOf, describe, key, messageFor, partsOf, readSaved, signatureOf, titleOf, totalOf, whatsappLink } from '../src/order.js';

const plain = { batter: 'classic', sauce: null, toppings: [] };

test('signature waffles cost what the menu says', () => {
  assert.deepEqual(FLAVOURS.map((f) => [nameOf(f), priceOf(f)]), [['Midnight Cocoa', 319], ['Salted Caramel', 269], ['Berry Riot', 354], ['Pistachio Cloud', 329]]);
});

test('the itemised price always adds up to the total', () => {
  const everySet = [[], ['butter'], TOPPINGS.map((t) => t.id), ...FLAVOURS.map((f) => f.toppings)];
  for (const b of BATTERS) for (const s of [null, ...SAUCES.map((x) => x.id)]) for (const toppings of everySet) {
    const w = { batter: b.id, sauce: s, toppings };
    assert.equal(partsOf(w).reduce((n, [, p]) => n + p, 0), priceOf(w));
  }
});

test('a signature is recognised until something changes, in any topping order', () => {
  const [f] = FLAVOURS;
  assert.equal(signatureOf({ ...f, toppings: [...f.toppings].reverse() }), f);
  assert.equal(titleOf({ ...f, toppings: [...f.toppings, 'banana'] }), 'Your own waffle');
  assert.notEqual(key(f), key(plain));
});

test('waffles are described in plain words', () => {
  assert.equal(describe(plain), 'Classic waffle, plain');
  assert.equal(describe({ ...plain, toppings: ['butter'] }), 'Classic waffle with butter');
  assert.equal(describe(FLAVOURS[1]), 'Classic waffle with caramel sauce, butter, salted toffee and banana');
});

test('the message lists quantities, ingredients, totals and requests', () => {
  const bag = [{ ...FLAVOURS[0], qty: 2 }, { ...plain, qty: 1 }];
  assert.equal(countOf(bag), 3);
  assert.equal(totalOf(bag), 787);
  assert.equal(messageFor(bag, '  No nuts\nplease & thanks '), `Hi! I'd like to order:

2 x Midnight Cocoa
Classic waffle with chocolate sauce, vanilla gelato, strawberries and choc chips
₹319 each, ₹638

1 x Your own waffle
Classic waffle, plain
₹149

Total for 3 waffles: ₹787

Allergies or requests: No nuts please & thanks`);
  assert.ok(!messageFor(bag).includes('Allergies'));
  assert.equal(decodeURIComponent(whatsappLink('a & b\nc').split('?text=')[1]), 'a & b\nc');
});

test('a saved order survives, and damaged or retired parts are left out', () => {
  const good = { ...plain, qty: 2 };
  assert.deepEqual(readSaved(JSON.stringify([good, { ...plain, sauce: 'gold', qty: 1 }, { ...plain, qty: 0 }, { ...plain, qty: MOST + 1 }, { qty: 1 }, null])), [good]);
  assert.deepEqual(readSaved('{broken'), []);
  assert.deepEqual(readSaved(null), []);
});

test('index.html carries the current menu and prices', () => {
  const page = readFileSync('index.html', 'utf8');
  for (const f of FLAVOURS) assert.ok(page.includes(`<h3>${nameOf(f)}</h3><strong>${money(priceOf(f))}</strong>`), nameOf(f));
  for (const t of TOPPINGS) assert.ok(page.includes(`${t.name} <small>${money(t.price)}</small>`), t.name);
});

test('every picture the page can ask for exists', () => {
  const names = ['hero', ...FLAVOURS.map((f) => `waffle-${f.id}`), ...TOPPINGS.map((t) => `topping-${t.id}`),
    ...BATTERS.flatMap((b) => ['plain', ...SAUCES.map((s) => s.id)].map((s) => `base-${b.id}-${s}`))];
  assert.deepEqual(names.filter((n) => !existsSync(`images/${n}.webp`)), []);
});

test('the WhatsApp number comes from WHATSAPP_NUMBER', () => {
  const link = (n) => spawnSync(process.execPath, ['--input-type=module', '-e', "import { whatsappLink } from './src/order.js'; console.log(whatsappLink('hi'))"], { env: { ...process.env, WHATSAPP_NUMBER: n }, encoding: 'utf8' }).stdout.trim();
  assert.equal(link('15550100123'), 'https://wa.me/15550100123?text=hi');
  const bad = spawnSync(process.execPath, ['build.mjs'], { env: { ...process.env, WHATSAPP_NUMBER: 'call me' }, encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /country code and number/);
});
