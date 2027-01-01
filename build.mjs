// Bundles src/ into dist/app.js and dist/app.css so index.html opens with a double-click.
// It also writes the menu and prices into index.html.
//   npm run build   one-off build
//   npm run dev     rebuild on every save, served at http://localhost:5173 (set PORT to change it)
import * as esbuild from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';

/** Fills the parts of index.html between "build:" comments with the menu and prices from src/data.js. */
async function fillPage() {
  const { outputFiles } = await esbuild.build({ entryPoints: ['src/markup.js'], bundle: true, write: false, format: 'esm' });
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
}
