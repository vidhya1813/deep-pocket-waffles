// Writes the menu, prices and shop details from data.js straight into index.html when the site is built.
// Search engines, link previews and AI tools often read a page without running it, so the words have to be in the file.
import { SHOP, BATTERS, SAUCES, TOPPINGS, FLAVOURS, sauceOf, money, priceOf, nameOf } from './data.js';
import { partsOf } from './order.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const first = FLAVOURS[0];
const dot = (s) => `<span class="dot" style="--lo:${s.color};--hi:${s.thin}"></span>`;
const option = (id, on, inner) => `<button type="button" data-id="${id}" aria-pressed="${on}">${inner}</button>`;
const tick = '<svg class="tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.3 4.3 8.7-9.3"/></svg>';
/** One waffle or one sauce: a round mark, and picking one drops the other. */
const radio = (group, id, on, name, price, lead = '') => `<label data-id="${id}"><input type="radio" name="${group}" value="${id}"${on ? ' checked' : ''}>${lead}<span>${esc(name)} <small>${price}</small></span>${tick}</label>`;
/** As many toppings as you like: a square mark. */
const check = (t, on) => `<label data-id="${t.id}"><input type="checkbox" name="topping" value="${t.id}"${on ? ' checked' : ''}><img src="images/topping-${t.id}.webp" alt="" width="56" height="56" loading="lazy"><span>${esc(t.name)} <small>${money(t.price)}</small></span>${tick}</label>`;

/** A signature waffle, in the colours of its own sauce. */
function card(f, i) {
  const s = sauceOf(f.sauce), { bg, bg2, ink, disc } = s.theme, name = esc(nameOf(f));
  return `<li class="card" style="--bg:${bg};--bg2:${bg2};--ink:${ink};--disc1:${disc[0]};--disc2:${disc[1]}">
          <img src="images/waffle-${f.id}.webp" alt="${name}: ${esc(partsOf(f).map(([n]) => n.toLowerCase()).join(', '))}" width="720" height="720" loading="lazy">
          <div class="name"><h3>${name}</h3><strong>${money(priceOf(f))}</strong></div>
          <p>${esc(f.blurb)}</p>
          <ul class="parts">${partsOf(f).map(([n]) => `<li>${esc(n)}</li>`).join('')}</ul>
          <div class="actions"><button class="solid" type="button" data-add="${i}">Add to order<span class="sr">: ${name}</span></button><button class="line" type="button" data-customise="${i}">Customise<span class="sr"> ${name}</span></button></div>
        </li>`;
}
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
  batters: BATTERS.map((b) => radio('batter', b.id, b.id === first.batter, b.name, money(SHOP.basePrice + b.price))).join('\n            '),
  sauces: [...SAUCES.map((s) => radio('sauce', s.id, s.id === first.sauce, s.name, money(s.price), dot(s))), radio('sauce', 'none', false, 'No sauce', money(0), '<span class="dot none"></span>')].join('\n            '),
  toppings: TOPPINGS.map((t) => check(t, first.toppings.includes(t.id))).join('\n            '),
  receipt: partsOf(first).map(([n, p]) => `<li><span>${esc(n)}</span><span>${money(p)}</span></li>`).join(''),
  total: money(priceOf(first)),
  cards: FLAVOURS.map(card).join('\n        '),
  story: SHOP.story ? `<section class="story" id="story"><h2>Our story</h2><p>${esc(SHOP.story)}</p></section>` : '',
  contact: contact(),
  year: String(new Date().getFullYear()),
};
