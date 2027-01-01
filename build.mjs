// Bundles src/ into dist/app.js and dist/app.css so index.html opens with a double-click.
//   npm run build   one-off build
//   npm run dev     rebuild on every save, served at http://localhost:5173 (set PORT to change it)
import * as esbuild from 'esbuild';

const options = {
  entryPoints: { app: 'src/main.js' },
  outdir: 'dist',
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  loader: { '.woff2': 'dataurl' },
  logLevel: 'info',
};

if (process.argv.includes('--serve')) {
  const ctx = await esbuild.context(options);
  await ctx.watch();
  await ctx.serve({ servedir: '.', port: Number(process.env.PORT) || 5173, host: '127.0.0.1' });
} else {
  await esbuild.build(options);
}
