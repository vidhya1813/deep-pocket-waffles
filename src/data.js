// Everything you are likely to change lives in this file: shop name, prices, flavours, contact details.
// The one exception is the WhatsApp number, which is a setting called WHATSAPP_NUMBER. See README.md.

export const SHOP = {
  name: 'Deep Pocket',
  url: 'https://deep-pocket-waffles.vercel.app/',
  // Filled in from WHATSAPP_NUMBER when the site is built. While that is empty, WhatsApp opens and asks who to send the order to.
  whatsapp: process.env.WHATSAPP_NUMBER ?? '',
  currency: '₹',
  basePrice: 149,

  // Each of these shows up at the bottom of the page once you fill it in. Empty ones stay hidden.
  phone: '',
  email: '',
  address: '',
  map: '', // the link from Google Maps: Share, Copy link
  hours: '', // e.g. 'Every day, 11am to 10pm'
  instagram: '', // full link, e.g. 'https://instagram.com/yourshop'
  facebook: '',
  tiktok: '',
  story: '', // a few sentences about you, shown as "Our story"
};

export const BATTERS = [
  { id: 'classic', name: 'Classic', price: 0 },
  { id: 'cocoa', name: 'Cocoa', price: 20 },
];

// Each sauce carries the colour world the whole page takes on when it is poured.
export const SAUCES = [
  {
    id: 'chocolate', name: 'Chocolate', price: 30, color: '#35150a', thin: '#6d3417',
    theme: { bg: '#24110b', bg2: '#3d1d11', ink: '#fbe7cd', disc: ['#f6c794', '#a65d2b'], rim: '#ffb066' },
    swirl: ['#1f0a04', '#74391b', '#d08a42'],
  },
  {
    id: 'caramel', name: 'Caramel', price: 30, color: '#a14a08', thin: '#eda33a',
    theme: { bg: '#0b4450', bg2: '#12606d', ink: '#fdf0d8', disc: ['#a5ded6', '#1f7f8a'], rim: '#9ff0ea' },
    swirl: ['#7a3206', '#dd8420', '#ffd98c'],
  },
  {
    id: 'berry', name: 'Raspberry', price: 35, color: '#8f0a2a', thin: '#e0274f',
    theme: { bg: '#f58bab', bg2: '#ffa9c0', ink: '#4a0820', disc: ['#fff0ec', '#ffc3cf'], rim: '#ffd5e0' },
    swirl: ['#6a0520', '#cf1d49', '#ff9db2'],
  },
  {
    id: 'pistachio', name: 'Pistachio', price: 45, color: '#8d9b4a', thin: '#d6dea6',
    theme: { bg: '#bddb80', bg2: '#cfe79b', ink: '#20330d', disc: ['#fdfbdc', '#e2eda6'], rim: '#f6ffd0' },
    swirl: ['#54701d', '#a6c755', '#f6f7cf'],
  },
];

export const TOPPINGS = [
  { id: 'strawberry', name: 'Strawberries', price: 50 },
  { id: 'gelato', name: 'Vanilla gelato', price: 60 },
  { id: 'cream', name: 'Whipped cream', price: 35 },
  { id: 'blueberry', name: 'Blueberries', price: 55 },
  { id: 'banana', name: 'Banana', price: 30 },
  { id: 'butter', name: 'Butter', price: 20 },
  { id: 'caramelcube', name: 'Salted toffee', price: 40 },
  { id: 'chips', name: 'Choc chips', price: 30 },
  { id: 'pistachio', name: 'Pistachios', price: 45 },
  { id: 'marshmallow', name: 'Marshmallows', price: 30 },
  { id: 'biscuit', name: 'Cocoa biscuits', price: 35 },
  { id: 'sprinkles', name: 'Sprinkles', price: 20 },
];

// The four signature waffles on the front page. Prices are added up from the parts above.
export const FLAVOURS = [
  {
    id: 'cocoa', lines: ['Midnight', 'Cocoa'], batter: 'classic', sauce: 'chocolate',
    toppings: ['gelato', 'strawberry', 'chips'],
    blurb: 'Hot dark chocolate in every pocket, vanilla gelato on top, strawberries to cut through it.',
  },
  {
    id: 'caramel', lines: ['Salted', 'Caramel'], batter: 'classic', sauce: 'caramel',
    toppings: ['butter', 'caramelcube', 'banana'],
    blurb: 'Burnt-sugar caramel, sea-salted toffee and ripe banana, with butter melting through the middle.',
  },
  {
    id: 'berry', lines: ['Berry', 'Riot'], batter: 'classic', sauce: 'berry',
    toppings: ['cream', 'strawberry', 'blueberry', 'marshmallow'],
    blurb: 'Sharp raspberry sauce, two kinds of berry, whipped cream and toasted marshmallows.',
  },
  {
    id: 'pistachio', lines: ['Pistachio', 'Cloud'], batter: 'cocoa', sauce: 'pistachio',
    toppings: ['cream', 'pistachio', 'biscuit'],
    blurb: 'A cocoa waffle under warm pistachio cream, with chopped nuts and crisp cocoa biscuits.',
  },
];

const by = (list, id) => list.find((x) => x.id === id);
export const sauceOf = (id) => by(SAUCES, id);
export const toppingOf = (id) => by(TOPPINGS, id);
export const batterOf = (id) => by(BATTERS, id);
export const nameOf = (f) => f.lines.join(' ');
export const money = (n) => `${SHOP.currency}${n}`;

export function priceOf({ batter, sauce, toppings }) {
  return SHOP.basePrice + batterOf(batter).price + (sauce ? sauceOf(sauce).price : 0)
    + toppings.reduce((sum, id) => sum + toppingOf(id).price, 0);
}
