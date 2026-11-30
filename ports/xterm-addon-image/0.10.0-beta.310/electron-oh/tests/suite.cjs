'use strict';
// @xterm/addon-image 0.10.0-beta.310 device suite (OHPTCASE protocol) for the
// independent Node host and the Electron-OH main process. A real
// @xterm/headless Terminal drives the addon's SIXEL and IIP handlers; a minimal
// DOM/canvas shim (test harness only, not shipped in the package) provides the
// canvas primitives ImageRenderer needs in a non-browser process. The renderer
// cases (Kitty / IIP PNG) run in the real Electron renderer via the harness.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { install } = require('./dom-shim.cjs');

install();
if (process.env.OHPT_NO_WASM === '1') { try { delete globalThis.WebAssembly; } catch {} }

// Override with XTERM_IMAGE_LIB for host regressions; device flows rewrite this line.
const LIB_ID = process.env.XTERM_IMAGE_LIB || '@xterm/addon-image';

const SIXEL_EXPECTED_SHA256 = '1d9cfa93534c7ec5acf1a78e278e3fc5562aa97aa1aca9c5b7b585ef6deaf244';
const QOI_EXPECTED_SHA256 = 'de956a08db6f7ae509f0aa3467e8dfa2548b397c9a7fa022a7aeef8c4a33b2c3';

let _mod, _Terminal, _expected;

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
function writeP(term, data) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => { if (!done) { done = true; resolve(); } }, 10000);
    try { term.write(data, () => { if (!done) { done = true; clearTimeout(timer); resolve(); } }); }
    catch (e) { clearTimeout(timer); reject(e); }
  });
}
function packageDir() {
  return path.dirname(require.resolve(LIB_ID + '/package.json'));
}
async function load() {
  if (_mod) return;
  const { Terminal } = require('@xterm/headless');
  const cfg = path.join(__dirname, 'addon-image-expected.json');
  _Terminal = Terminal;
  _expected = JSON.parse(fs.readFileSync(cfg, 'utf8'));
  const pkg = packageDir();
  _mod = await import(pathToFileURL(path.join(pkg, 'lib', 'addon-image.mjs')).href);
}
function newTerminal() { return new _Terminal({ allowProposedApi: true, cols: 80, rows: 24 }); }
async function newAddon(opts) {
  await load();
  const addon = new _mod.ImageAddon(opts);
  return addon;
}
async function decodeOnce(addonOpts, seq) {
  await load();
  const term = newTerminal();
  const addon = new _mod.ImageAddon(addonOpts);
  term.loadAddon(addon);
  await sleep(600);
  let added = 0;
  const sub = addon.onImageAdded(() => { added++; });
  await writeP(term, seq);
  for (let i = 0; i < 400 && added === 0; i++) await sleep(25);
  sub.dispose();
  return { term, addon, added };
}
function pixelHash(canvas) {
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return crypto.createHash('sha256').update(Buffer.from(img.data.buffer)).digest('hex');
}
function makeQoi() {
  const w = 4, h = 2, pixels = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) pixels.push([x * 60, y * 120, (x + y) * 40, 255]);
  const b = [0x71, 0x6f, 0x69, 0x66];
  const u32 = v => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255];
  b.push(...u32(w), ...u32(h), 4, 0);
  for (const p of pixels) b.push(0xff, p[0], p[1], p[2], p[3]);
  b.push(0, 0, 0, 0, 0, 0, 0, 1);
  return Buffer.from(b);
}
function qoiHashExpected() {
  const px = [];
  for (let y = 0; y < 2; y++) for (let x = 0; x < 4; x++) px.push([x * 60, y * 120, (x + y) * 40, 255]);
  const out = Buffer.alloc(4 * 2 * 4);
  px.forEach((p, i) => { out[i * 4] = p[0]; out[i * 4 + 1] = p[1]; out[i * 4 + 2] = p[2]; out[i * 4 + 3] = p[3]; });
  return crypto.createHash('sha256').update(out).digest('hex');
}

module.exports = {
  'image/package-identity': async ({ check }) => {
    await load();
    const meta = JSON.parse(fs.readFileSync(path.join(packageDir(), 'package.json'), 'utf8'));
    check(0, meta.name === _expected.packageName, meta.name, _expected.packageName);
    check(1, meta.version === _expected.packageVersion, meta.version, _expected.packageVersion);
  },
  'image/dist-files': async ({ check }) => {
    await load();
    const pkg = packageDir();
    let n = 0;
    for (const [rel, expected] of Object.entries(_expected.files)) {
      const actual = crypto.createHash('sha256').update(fs.readFileSync(path.join(pkg, rel))).digest('hex');
      check(n++, actual === expected, rel + '=' + actual, rel + '=' + expected);
    }
    if (n === 0) check(0, false, 'no files', 'some files');
  },
  'image/esm-exports': async ({ check }) => {
    await load();
    const keys = Object.keys(_mod).sort();
    check(0, JSON.stringify(keys) === JSON.stringify(['ImageAddon']), JSON.stringify(keys), '["ImageAddon"]');
    check(1, typeof _mod.ImageAddon === 'function', typeof _mod.ImageAddon, 'function');
  },
  'image/da1-sixel-capability': async ({ check }) => {
    await load();
    const term = newTerminal();
    const addon = new _mod.ImageAddon();
    term.loadAddon(addon);
    let data = '';
    const sub = term.onData(d => { data += d; });
    await sleep(200);
    await writeP(term, '\x1b[c');
    await sleep(200);
    sub.dispose();
    check(0, data.includes('\x1b[?62;4;9;22c'), JSON.stringify(data), 'DA1 reports SIXEL capability (62;4;9;22)');
    addon.dispose();
  },
  'image/sixel-decode-pixels': async ({ check }) => {
    const sixel = fs.readFileSync(path.join(__dirname, 'fixtures', 'palette.sixel'), 'utf8');
    const { addon, added } = await decodeOnce(undefined, sixel);
    check(0, added === 1, 'onImageAdded=' + added, 'onImageAdded fires once');
    const canvas = addon.getImageAtBufferCell(0, 0);
    if (!canvas) { check(1, false, 'no canvas', '640x80 canvas'); check(2, false, '-', '-'); return; }
    check(1, canvas.width === 640 && canvas.height === 80, canvas.width + 'x' + canvas.height, '640x80');
    const h = pixelHash(canvas);
    check(2, h === SIXEL_EXPECTED_SHA256, h, 'RGBA=' + SIXEL_EXPECTED_SHA256);
    check(3, Math.abs(addon.storageUsage - 640 * 80 * 4 / 1000000) < 0.05, String(addon.storageUsage), '~0.2048');
    addon.dispose();
  },
  'image/iip-qoi-decode': async ({ check }) => {
    const data = makeQoi();
    const seq = `\x1b]1337;File=inline=1;size=${data.length}:${data.toString('base64')}\x1b\\`;
    const { addon, added } = await decodeOnce(undefined, seq);
    check(0, added === 1, 'onImageAdded=' + added, 'onImageAdded fires once');
    const canvas = addon.getImageAtBufferCell(0, 0);
    if (!canvas) { check(1, false, 'no canvas', '4x2 canvas'); check(2, false, '-', '-'); check(3, false, '-', '-'); return; }
    check(1, canvas.width === 4 && canvas.height === 2, canvas.width + 'x' + canvas.height, '4x2');
    const h = pixelHash(canvas);
    check(2, h === QOI_EXPECTED_SHA256, h, 'RGBA=' + QOI_EXPECTED_SHA256);
    check(3, h === qoiHashExpected(), h, 'RGBA=' + qoiHashExpected());
    addon.dispose();
  },
  'image/oversize-reject': async ({ check }) => {
    const sixel = fs.readFileSync(path.join(__dirname, 'fixtures', 'palette.sixel'), 'utf8');
    const { addon, added, term } = await decodeOnce({ pixelLimit: 1000 }, sixel);
    check(0, added === 0, 'onImageAdded=' + added, '0 (640x80 > pixelLimit 1000)');
    check(1, addon.storageUsage === 0, String(addon.storageUsage), '0');
    await writeP(term, '\r\nok');
    const line = term.buffer.active.getLine(term.buffer.active.cursorY);
    check(2, line && line.translateToString().includes('ok'), line ? JSON.stringify(line.translateToString().trim()) : 'null', 'ok');
    addon.dispose();
  },
  'image/dispose': async ({ check }) => {
    await load();
    const term = newTerminal();
    const addon = new _mod.ImageAddon();
    term.loadAddon(addon);
    await sleep(600);
    let added = 0;
    addon.onImageAdded(() => { added++; });
    addon.dispose();
    const sixel = fs.readFileSync(path.join(__dirname, 'fixtures', 'palette.sixel'), 'utf8');
    let threw = null;
    try { await writeP(term, sixel); } catch (e) { threw = String(e); }
    await sleep(1000);
    check(0, added === 0, 'onImageAdded=' + added, '0 after dispose');
    check(1, threw === null, String(threw), 'null');
  },
  'image/host-adaptive-source': async ({ check }) => {
    await load();
    const pkg = packageDir();
    const required = ['src/decoders.ts', 'src/js-decoders/SixelDecoder.ts', 'src/js-decoders/Base64Decoder.ts', 'src/js-decoders/QoiDecoder.ts', 'src/wasm-parts/inwasm-guard.ts'];
    const missing = required.filter(rel => !fs.existsSync(path.join(pkg, rel)));
    check(0, missing.length === 0, missing.join(',') || 'all present', 'all present');
    const guard = path.join(pkg, 'src', 'wasm-parts', 'inwasm-guard.ts');
    const text = fs.existsSync(guard) ? fs.readFileSync(guard, 'utf8') : '';
    check(1, text.includes("typeof WebAssembly !== 'object'"), 'guard=' + text.includes("typeof WebAssembly !== 'object'"), 'guarded WebAssembly probe');
  }
};

function rendererPayload(c) {
  const xtermPkg = path.dirname(require.resolve('@xterm/xterm/package.json'));
  return {
    id: c.id,
    libUrl: pathToFileURL(path.join(packageDir(), 'lib', 'addon-image.mjs')).href,
    xtermUrl: pathToFileURL(path.join(xtermPkg, 'lib', 'xterm.mjs')).href,
    kittyPngBase64: fs.readFileSync(path.join(__dirname, 'fixtures', 'rgb-3x1.png')).toString('base64'),
    paletteIip: fs.readFileSync(path.join(__dirname, 'fixtures', 'palette.iip'), 'utf8')
  };
}
for (const id of ['image/kitty-png-render', 'image/iip-png-render']) {
  module.exports[id] = async ({ case: c, inContext, check }) => {
    await load();
    const res = await inContext('renderer', 'renderer-cases.mjs', rendererPayload(c));
    if (!res || !Array.isArray(res.checks) || !res.checks.length) throw Error('renderer returned no checks');
    for (const ch of res.checks) check(ch.cp, ch.ok, ch.actual, ch.expected);
  };
}