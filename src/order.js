// The order itself: what is in it, what it costs and how it reads in WhatsApp. Nothing here touches the page, so it can be tested alone.
import { SHOP, BATTERS, SAUCES, TOPPINGS, FLAVOURS, batterOf, sauceOf, toppingOf, money, nameOf, priceOf } from './data.js';

export const MOST = 20; // of one waffle

/** Two waffles with the same parts share a key, whatever order the toppings were picked in. */
export const key = (w) => [w.batter, w.sauce, ...[...w.toppings].sort()].join('|');
export const copyOf = ({ batter, sauce, toppings }) => ({ batter, sauce, toppings: [...toppings] });

export const signatureOf = (w) => FLAVOURS.find((f) => key(f) === key(w));
export const titleOf = (w) => { const f = signatureOf(w); return f ? nameOf(f) : 'Your own waffle'; };
export const waffles = (n) => `${n} waffle${n === 1 ? '' : 's'}`;
export const countOf = (bag) => bag.reduce((n, w) => n + w.qty, 0);
export const totalOf = (bag) => bag.reduce((n, w) => n + w.qty * priceOf(w), 0);

/** Every part with its own price. They always add up to priceOf(w). */
export const partsOf = (w) => [
  [`${batterOf(w.batter).name} waffle`, SHOP.basePrice + batterOf(w.batter).price],
  ...(w.sauce ? [[`${sauceOf(w.sauce).name} sauce`, sauceOf(w.sauce).price]] : []),
  ...w.toppings.map((id) => [toppingOf(id).name, toppingOf(id).price]),
];

export function describe(w) {
  const [base, ...extras] = partsOf(w).map(([name]) => name);
  const last = extras.pop()?.toLowerCase();
  if (!last) return `${base}, plain`;
  return `${base} with ${extras.length ? `${extras.join(', ').toLowerCase()} and ` : ''}${last}`;
}

/** The message that is written out in WhatsApp, and by Copy order. */
export function messageFor(bag, note = '') {
  const asked = note.trim().replace(/\s+/g, ' ');
  return [
    "Hi! I'd like to order:",
    ...bag.map((w) => `${w.qty} x ${titleOf(w)}\n${describe(w)}\n${w.qty > 1 ? `${money(priceOf(w))} each, ` : ''}${money(w.qty * priceOf(w))}`),
    `Total for ${waffles(countOf(bag))}: ${money(totalOf(bag))}`,
    asked && `Allergies or requests: ${asked}`,
  ].filter(Boolean).join('\n\n');
}

export const whatsappLink = (text) => `https://wa.me/${SHOP.whatsapp}?text=${encodeURIComponent(text)}`;

/** Reads a saved order, leaving out anything damaged or no longer on the menu. */
export function readSaved(json) {
  const has = (list, id) => list.some((x) => x.id === id);
  try {
    return JSON.parse(json ?? '[]')
      .filter((w) => Array.isArray(w?.toppings) && has(BATTERS, w.batter) && (w.sauce === null || has(SAUCES, w.sauce)) && w.toppings.every((id) => has(TOPPINGS, id))
        && Number.isInteger(w.qty) && w.qty > 0 && w.qty <= MOST)
      .map((w) => ({ ...copyOf(w), qty: w.qty }));
  } catch { return []; }
}
