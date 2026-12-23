'use strict';
// Host-safe clipboard.js regression: installs the exact frozen candidate, runs it inside jsdom and
// asserts package identity plus real copy/cut click handling through document.execCommand.
// This is NOT device evidence (the device runs the library in the Electron-OH renderer).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const req = createRequire(path.join(process.cwd(), 'package.json'));
const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/clipboard/package.json'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
assert.equal(pkgJson.name, '@ohos-ports-electron/clipboard');
assert.equal(pkgJson.version, '2.0.11-electron-oh.0');
assert.equal(pkgJson.main, 'dist/clipboard.js');
assert.equal(fs.existsSync(path.join(pkgRoot, 'dist', 'clipboard.js')), true);

// jsdom is installed by the compatibility job next to the candidate; the test only loads it.
if (!fs.existsSync(path.join(process.cwd(), 'node_modules', 'jsdom', 'package.json'))) {
  throw new Error('jsdom@26.1.0 is not installed in this host project; run npm install <candidate.tgz> jsdom@26.1.0 first');
}
const { JSDOM } = req('jsdom');

const dom = new JSDOM('<!doctype html><html><head></head><body>'
  + '<button id="copy" data-clipboard-text="hello smoke"><span>Copy</span></button>'
  + '<textarea id="ta">from textarea</textarea>'
  + '<button id="cut" data-clipboard-action="cut" data-clipboard-target="#ta">Cut</button>'
  + '</body></html>');
const { window } = dom;
const { document } = window;
const commands = [];
document.execCommand = (command) => {
  const active = document.activeElement;
  commands.push(command);
  return true;
};
document.queryCommandSupported = () => true;
global.window = window;
global.document = document;
Object.defineProperty(global, 'navigator', { value: window.navigator, configurable: true, writable: true });
// The bundled listeners rely on DOM globals that browsers expose and Node lacks.
for (const key of ['HTMLElement', 'Element', 'Node', 'HTMLTextAreaElement', 'HTMLInputElement', 'Selection', 'Range', 'DocumentFragment', 'NodeList']) {
  if (!(key in global) && key in window) global[key] = window[key];
}

const ClipboardJS = req('@ohos-ports-electron/clipboard');
assert.equal(typeof ClipboardJS, 'function');

const tick = () => new Promise((resolve) => setTimeout(resolve, 80));
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));

(async () => {
  const events = [];
  const copy = new ClipboardJS('#copy');
  copy.on('success', (event) => events.push(['success', event.action, event.text]));
  copy.on('error', (event) => events.push(['error', event.action]));
  click(document.querySelector('#copy span'));
  click(document.querySelector('#copy'));
  await tick();
  assert.ok(events.length >= 1, 'copy click emitted no event');
  assert.deepEqual(events[0], ['success', 'copy', 'hello smoke']);
  assert.deepEqual(commands[0], 'copy');

  const cutEvents = [];
  const cut = new ClipboardJS('#cut');
  cut.on('success', (event) => cutEvents.push(['success', event.action]));
  cut.on('error', (event) => cutEvents.push(['error', event.action]));
  click(document.querySelector('#cut'));
  await tick();
  assert.deepEqual(cutEvents[0], ['success', 'cut']);
  assert.equal(commands.at(-1), 'cut');

  const before = commands.length;
  copy.destroy();
  cut.destroy();
  click(document.querySelector('#copy'));
  await tick();
  assert.equal(commands.length, before, 'destroyed instance still handled clicks');
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['identity', 'copy-text-click', 'cut-target-click', 'destroy-removes-listeners'] }));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
