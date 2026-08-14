// Smoke test: boot the built game in headless Chrome, then drive it over CDP —
// click the first song card and assert the shelf actually leaves the screen
// (the 2026-08-13 bug: #shelf's display:flex overrode the hidden attribute, so
// clicking a song played audio with the shelf still covering the play field).
// Captures console errors throughout and screenshots both screens.
//
//   node scripts/smoke.mjs [url]
//
// Serves dist/ itself via a tiny static server, so it works from a fresh clone.

import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { tmpdir } from 'node:os';

// Any Chromium-family browser. BROWSER=/path/to/chrome overrides; otherwise take the
// first of the usual locations that exists, including a puppeteer-managed download,
// so this runs on a machine that is not the one it was written on.
const CHROME = process.env.BROWSER ?? findChrome();

function findChrome() {
  const candidates = [
    ...(() => {
      const cache = join(process.env.HOME ?? '', '.cache/puppeteer/chrome');
      try {
        return readdirSync(cache)
          .sort()
          .reverse()
          .map((v) => join(cache, v, 'chrome-linux64/chrome'));
      } catch {
        return [];
      }
    })(),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ];
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    console.error('no Chrome found — set BROWSER=/path/to/chrome');
    process.exit(1);
  }
  return found;
}
const PORT = 5177;
const CDP_PORT = 9223;
const PROFILE = join(tmpdir(), `tunetap-smoke-${process.pid}`);
const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wav': 'audio/wav',
  '.svg': 'image/svg+xml',
  '.map': 'application/json',
};

/** A tiny WAV with a clear beat: 120 BPM clicks = 2 s apart, 8 s long. */
function clickWav(bpm = 120, seconds = 8, clickHz = 1200) {
  const rate = 22050;
  const click = Math.floor((60 / bpm) * rate);
  const samples = rate * seconds;
  const data = Buffer.alloc(samples * 2);
  for (let s = 0; s < samples; s++) {
    const phase = s % click;
    const env = Math.max(0, 1 - phase / (rate * 0.02));
    const v = s % click === 0 ? 1 : env * Math.sin((2 * Math.PI * clickHz * (s % (rate * 0.02))) / (rate * 0.02));
    data.writeInt16LE(Math.round(v * 0.5 * 32767), s * 2);
  }
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

await writeFile(join('scripts', 'smoke-beat.wav'), clickWav());

const server = createServer(async (req, res) => {
  const path = normalize(req.url === '/' ? '/index.html' : req.url.split('?')[0]);
  try {
    const body = await readFile(join('dist', path));
    res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((r) => server.listen(PORT, r));

// Kill any chrome left behind by a crashed run, then boot a fresh one. A fresh
// user-data-dir keeps localStorage/IndexedDB deterministic between runs.
try {
  execSync(`pkill -f "remote-debugging-port=${CDP_PORT}"`);
} catch {
  /* none running */
}
const url = process.argv[2] ?? `http://localhost:${PORT}/`;
const chrome = spawn(CHROME, [
  '--headless=new',
  '--no-sandbox',
  '--disable-gpu',
  '--window-size=800,900',
  `--user-data-dir=${PROFILE}`,
  `--remote-debugging-port=${CDP_PORT}`,
  url,
]);
let chromeOut = '';
chrome.stdout.on('data', (d) => (chromeOut += d));
chrome.stderr.on('data', (d) => (chromeOut += d));

// ---- wait for the DevTools endpoint -----------------------------------------

let targets;
for (let i = 0; i < 50; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json`);
    targets = await res.json();
    if (targets.some((t) => t.type === 'page')) break;
  } catch {
    /* not up yet */
  }
  await new Promise((r) => setTimeout(r, 200));
}
const page = targets?.find((t) => t.type === 'page');
if (!page) {
  console.error('chrome never exposed a CDP page target');
  console.error(chromeOut.slice(0, 1500));
  chrome.kill();
  server.close();
  process.exit(1);
}

// ---- CDP plumbing -----------------------------------------------------------

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = () => reject(new Error('websocket failed'));
});

let msgId = 0;
const pending = new Map();
const consoleProblems = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.consoleAPICalled') {
    if (['error', 'warning'].includes(msg.params.type)) {
      consoleProblems.push(`console.${msg.params.type}: ${msg.params.args.map((a) => a.value ?? a.description ?? '').join(' ')}`);
    }
  } else if (msg.method === 'Runtime.exceptionThrown') {
    consoleProblems.push(`exception: ${msg.params.exceptionDetails.text}`);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const id = ++msgId;
    pending.set(id, resolve);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) {
    consoleProblems.push(`evaluate error: ${res.result.exceptionDetails.text}`);
    return undefined;
  }
  return res.result?.result?.value;
};
const screenshot = async (file) => {
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  await writeFile(file, Buffer.from(shot.result?.data ?? '', 'base64'));
};

/**
 * Is an element ACTUALLY on screen? Not `el.hidden` — that attribute was true for
 * the whole 2026-08-14 boot bug while the element still painted over everything,
 * because `#shelf { display: flex }` (an ID, 1-0-0) outranked `.screen[hidden]`
 * (0-2-0). A gate that reads the attribute is testing the intent, not the result.
 * This reads the computed style and the box the browser actually laid out.
 */
const visible = (selector) =>
  evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0;
  })()`);

/** Which screen-level element is painting on top at the centre of the viewport?
 *  Catches "the song is playing but the shelf still covers the field". */
const topmostAtCentre = () =>
  evaluate(`(() => {
    const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    if (!el) return null;
    const screen = el.closest('.screen, .overlay, canvas');
    return screen ? (screen.id || screen.tagName.toLowerCase()) : el.tagName.toLowerCase();
  })()`);

/** Sample the canvas: count distinct quantised colours and read its backing size.
 *  A blank canvas is 1 colour and 0×0 or full-size-but-uniform; a real field has
 *  dozens. This is how the "no lanes, no notes" report gets caught without eyes. */
const canvasStats = () =>
  evaluate(`(() => {
    const c = document.querySelector('canvas');
    if (!c || !c.width || !c.height) return { w: c?.width ?? 0, h: c?.height ?? 0, distinct: 0 };
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    let distinct = 0;
    for (let i = 0; i < d.length; i += 4 * 16) {
      const key = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
      if (!seen.has(key)) { seen.add(key); if (++distinct > 40) break; }
    }
    return { w: c.width, h: c.height, distinct };
  })()`);

await send('Runtime.enable');
await send('Page.enable');
await new Promise((r) => setTimeout(r, 1500));

// ---- boot check: the main menu is on screen, canvas is painting -------------

const menuVisible = await visible('#menu');
const shelfCoveringAtBoot = await visible('#shelf');
const bootTopmost = await topmostAtCentre();
const bootCanvas = await canvasStats();
await screenshot(join('scripts', 'smoke-menu.png'));
console.log(
  `menu visible at boot: ${menuVisible} (shelf also painting: ${shelfCoveringAtBoot}, topmost: ${bootTopmost}) | canvas ${bootCanvas.w}×${bootCanvas.h}, ${bootCanvas.distinct} colours`,
);

/** Average brightness (0..1) of the top band of the canvas — the field colour. */
const fieldBrightness = () =>
  evaluate(`(() => {
    const c = document.querySelector('canvas');
    if (!c || !c.width) return 1;
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, Math.floor(c.height * 0.3)).data;
    let sum = 0, n = 0;
    for (let i = 0; i < d.length; i += 4 * 64) { sum += (d[i] + d[i + 1] + d[i + 2]) / 3; n++; }
    return sum / n / 255;
  })()`);

// ---- settings round trip: open, toggle dark mode, then back to the menu ----
// Headless Chrome reports prefers-color-scheme: dark regardless of flags, so the
// boot theme is environment-dependent — assert the FLIP, not a fixed direction.

await evaluate(`document.getElementById('btn-settings')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
const settingsVisible = await visible('#settings');
const themeBefore = await evaluate(`document.documentElement.dataset.theme`);
const lightBefore = await fieldBrightness();
await evaluate(`document.getElementById('btn-setting-dark')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
const themeAfter = await evaluate(`document.documentElement.dataset.theme`);
const darkAfter = await fieldBrightness();
const darkSaved = await evaluate(`JSON.parse(localStorage.getItem('tunetap.settings') || '{}').dark === true`);
await evaluate(`document.getElementById('btn-settings-back')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
const menuAgain = await visible('#menu');
console.log(
  `settings opens: ${settingsVisible}, theme ${themeBefore}→${themeAfter} (field ${lightBefore.toFixed(2)}→${darkAfter.toFixed(2)}, persisted: ${darkSaved}), back returns to menu: ${menuAgain}`,
);

// ---- play flow: menu → shelf → song ----------------------------------------

await evaluate(`document.getElementById('btn-play')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
const shelfVisible = await visible('#shelf');

// The shelf itself is a screen worth a picture: the star progress bar with its three
// unlock notches, and the padlocks on the tiers a fresh profile has not opened.
const progressVisible = await visible('#shelf-progress');
const progressState = await evaluate(`(() => {
  const track = document.getElementById('shelf-progress-track');
  const lock = document.querySelector('.card.locked .lock');
  return {
    stars: document.getElementById('shelf-stars')?.textContent ?? '',
    caption: document.getElementById('shelf-progress-caption')?.textContent ?? '',
    label: track?.getAttribute('aria-label') ?? '',
    now: track?.getAttribute('aria-valuenow') ?? '',
    max: track?.getAttribute('aria-valuemax') ?? '',
    notches: document.querySelectorAll('.progress-notch').length,
    scale: [...document.querySelectorAll('.progress-scale span')].map((s) => s.textContent).join(' '),
    locks: document.querySelectorAll('.card.locked .lock').length,
    lockBox: lock ? { w: lock.getBoundingClientRect().width, h: lock.getBoundingClientRect().height } : null,
  };
})()`);
await screenshot(join('scripts', 'smoke-shelf.png'));

// The era sections are below all 20 seed cards, so they are off-screen in the frame
// above — scroll to the first one and take its own picture.
const eraHeaders = await evaluate(`(() => {
  const headers = [...document.querySelectorAll('.era-header h2')];
  if (!headers.length) return null;
  headers[0].scrollIntoView({ block: 'start' });
  return headers.map((h) => h.textContent.trim()).join(' | ');
})()`);
await new Promise((r) => setTimeout(r, 250));
await screenshot(join('scripts', 'smoke-shelf-eras.png'));
console.log(
  `shelf — ${progressState?.stars} ${progressState?.caption} (aria "${progressState?.label}", ${progressState?.now}/${progressState?.max}, ${progressState?.notches} notches, scale ${progressState?.scale}) | ${progressState?.locks} padlocks | eras: ${eraHeaders ?? 'NONE'}`,
);
await evaluate(`document.getElementById('shelf').scrollTop = 0; true`);
await new Promise((r) => setTimeout(r, 100));

await evaluate(`document.querySelector('#cards .card:not(.import-card)')?.click(); true`);
await new Promise((r) => setTimeout(r, 1200));
const shelfHidden = !(await visible('#shelf'));
const hudShown = await visible('#hud');
// The field must be what a kid is actually looking at, not something behind a screen.
const playTopmost = await topmostAtCentre();
const playCanvas = await canvasStats();
await screenshot(join('scripts', 'smoke-play.png'));
console.log(
  `after song click — shelf gone: ${shelfHidden}, play HUD shown: ${hudShown}, topmost: ${playTopmost} | canvas ${playCanvas.w}×${playCanvas.h}, ${playCanvas.distinct} colours`,
);

// ---- import flow: shelf → add your song → preview → play it! ----------------

await evaluate(`document.getElementById('btn-pause')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
await evaluate(`document.getElementById('btn-quit')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
await evaluate(`document.getElementById('btn-play')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
await evaluate(`document.querySelector('.import-card')?.click(); true`);
await new Promise((r) => setTimeout(r, 100));

// Set the file on the hidden <input> the real way (fires 'change').
await send('DOM.enable');
const doc = await send('DOM.getDocument');
const inputNode = await send('DOM.querySelector', {
  nodeId: doc.result.root.nodeId,
  selector: '#file-input',
});
await send('DOM.setFileInputFiles', {
  nodeId: inputNode.result.nodeId,
  files: [join(process.cwd(), 'scripts', 'smoke-beat.wav')],
});

// Beat analysis runs async (decode → detect → chart) — poll for the preview.
let importTitle = '', importStatus = '', importPreview = false;
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 200));
  importTitle = (await evaluate(`document.getElementById('import-title').textContent`)) ?? '';
  importStatus = (await evaluate(`document.getElementById('import-status').textContent`)) ?? '';
  importPreview = (await evaluate(`!document.getElementById('btn-import-play').disabled`)) ?? false;
  if (importPreview) break;
}
console.log(`import: title "${importTitle}" | status "${importStatus}" | preview ready: ${importPreview}`);

await evaluate(`document.getElementById('btn-import-play')?.click(); true`);
await new Promise((r) => setTimeout(r, 1500));
const importedPlaying = { hud: await visible('#hud'), topmost: await topmostAtCentre() };
const importedCanvas = await canvasStats();

// Back out and confirm the imported song is in the shelf library section.
await evaluate(`document.getElementById('btn-pause')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
await evaluate(`document.getElementById('btn-quit')?.click(); true`);
await new Promise((r) => setTimeout(r, 150));
const libraryCard = await evaluate(`(() => {
  const header = document.querySelector('.your-songs');
  if (!header) return null;
  const card = header.nextElementSibling;
  return card && card.classList.contains('card') ? card.querySelector('.card-title').textContent : null;
})()`);
console.log(`your-songs section: ${libraryCard ?? 'MISSING'}`);

// ---- verdict ----------------------------------------------------------------

ws.close();
chrome.kill();
server.close();
try {
  execSync(`rm -rf "${PROFILE}"`);
} catch {
  /* chrome may still be holding the profile; the OS tmpdir will sweep it */
}

const failures = [];
if (!menuVisible) failures.push('main menu was not visible at boot');
// The 2026-08-14 blocker: `hidden` was set and ignored, so the shelf painted over
// the menu at boot. Assert on what the browser laid out, never on the attribute.
if (shelfCoveringAtBoot) failures.push('the hidden shelf is still painting at boot (CSS specificity bug)');
if (bootTopmost !== 'menu') failures.push(`at boot the topmost screen is "${bootTopmost}", expected the menu`);
if (!settingsVisible || !menuAgain) failures.push('settings screen does not open or back does not return to the menu');
if (themeBefore === themeAfter) failures.push('dark mode toggle did not flip the theme');
if (Math.abs(darkAfter - lightBefore) < 0.3) failures.push(`dark mode did not change the play field (${lightBefore.toFixed(2)}→${darkAfter.toFixed(2)})`);
if (darkSaved !== (themeAfter === 'dark')) failures.push('dark mode choice was not persisted consistently');
if (!shelfVisible) failures.push('Play did not lead to the song shelf');
if (!progressVisible) failures.push('the shelf has no star progress bar');
if (progressState?.notches !== 3) failures.push(`progress bar drew ${progressState?.notches} notches, expected 3 (one per unlock tier)`);
if (!progressState?.stars?.includes('★')) failures.push('the numeric star count is missing from the shelf');
if (!progressState?.label) failures.push('the progress bar has no aria-label');
if (!progressState?.locks) failures.push('a fresh profile should have locked cards, and none carry a padlock');
if (!eraHeaders) failures.push('the classical shelf shows no era sections');
if (!shelfHidden) failures.push('shelf stayed on screen after starting a song (the hidden-attribute bug)');
if (playTopmost !== 'canvas') failures.push(`during play the topmost element is "${playTopmost}", expected the canvas — something covers the field`);
if (!hudShown) failures.push('play HUD did not appear after starting a song');
if (bootCanvas.w === 0 || bootCanvas.h === 0) failures.push('canvas has zero size at boot');
if (bootCanvas.distinct < 5) failures.push(`canvas is blank at boot (${bootCanvas.distinct} colours)`);
if (playCanvas.distinct < 5) failures.push(`play field renders nothing (${playCanvas.distinct} colours) — the "blank screen" bug`);
if (!importPreview) failures.push(`import preview did not become ready ("${importTitle}" / "${importStatus}")`);
if (!importedPlaying.hud) failures.push('Play it! did not move to the play screen');
if (importedPlaying.topmost !== 'canvas') failures.push(`imported song plays behind "${importedPlaying.topmost}" instead of on the field`);
if (importedCanvas.distinct < 5) failures.push(`imported song renders nothing (${importedCanvas.distinct} colours)`);
if (!libraryCard) failures.push('imported song did not appear in the shelf "Your songs" section');
if (consoleProblems.length) failures.push(...consoleProblems);

if (failures.length) {
  console.error(`\nFAIL (${failures.length}):`);
  for (const f of failures) console.error(`  ${f}`);
  process.exit(1);
}
console.log(
  'OK: boots, shelf shows, clicking a song moves to the play field, import preview → play it! → library, no console errors',
);