// Writes the menu, prices and shop details from data.js straight into index.html when the site is built.
// Search engines, link previews and AI tools often read a page without running it, so the words have to be in the file.
import { SHOP, BATTERS, SAUCES, TOPPINGS, FLAVOURS, sauceOf, money, priceOf, nameOf } from './data.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const first = FLAVOURS[0];
const dot = (s) => `<span class="dot" style="--lo:${s.color};--hi:${s.thin}"></span>`;
const option = (id, on, inner) => `<button type="button" data-id="${id}" aria-pressed="${on}">${inner}</button>`;
const digits = (s) => s.replace(/[^\d+]/g, '');

const LINKS = [['instagram', 'Instagram'], ['facebook', 'Facebook'], ['tiktok', 'TikTok']].filter(([k]) => SHOP[k]);

/** Only the details that are filled in data.js appear. With none filled in, the whole block stays out of the page. */
function contact() {
  const rows = [
    SHOP.whatsapp && `<a href="https://wa.me/${digits(SHOP.whatsapp)}">WhatsApp +${digits(SHOP.whatsapp)}</a>`,
    SHOP.phone && `<a href="tel:${digits(SHOP.phone)}">${esc(SHOP.phone)}</a>`,
    SHOP.email && `<a href="mailto:${esc(SHOP.email)}">${esc(SHOP.email)}</a>`,
    SHOP.address && (SHOP.map ? `<a href="${esc(SHOP.map)}">${esc(SHOP.address)}</a>` : `<span>${esc(SHOP.address)}</span>`),
    SHOP.hours && `<span>${esc(SHOP.hours)}</span>`,
    ...LINKS.map(([k, name]) => `<a href="${esc(SHOP[k])}">${name}</a>`),
  ].filter(Boolean);
  return rows.length ? `<div class="contact"><h2>Find us</h2>${rows.join('')}</div>` : '';
}

const item = (name, price, description) => ({
  '@type': 'MenuItem', name, ...(description && { description }),
  offers: { '@type': 'Offer', price, priceCurrency: 'INR' },
});

function structured() {
  const section = (name, hasMenuItem) => ({ '@type': 'MenuSection', name, hasMenuItem });
  const data = {
    '@context': 'https://schema.org', '@type': 'FoodEstablishment', name: `${SHOP.name} Waffles`, url: SHOP.url, image: `${SHOP.url}share.jpg`, servesCuisine: 'Waffles',
    ...(SHOP.phone && { telephone: SHOP.phone }), ...(SHOP.email && { email: SHOP.email }), ...(SHOP.address && { address: SHOP.address }),
    ...(LINKS.length && { sameAs: LINKS.map(([k]) => SHOP[k]) }),
    hasMenu: {
      '@type': 'Menu',
      hasMenuSection: [
        section('Signature waffles', FLAVOURS.map((f) => item(nameOf(f), priceOf(f), f.blurb))),
        section('Waffles', BATTERS.map((b) => item(`${b.name} waffle`, SHOP.basePrice + b.price))),
        section('Sauces', SAUCES.map((s) => item(`${s.name} sauce`, s.price))),
        section('Toppings', TOPPINGS.map((t) => item(t.name, t.price))),
      ],
    },
  };
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

export const fills = {
  structured: structured(),
  price: money(priceOf(first)),
  flavours: FLAVOURS.map((f, i) => option(f.id, i === 0, `${dot(sauceOf(f.sauce))}<span>${esc(nameOf(f))}</span>`)).join('\n        '),
  batters: BATTERS.map((b) => option(b.id, b.id === first.batter, `<span>${esc(b.name)}</span> <small>${money(SHOP.basePrice + b.price)}</small>`)).join('\n            '),
  sauces: SAUCES.map((s) => option(s.id, s.id === first.sauce, `${dot(s)}<span>${esc(s.name)}</span> <small>${money(s.price)}</small>`)).join('\n            '),
  toppings: TOPPINGS.map((t) => option(t.id, first.toppings.includes(t.id), `<i class="pic"></i><b>${esc(t.name)}</b> <small>${money(t.price)}</small>`)).join('\n          '),
  list: FLAVOURS.map((f, i) => `<li><button class="see" type="button" data-flavour="${i}"><b>${esc(nameOf(f))}</b> <span>${esc(f.blurb)}</span> <strong>${money(priceOf(f))}</strong></button><button class="plain" type="button" data-add="${i}" aria-label="Add ${esc(nameOf(f))} to your order">Add</button></li>`).join('\n        '),
  story: SHOP.story ? `<section class="story" id="story"><h2>Our story</h2><p>${esc(SHOP.story)}</p></section>` : '',
  contact: contact(),
  year: String(new Date().getFullYear()),
};
