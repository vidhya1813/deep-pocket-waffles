// Takes the still pictures in images/ from the real 3D waffle, using Chrome.
// Run "npm run pictures" after changing how a waffle, sauce or topping looks, or after adding one in src/data.js.
// Set CHROME_PATH if Chrome is somewhere unusual.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { BATTERS, FLAVOURS, SAUCES } from '../src/data.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
if (!chrome) throw new Error('Chrome was not found. Set CHROME_PATH to where it is.');

const profile = mkdtempSync(join(tmpdir(), 'pictures-'));
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--ignore-gpu-blocklist', '--no-first-run', '--allow-file-access-from-files', '--window-size=1440,900', pathToFileURL('index.html').href], { stdio: 'ignore' });
try {
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await sleep(100);
  await sleep(300);
  const port = readFileSync(portFile, 'utf8').split('\n')[0];
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); waiting.get(m.id)?.(m); waiting.delete(m.id); };
  const run = async (expression) => {
    const n = ++id;
    const { result } = await new Promise((r) => { waiting.set(n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); });
    if (result?.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? 'The page reported an error.');
    return result?.result.value;
  };
  for (let i = 0; i < 200 && !(await run('!!window.deepPocket?.ready')); i++) await sleep(100);

  mkdirSync('images', { recursive: true });
  const save = (name, data) => {
    if (!data?.startsWith('data:image/webp')) throw new Error(`No picture came back for ${name}.`);
    const bytes = Buffer.from(data.split(',')[1], 'base64');
    writeFileSync(`images/${name}.webp`, bytes);
    console.log(`images/${name}.webp`, `${Math.round(bytes.length / 1024)} KB`);
  };
  const portrait = (recipe, options) => run(`deepPocket.stage.portrait(${JSON.stringify(recipe)}, ${JSON.stringify(options)})`);

  // The first waffle, seen from exactly where the 3D starts on a wide screen, so one can fade into the other.
  save('hero', await portrait(FLAVOURS[0], { size: 1000, at: { x: 2.76, y: 0, s: 1.037 } }));
  for (const f of FLAVOURS) save(`waffle-${f.id}`, await portrait(f, { size: 720 }));
  // Every waffle and sauce on the plate, for the builder when there is no 3D.
  for (const b of BATTERS) for (const s of [null, ...SAUCES]) save(`base-${b.id}-${s?.id ?? 'plain'}`, await portrait({ batter: b.id, sauce: s?.id ?? null, toppings: [] }, { size: 560, plated: true }));
  for (const [topping, data] of Object.entries(await run('deepPocket.stage.thumbnails(() => Promise.resolve())'))) save(`topping-${topping}`, data);
  ws.close();
} finally {
  browser.kill();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome can hold on to its folder for a moment */ }
}
