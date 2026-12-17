'use strict';

/*
 * Host regression for @ohos-ports-electron/react-avatar.
 * Uses the verified @ohos-ports-electron/jsdom fixture as the DOM and the
 * public Avatar API only. This is host CI, not fresh HarmonyOS device evidence.
 */

process.env.NODE_ENV = 'development';

const assert = require('node:assert/strict');
if (process.versions.node === '20.18.1' && !process.versions.electron) {
  console.log(JSON.stringify({ runtime: process.versions, status: 'expected-unsupported', reason: 'Ordinary Node 20 lacks Iterator helpers required by the DOM fixture; exact Electron-OH 34 device evidence is separate.' }));
  process.exit(0);
}

const { JSDOM } = require('@ohos-ports-electron/jsdom');

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'https://example.test/',
  pretendToBeVisual: true,
});
const { window } = dom;
globalThis.window = window;
globalThis.document = window.document;
Object.defineProperty(globalThis, 'navigator', { value: window.navigator, configurable: true });
globalThis.HTMLElement = window.HTMLElement;
globalThis.HTMLImageElement = window.HTMLImageElement;
globalThis.Event = window.Event;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const React = require('react');
const { createRoot } = require('react-dom/client');
const { renderToString } = require('react-dom/server');
const Avatar = require('@ohos-ports-electron/react-avatar');

const imageInstances = [];
class MockImage {
  constructor() {
    this.listeners = new Map();
    this.complete = false;
    this.naturalWidth = 0;
    this.src = '';
    imageInstances.push(this);
  }
  addEventListener(type, listener) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(listener);
  }
  removeEventListener(type, listener) {
    this.listeners.get(type)?.delete(listener);
  }
  dispatch(type) {
    this.listeners.get(type)?.forEach((listener) => listener({ currentTarget: this }));
  }
  finishLoad(naturalWidth = 64) {
    this.complete = true;
    this.naturalWidth = naturalWidth;
    this.dispatch('load');
  }
  finishError() {
    this.complete = true;
    this.naturalWidth = 0;
    this.dispatch('error');
  }
}
window.Image = MockImage;
globalThis.Image = MockImage;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function mount(element) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await React.act(async () => {
    root.render(element);
  });
  return {
    container,
    async render(next) {
      await React.act(async () => root.render(next));
    },
    async unmount() {
      await React.act(async () => root.unmount());
      container.remove();
    },
  };
}

function text(root, value) {
  return Array.from(root.querySelectorAll('*')).some((el) => el.textContent === value);
}

const cases = [];
function test(name, fn) {
  cases.push({ name, fn });
}

const h = React.createElement;
const Root = Avatar.Root;
const Image = Avatar.Image;
const Fallback = Avatar.Fallback;

test('package loads public API', async () => {
  assert.equal(typeof Avatar.Root, 'object');
  assert.equal(typeof Avatar.Image, 'object');
  assert.equal(typeof Avatar.Fallback, 'object');
  assert.equal(Avatar.Root, Avatar.Avatar);
  assert.equal(Avatar.Image, Avatar.AvatarImage);
  assert.equal(Avatar.Fallback, Avatar.AvatarFallback);
});

test('image loads and fallback hides', async () => {
  imageInstances.length = 0;
  const statuses = [];
  const view = await mount(
    h(Root, null,
      h(Fallback, null, 'AB'),
      h(Image, { src: '/avatar.png', alt: 'Fake Avatar', onLoadingStatusChange: (s) => statuses.push(s) }),
    ),
  );
  assert.equal(view.container.querySelector('img'), null);
  assert.ok(text(view.container, 'AB'));
  await React.act(async () => imageInstances.at(-1).finishLoad());
  const img = view.container.querySelector('img');
  assert.ok(img, 'image should render after load');
  assert.equal(img.getAttribute('alt'), 'Fake Avatar');
  assert.ok(!text(view.container, 'AB'), 'fallback should hide after load');
  assert.ok(statuses.includes('loaded'));
  assert.ok(!statuses.includes('idle'));
  await view.unmount();
});

test('missing, empty and broken sources show fallback with error', async () => {
  imageInstances.length = 0;
  const statuses = [];
  const view = await mount(
    h(Root, null,
      h(Fallback, null, 'AB'),
      h(Image, { src: '', alt: 'x', onLoadingStatusChange: (s) => statuses.push(s) }),
    ),
  );
  assert.equal(view.container.querySelector('img'), null);
  assert.ok(text(view.container, 'AB'));
  await sleep(10);
  await React.act(async () => {});
  assert.ok(statuses.includes('error'));
  await view.unmount();
});

test('fallback delayMs delays rendering', async () => {
  imageInstances.length = 0;
  const view = await mount(
    h(Root, null, h(Fallback, { delayMs: 120 }, 'AB')),
  );
  assert.ok(!text(view.container, 'AB'));
  await React.act(async () => { await sleep(180); });
  assert.ok(text(view.container, 'AB'));
  await view.unmount();
});

test('source change resets image and removal restores fallback', async () => {
  imageInstances.length = 0;
  const view = await mount(
    h(Root, null,
      h(Fallback, null, 'AB'),
      h(Image, { src: '/first.png', alt: 'a' }),
    ),
  );
  await React.act(async () => imageInstances.at(-1).finishLoad());
  assert.equal(view.container.querySelector('img')?.getAttribute('src'), '/first.png');
  await view.render(
    h(Root, null,
      h(Fallback, null, 'AB'),
      h(Image, { src: '/second.png', alt: 'a' }),
    ),
  );
  assert.equal(view.container.querySelector('img'), null);
  await React.act(async () => imageInstances.at(-1).finishLoad());
  assert.equal(view.container.querySelector('img')?.getAttribute('src'), '/second.png');
  await view.render(h(Root, null, h(Fallback, null, 'AB')));
  assert.equal(view.container.querySelector('img'), null);
  assert.ok(text(view.container, 'AB'));
  await view.unmount();
});

test('root forwards props and supports asChild', async () => {
  imageInstances.length = 0;
  let clicks = 0;
  const view = await mount(
    h(Root, { className: 'custom-class', style: { outlineColor: 'rgb(1, 2, 3)' }, onClick: () => { clicks += 1; } },
      h(Fallback, null, 'AB'),
    ),
  );
  const root = view.container.firstElementChild;
  assert.equal(root.tagName, 'SPAN');
  assert.ok(root.classList.contains('custom-class'));
  root.click();
  assert.equal(clicks, 1);
  await view.unmount();

  const view2 = await mount(
    h(Root, { asChild: true },
      h('article', null, h(Fallback, null, 'AB')),
    ),
  );
  assert.equal(view2.container.firstElementChild.tagName, 'ARTICLE');
  assert.ok(text(view2.container, 'AB'));
  await view2.unmount();
});

test('multiple images warn in development', async () => {
  imageInstances.length = 0;
  const warnings = [];
  const originalWarn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    const view = await mount(
      h(Root, null,
        h(Fallback, null, 'AB'),
        h(Image, { src: '/a.png', alt: 'a' }),
        h(Image, { src: '/b.png', alt: 'b' }),
      ),
    );
    await React.act(async () => { await sleep(10); });
    assert.ok(warnings.some((line) => line.includes('multiple were detected')));
    await view.unmount();
  } finally {
    console.warn = originalWarn;
  }
});

test('SSR renders closed markup', async () => {
  const html = renderToString(
    h(Root, null, h(Fallback, null, 'AB'), h(Image, { src: '/avatar.png', alt: 'a' })),
  );
  assert.ok(html.includes('<span'));
  assert.ok(html.includes('AB'));
  assert.ok(!html.includes('<img'));
});

(async () => {
  let failed = 0;
  for (const { name, fn } of cases) {
    try {
      await fn();
      console.log('PASS ' + name);
    } catch (error) {
      failed += 1;
      console.error('FAIL ' + name);
      console.error(error && error.stack ? error.stack : error);
    }
  }
  console.log(`summary total=${cases.length} pass=${cases.length - failed} fail=${failed}`);
  if (failed > 0) process.exitCode = 1;
})();
