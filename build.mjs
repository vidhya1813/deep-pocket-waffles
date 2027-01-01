// Bundles src/ into dist/app.js and dist/app.css so index.html opens with a double-click.
// It also writes the menu and prices into index.html.
//   npm run build   one-off build
//   npm run dev     rebuild on every save, served at http://localhost:5173 (set PORT to change it)
//   npm run site    build, then gather just the files that go online into site/ (Vercel runs this one)
import * as esbuild from 'esbuild';
import { existsSync } from 'node:fs';
import { cp, readFile, rm, writeFile } from 'node:fs/promises';

if (existsSync('.env')) process.loadEnvFile('.env');

/** The shop's WhatsApp number, digits only. A number that cannot be right stops the build, so orders never go nowhere. */
const number = (process.env.WHATSAPP_NUMBER ?? '').replace(/[\s()+-]/g, '');
if (number && !/^[1-9]\d{7,14}$/.test(number)) throw new Error('WHATSAPP_NUMBER should be the country code and number, like 91 followed by ten digits.');
if (!number) console.warn('WHATSAPP_NUMBER is not set, so customers will have to choose the shop in WhatsApp themselves.');
const define = { 'process.env.WHATSAPP_NUMBER': JSON.stringify(number) };

/** Fills the parts of index.html between "build:" comments with the menu and prices from src/data.js. */
async function fillPage() {
  const { outputFiles } = await esbuild.build({ entryPoints: ['src/markup.js'], bundle: true, write: false, format: 'esm', define });
  const { fills } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
  const before = await readFile('index.html', 'utf8');
  let page = before;
  for (const [name, html] of Object.entries(fills)) {
    const spot = new RegExp(`(<!-- build:${name} -->)[\\s\\S]*?(<!-- /build:${name} -->)`);
    if (!spot.test(page)) throw new Error(`index.html has no place for "${name}"`);
    page = page.replace(spot, (_, open, close) => open + html + close);
  }
  if (page !== before) await writeFile('index.html', page);
}

const options = {
  entryPoints: { app: 'src/main.js' },
  outdir: 'dist',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  define,
  loader: { '.woff2': 'dataurl' },
  logLevel: 'info',
  plugins: [{ name: 'fill-page', setup: (b) => b.onEnd((r) => (r.errors.length ? undefined : fillPage())) }],
};

if (process.argv.includes('--serve')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  await ctx.serve({ servedir: '.', port: Number(process.env.PORT) || 5173, host: '127.0.0.1' });
} else {
  await esbuild.build(options);
  if (process.argv.includes('--site')) {
    await rm('site', { recursive: true, force: true });
    for (const part of ['index.html', 'share.jpg', 'icon.png', 'images', 'dist']) await cp(part, `site/${part}`, { recursive: true });
  }
}
