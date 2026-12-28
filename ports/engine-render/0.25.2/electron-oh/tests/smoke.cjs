'use strict';
// Host smoke for @ohos-ports-electron/engine-render. Runs after the ordinary npm install of the frozen
// candidate tgz on a Node host WITHOUT a DOM (CI compatibility matrix, Node 20.18.1+).
//
// What this covers honestly:
//   - package identity, the 388-file inventory and the three build files that carry the mandatory identity rewrite
//     (the inlined UniverRenderEnginePlugin.packageName); the port adds no runtime patch;
//   - the CommonJS entry wherever require(esm) exists and the ESM entry (package main / exports import) on every host,
//     with the opentype.js `module` resolution rule as a resolve hook and, on Node 20.18.x, the ESM load hook;
//   - the DOM-free surface: geometry (Transform, Vector2, Path data), Liquid, unit conversion, data-stream parsing,
//     DocumentViewModel, the docs table viewport provider and the spreadsheet coordinate conversion;
//   - the roster scenarios (CASE-01..06 of demos/test-plan.json) in miniature against a recording Canvas 2D / DOM
//     stand-in: Engine mount/unmount/dispose, Scene/Viewport/Rect rendering with the recorded clearRect/fill/stroke
//     calls and transforms, hit testing, picking, input dispatch, the render loop, the font measure cache, a real
//     Univer workbook's SpreadsheetSkeleton rendered through Spreadsheet, Slide navigation and renderToThumb, and the
//     UniverRenderEnginePlugin registered on a real Univer instance.
// What it does NOT cover: real Chromium DOM and Canvas 2D (text metrics, pixels, Path2D, image loading, frame timing,
// ResizeObserver); those are exercised on the device by the roster in demos/test-plan.json, which runs the same
// scenarios inside the Electron-OH renderer process.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'engine-render');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
const read = (rel) => fs.readFileSync(path.join(pkgRoot, rel), 'utf8');
const cases = [];

async function check(name, fn) {
  await fn();
  cases.push(name);
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

// Temporarily installs globals (a value of undefined still makes typeof see "undefined") and restores them.
async function withGlobals(globals, fn) {
  const saved = new Map();
  for (const key of Object.keys(globals)) {
    saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { value: globals[key], configurable: true, writable: true, enumerable: true });
  }
  try {
    return await fn();
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
}

// opentype.js 2.x ships an ESM `module` build but no exports map: Node's ESM loader resolves it to the CommonJS/UMD
// `main` file and the ESM entry cannot bind the named export `parse` from it. The roster bundle resolves the `module`
// field through esbuild; the smoke expresses the same rule as a resolve hook, so node_modules stays untouched.
const MODULE_FILE_DEPENDENCIES = ['opentype.js'];
const RESOLVE_HOOK = `
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const MODULE_FILE_DEPENDENCIES = ${JSON.stringify(MODULE_FILE_DEPENDENCIES)};
export async function resolve(specifier, context, nextResolve) {
  const resolved = await nextResolve(specifier, context);
  if (!MODULE_FILE_DEPENDENCIES.includes(specifier) || !resolved.url.startsWith('file:')) return resolved;
  const packageDir = path.dirname(path.dirname(fileURLToPath(resolved.url)));
  const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  return { ...resolved, url: pathToFileURL(path.join(packageDir, manifest.module)).href };
}`;
// Node 20.18.x (embedded in Electron-OH 34) cannot detect ESM syntax in type-less .js files: mark such files as modules
// in a load hook so the same delivered bytes run through Node's ESM loader (Node 20.19+/22.7+ detects this itself).
const LOAD_HOOK = `
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
export async function load(url, context, nextLoad) {
  const result = await nextLoad(url, context);
  if (result.format !== 'commonjs') return result;
  const source = result.source == null ? (url.startsWith('file:') ? fs.readFileSync(fileURLToPath(url), 'utf8') : null)
    : typeof result.source === 'string' ? result.source : Buffer.from(result.source).toString('utf8');
  if (source == null) return result;
  return /^\\s*(?:import\\s*[\\w{*'"]|export\\s*(?:\\{|\\*|default\\b|const\\b|let\\b|var\\b|function\\b|class\\b|async\\b))/m.test(source)
    ? { ...result, format: 'module', source } : result;
}`;

function hooks() {
  const { register } = require('node:module');
  const url = (source) => 'data:text/javascript,' + encodeURIComponent(source);
  register(url(RESOLVE_HOOK));
  const [major, minor] = process.versions.node.split('.').map(Number);
  const needsLoadHook = major === 20 && minor < 19;
  if (needsLoadHook) register(url(LOAD_HOOK));
  return needsLoadHook;
}

async function loadRuntime() {
  // Bare specifiers resolved from inside the package (package self-reference through exports), like any consumer.
  const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
  // 1. The CommonJS entry wherever require(esm) exists (Node 20.19+/22.12+): its nested @univerjs/core build requires
  //    ESM-only dependencies.
  let cjs = null;
  try {
    cjs = { engineRender: self(pkg.name), core: self('@univerjs/core') };
  } catch (error) {
    if (error.code !== 'ERR_REQUIRE_ESM') throw error;
  }
  // 2. The ESM entry (package main / exports import), the build the device roster bundles for the renderer.
  const needsLoadHook = hooks();
  const esm = (name, rel) => import(pathToFileURL(self.resolve(name + '/lib/es/' + rel)).href);
  const es = { engineRender: await esm(pkg.name, 'index.js'), core: await esm('@univerjs/core', 'index.js') };
  return { mode: cjs ? 'cjs+esm' : needsLoadHook ? 'esm-node20-hooks' : 'esm', cjs, es, runtime: cjs || es };
}

// ---- recording Canvas 2D / DOM stand-in (only the surfaces the loaded library touches): path and draw calls are
// recorded with the current transform like the roster's recorder; text metrics come from a fixed glyph box.
function makeDomStandIn() {
  const IDENTITY = () => [1, 0, 0, 1, 0, 0];
  const multiply = (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const matrixOf = (s) => ({ a: s.matrix[0], b: s.matrix[1], c: s.matrix[2], d: s.matrix[3], e: s.matrix[4], f: s.matrix[5], is2D: true,
    isIdentity: s.matrix.every((v, i) => v === IDENTITY()[i]) });
  const STYLE_DEFAULTS = { font: '10px sans-serif', globalAlpha: 1, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, lineDashOffset: 0,
    textAlign: 'start', textBaseline: 'alphabetic', direction: 'ltr', imageSmoothingEnabled: true, imageSmoothingQuality: 'low',
    globalCompositeOperation: 'source-over', shadowBlur: 0, shadowColor: 'rgba(0, 0, 0, 0)', shadowOffsetX: 0, shadowOffsetY: 0, filter: 'none',
    fontKerning: 'auto', fontStretch: 'normal', fontVariantCaps: 'normal', letterSpacing: '0px', textRendering: 'auto', wordSpacing: '0px' };
  const node = (type, props) => ({ type, props });
  // like the roster's recorder, every path command and every draw carries the transform current at the call
  const pathNode = (type, props = (args) => ({ args })) => (s, args) => { s.path.push({ ...node(type, props(args)), transform: s.matrix.slice() }); };
  const xy = (args) => ({ x: args[0], y: args[1] });
  const rectProps = (args) => ({ x: args[0], y: args[1], width: args[2], height: args[3] });
  const draw = (type, props = () => ({})) => (s, args) => { s.draws.push({ ...node(type, props(args)), transform: s.matrix.slice() }); };
  const textProps = (a) => ({ text: a[0], x: a[1], y: a[2] });
  const handlers = {
    save: (s) => { s.stack.push({ matrix: s.matrix.slice(), props: { ...s.props } }); },
    restore: (s) => { const top = s.stack.pop(); if (top) { s.matrix = top.matrix; s.props = { ...top.props }; } },
    setTransform: (s, [a, b, c, d, e, f]) => { s.matrix = [a, b, c, d, e, f]; },
    resetTransform: (s) => { s.matrix = IDENTITY(); },
    translate: (s, [x, y]) => { s.matrix = multiply(s.matrix, [1, 0, 0, 1, x, y]); },
    scale: (s, [x, y]) => { s.matrix = multiply(s.matrix, [x, 0, 0, y, 0, 0]); },
    rotate: (s, [angle]) => { const c = Math.cos(angle), s_ = Math.sin(angle); s.matrix = multiply(s.matrix, [c, s_, -s_, c, 0, 0]); },
    transform: (s, [a, b, c, d, e, f]) => { s.matrix = multiply(s.matrix, [a, b, c, d, e, f]); },
    beginPath: (s) => { s.path = []; },
    closePath: pathNode('closePath', () => ({})),
    moveTo: pathNode('moveTo', xy), lineTo: pathNode('lineTo', xy), arcTo: pathNode('arcTo'), ellipse: pathNode('ellipse'),
    bezierCurveTo: pathNode('bezierCurveTo'), quadraticCurveTo: pathNode('quadraticCurveTo'),
    rect: pathNode('rect', rectProps), roundRect: pathNode('roundRect', rectProps),
    arc: pathNode('arc', (a) => ({ x: a[0], y: a[1], radius: a[2], startAngle: a[3], endAngle: a[4], counterClockwise: a[5] })),
    fill: (s) => { s.draws.push({ ...node('fill', { path: s.path.slice() }), transform: s.matrix.slice() }); },
    stroke: (s) => { s.draws.push({ ...node('stroke', { path: s.path.slice() }), transform: s.matrix.slice() }); },
    clip: (s) => { s.draws.push({ ...node('clip', { path: s.path.slice() }), transform: s.matrix.slice() }); },
    clearRect: (s, [x, y, w, h]) => { s.draws.push(node('clearRect', { x, y, width: w, height: h })); },
    fillRect: draw('fillRect', rectProps), strokeRect: draw('strokeRect', rectProps), fillText: draw('fillText', textProps), strokeText: draw('strokeText', textProps),
    drawImage: draw('drawImage'),
    getTransform: (s) => matrixOf(s),
    getLineDash: () => [],
    setLineDash: () => {},
    measureText: (s, [text]) => {
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(String(s.props.font))?.[1] || 10);
      const width = String(text).length * size * 0.5;
      return { width, actualBoundingBoxLeft: 0, actualBoundingBoxRight: width, fontBoundingBoxAscent: size, fontBoundingBoxDescent: size * 0.25,
        actualBoundingBoxAscent: size * 0.8, actualBoundingBoxDescent: size * 0.2, emHeightAscent: size, emHeightDescent: 0,
        hangingBaseline: size * 0.8, alphabeticBaseline: 0, ideographicBaseline: -size * 0.2 };
    },
    getImageData: (s, [x, y, w, h]) => ({ data: new Uint8ClampedArray(Math.max(0, w * h * 4)), width: w, height: h }),
    createImageData: (s, [w, h]) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: () => {},
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }),
    createConicGradient: () => ({ addColorStop() {} }), createPattern: () => ({}),
    getContextAttributes: () => ({}), isContextLost: () => false, isPointInPath: () => false, isPointInStroke: () => false,
    drawFocusIfNeeded: () => {}, reset: (s) => { Object.assign(s.props, STYLE_DEFAULTS); },
  };
  const contexts = new Map();
  const window = {
    devicePixelRatio: 1, PointerEvent: function PointerEvent() {}, navigator: null,
    matchMedia: () => ({ matches: false, media: '', addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    requestIdleCallback: (fn) => { const id = setTimeout(() => fn({ didTimeout: false, timeRemaining: () => 50 }), 0); return id; },
    cancelIdleCallback: (id) => clearTimeout(id),
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 16), cancelAnimationFrame: (id) => clearTimeout(id),
  };
  const document = {
    pointerLockElement: null, defaultView: window,
    createElement(tag) {
      const el = {
        tagName: String(tag).toUpperCase(), style: { setProperty() {} }, dataset: {}, width: 0, height: 0, children: [], parentNode: null, listeners: {},
        appendChild(child) { if (child.parentNode) child.parentNode.removeChild(child); child.parentNode = el; el.children.push(child); return child; },
        removeChild(child) { const i = el.children.indexOf(child); if (i < 0) throw new Error('NotFoundError'); el.children.splice(i, 1); child.parentNode = null; return child; },
        remove() { if (el.parentNode) el.parentNode.removeChild(el); },
        addEventListener(type, fn) { (el.listeners[type] = el.listeners[type] || []).push(fn); },
        removeEventListener(type, fn) { el.listeners[type] = (el.listeners[type] || []).filter((f) => f !== fn); },
        get ownerDocument() { return document; },
        getBoundingClientRect() { const w = Number.parseFloat(el.style.width) || 0, h = Number.parseFloat(el.style.height) || 0; return { x: 0, y: 0, left: 0, top: 0, right: w, bottom: h, width: w, height: h }; },
        setPointerCapture() {}, releasePointerCapture() {}, toDataURL() { return 'data:image/png;base64,'; },
        getContext(type) {
          if (type !== '2d') return null;
          if (!contexts.has(el)) {
            const s = { draws: [], path: [], matrix: IDENTITY(), stack: [], props: { ...STYLE_DEFAULTS } };
            const ctx = new Proxy(s.props, {
              get(t, p) { if (p === 'canvas') return el; if (Object.prototype.hasOwnProperty.call(handlers, p)) return (...args) => handlers[p](s, args); if (p in t) return t[p]; return STYLE_DEFAULTS[p]; },
              set(t, p, v) { t[p] = v; return true; },
              has(t, p) { return Object.prototype.hasOwnProperty.call(handlers, p) || p in t || p in STYLE_DEFAULTS; },
            });
            contexts.set(el, { ctx, state: s });
          }
          return contexts.get(el).ctx;
        },
      };
      Object.defineProperty(el, 'clientWidth', { get: () => Number.parseFloat(el.style.width) || 0 });
      Object.defineProperty(el, 'clientHeight', { get: () => Number.parseFloat(el.style.height) || 0 });
      return el;
    },
  };
  document.body = document.createElement('body');
  document.head = Object.assign(document.createElement('head'), { childNodes: [] });
  const navigator = { userAgent: 'Mozilla/5.0 (Node) engine-render host smoke', platform: process.platform, language: 'en-US', hardwareConcurrency: 4 };
  window.navigator = navigator;
  class ResizeObserver { observe() {} unobserve() {} disconnect() {} }
  const getComputedStyle = (el) => ({ borderTopWidth: '0px', borderLeftWidth: '0px', borderRightWidth: '0px', borderBottomWidth: '0px', width: el.style.width || '0px',
    height: el.style.height || '0px', backgroundColor: 'rgb(0, 0, 0)', getPropertyValue: () => '' });
  const Image = class { constructor(width, height) { const img = document.createElement('img'); img.width = width; img.height = height; img.complete = false; return img; } };
  const globals = { document, window, navigator, ResizeObserver, getComputedStyle, Image, requestAnimationFrame: window.requestAnimationFrame,
    cancelAnimationFrame: window.cancelAnimationFrame, requestIdleCallback: window.requestIdleCallback, cancelIdleCallback: window.cancelIdleCallback };
  return { globals, contexts, drawsOf(target) { const canvas = target.getCanvas ? target.getCanvas().getCanvasEle() : target.getCanvasEle(); return contexts.get(canvas).state.draws; } };
}

const findNodeInFill = (draws, predicate) => {
  for (const draw of draws) {
    if (draw.type !== 'fill') continue;
    for (const node_ of draw.props.path) if (predicate(node_)) return { draw, node: node_ };
  }
  return undefined;
};
const near = (actual, expected, eps) => typeof actual === 'number' && Math.abs(actual - expected) <= eps;

(async () => {
  await check('identity', () => {
    assert.equal(pkg.name, '@ohos-ports-electron/engine-render');
    assert.equal(pkg.version, '0.25.2-electron-oh.0');
    assert.equal(pkg.license, 'Apache-2.0');
    assert.equal(pkg.repository.directory, 'ports/engine-render/0.25.2');
    assert.equal(pkg.main, './lib/es/index.js');
    assert.equal(pkg.module, './lib/es/index.js');
    assert.equal(pkg.types, './lib/types/index.d.ts');
    assert.deepEqual(pkg.exports, { '.': { import: './lib/es/index.js', require: './lib/cjs/index.js', types: './lib/types/index.d.ts' },
      './*': { import: './lib/es/*', require: './lib/cjs/*', types: './lib/types/index.d.ts' }, './lib/*': './lib/*' });
    assert.deepEqual(pkg.dependencies, { '@floating-ui/dom': '^1.7.4', '@floating-ui/utils': '^0.2.10', 'cjk-regex': '^3.4.0', 'franc-min': '^6.2.0', 'opentype.js': '^2.0.0', '@univerjs/core': '0.25.2' });
    assert.deepEqual(pkg.peerDependencies, { rxjs: '>=7.0.0' });
    assert.equal(typeof pkg.openharmony.adaptation, 'string');
  });

  await check('inventory-and-audited-rewrites', () => {
    const files = walk(pkgRoot).sort();
    assert.equal(files.length, 388);
    for (const rel of ['LICENSE', 'README.md', 'lib/es/index.js', 'lib/cjs/index.js', 'lib/umd/index.js', 'lib/types/index.d.ts', 'lib/types/plugin.d.ts']) {
      assert.ok(files.includes(rel), 'missing ' + rel);
    }
    assert.equal(files.filter((rel) => rel.startsWith('lib/es/') && !rel.startsWith('lib/es/index.js')).length, 77);
    // inlined plugin identity in the three builds: port name, upstream version (sibling packages compare the version)
    for (const rel of ['lib/es/index.js', 'lib/cjs/index.js']) {
      assert.ok(read(rel).includes('var name = "@ohos-ports-electron/engine-render";'), rel);
      assert.ok(read(rel).includes('var version = "0.25.2";'), rel);
    }
    assert.ok(read('lib/umd/index.js').includes('=`@ohos-ports-electron/engine-render`,') && read('lib/umd/index.js').includes('=`0.25.2`;'));
    // no other published file names the upstream package (the declarations carry no self-reference)
    assert.equal(files.filter((rel) => rel.startsWith('lib/') && read(rel).includes('@univerjs/engine-render')).length, 0);
  });

  const { mode, cjs, es, runtime } = await loadRuntime();
  const L = runtime.engineRender;
  const C = runtime.core;

  await check('runtime-entries-and-plugin-identity', () => {
    for (const rt of cjs ? [cjs, es] : [es]) {
      assert.equal(typeof rt.engineRender.UniverRenderEnginePlugin, 'function');
      assert.equal(rt.engineRender.UniverRenderEnginePlugin.packageName, '@ohos-ports-electron/engine-render');
      assert.equal(rt.engineRender.UniverRenderEnginePlugin.version, '0.25.2');
      for (const name of ['Engine', 'Scene', 'Viewport', 'Layer', 'Rect', 'Circle', 'RegularPolygon', 'Path', 'Group', 'Text', 'Image', 'Slide', 'Spreadsheet',
        'SpreadsheetSkeleton', 'DocSimpleSkeleton', 'DocumentViewModel', 'RenderManagerService', 'IRenderManagerService', 'Canvas', 'Transform', 'Vector2', 'Liquid',
        'FontCache', 'ScrollBar', 'WatermarkLayer', 'UniverRenderingContext2D']) {
        assert.equal(typeof rt.engineRender[name], 'function', name);
      }
      assert.equal(typeof rt.engineRender.parseDataStreamToTree, 'function');
      assert.equal(typeof rt.engineRender.MAIN_VIEW_PORT_KEY, 'string');
      assert.equal(typeof rt.engineRender.SLIDE_NAVIGATION_KEY, 'object');
      assert.equal(typeof rt.core.Univer, 'function');
    }
  });

  await check('dom-free-geometry-and-document-model', () => {
    // CASE-02 step 5: Transform / Vector2 math without any DOM global
    const transform = new L.Transform();
    transform.translate(10, 20).scale(2, 3).rotate(90);
    const matrix = transform.getMatrix();
    [0, 3, -2, 0, 10, 20].forEach((expected, i) => assert.ok(near(matrix[i], expected, 1e-6), `matrix[${i}]=${matrix[i]}`));
    const world = transform.applyPoint(new L.Vector2(2, 5));
    assert.ok(near(world.x, 0, 1e-6) && near(world.y, 26, 1e-6));
    const local = transform.copy().invert().applyPoint(world);
    assert.ok(near(local.x, 2, 1e-4) && near(local.y, 5, 1e-4));
    assert.equal(new L.Vector2(3, 4).length(), 5);
    assert.equal(new L.Vector2(3, 4).lengthSquared(), 25);
    const normalized = new L.Vector2(3, 4).normalize();
    assert.ok(near(normalized.x, 0.6, 1e-6) && near(normalized.y, 0.8, 1e-6));
    // CASE-02 step 1: path command parsing
    const path = new L.Path('path-shape', { data: 'M0 0 L50 0 L50 50 Z', left: 120, top: 100, width: 50, height: 50, fill: '#ffff00' });
    assert.equal(path.dataArray.length, 4);
    assert.equal(path.dataArray.map((d) => d.command).join(''), 'MLLz');
    // CASE-04 steps 1-3 and 5-6: data stream, view model, Liquid, units, viewport provider
    const paragraph = C.DataStreamTreeTokenType.PARAGRAPH, section = C.DataStreamTreeTokenType.SECTION_BREAK;
    const parsed = L.parseDataStreamToTree(`Hello${paragraph}World${paragraph}${section}`);
    assert.equal(parsed.sectionList.length, 1);
    assert.deepEqual(parsed.sectionList[0].children.map((c) => c.content), [`Hello${paragraph}`, `World${paragraph}${section}`]);
    const tableStream = ['A', paragraph, C.DataStreamTreeTokenType.TABLE_START, C.DataStreamTreeTokenType.TABLE_ROW_START, C.DataStreamTreeTokenType.TABLE_CELL_START, 'B',
      paragraph, section, C.DataStreamTreeTokenType.TABLE_CELL_END, C.DataStreamTreeTokenType.TABLE_ROW_END, C.DataStreamTreeTokenType.TABLE_END,
      C.DataStreamTreeTokenType.CUSTOM_BLOCK, paragraph, section].join('');
    const findTable = (n) => n && (n.nodeType === C.DataStreamTreeNodeType.TABLE ? n : (n.children || []).map(findTable).find(Boolean));
    const tableNode = findTable(L.parseDataStreamToTree(tableStream).sectionList[0]);
    assert.ok(tableNode);
    const withTables = L.parseDataStreamToTree(tableStream, [{ tableId: 'table-1', startIndex: tableNode.startIndex, endIndex: tableNode.endIndex + 1 }]);
    assert.equal(withTables.tableNodeCache.size, 1);
    assert.equal(withTables.tableNodeCache.get('table-1').table.nodeType, C.DataStreamTreeNodeType.TABLE);
    const body = { dataStream: `Hello${paragraph}World${paragraph}${section}`, textRuns: [], paragraphs: [], sectionBreaks: [], customBlocks: [], customRanges: [], customDecorations: [], tables: [] };
    const snapshot = { tableSource: {} };
    const vm = new L.DocumentViewModel({ getBody: () => body, getSnapshot: () => snapshot, headerModelMap: new Map(), footerModelMap: new Map() });
    assert.equal(vm.getChildren().length, 1);
    assert.equal(vm.getBody(), body);
    assert.equal(vm.getSnapshot(), snapshot);
    assert.equal(vm.getEditArea(), L.DocumentEditArea.BODY);
    const areas = [];
    const sub = vm.editAreaChange$.subscribe((area) => areas.push(area));
    vm.setEditArea(L.DocumentEditArea.HEADER);
    assert.equal(vm.getEditArea(), L.DocumentEditArea.HEADER);
    assert.ok(areas.includes(L.DocumentEditArea.HEADER)); // the subject emits its initial value first
    sub.unsubscribe();
    assert.equal(typeof vm.registerCustomRangeInterceptor({ getCustomRange: () => null, getCustomDecoration: () => null }).dispose, 'function');
    assert.ok(vm.getHeaderFooterTreeMap().headerTreeMap instanceof Map);
    vm.dispose();
    const liquid = new L.Liquid();
    liquid.translate(3, 4);
    liquid.translateSave();
    liquid.translate(10, 10);
    assert.equal(liquid.x, 13);
    assert.equal(liquid.y, 14);
    liquid.translateRestore();
    assert.equal(liquid.x, 3);
    assert.equal(liquid.y, 4);
    liquid.reset();
    assert.equal(liquid.x + liquid.y, 0);
    assert.equal(L.getNumberUnitValue({ v: 12, u: C.NumberUnitType.PIXEL }, 2), 12);
    assert.equal(L.getNumberUnitValue({ v: 3, u: C.NumberUnitType.LINE }, 2), 6);
    assert.equal(L.getNumberUnitValue(null, 2), 0);
    assert.equal(L.convertTransformToOffsetX(120, 2, { x: 20, y: 0 }), 200);
    assert.equal(L.convertTransformToOffsetY(80, 1.5, { x: 0, y: 10 }), 105);
    const requested = [];
    L.setDocsTableRenderViewportProvider((unitId) => { requested.push(unitId); return { viewportKey: `vp-${unitId}` }; });
    assert.equal(L.getDocsTableRenderViewport('unit-doc-1').viewportKey, 'vp-unit-doc-1');
    assert.deepEqual(requested, ['unit-doc-1']);
  });

  await check('roster-scenarios-with-canvas-stand-in', async () => {
    const dom = makeDomStandIn();
    assert.equal(typeof globalThis.document, 'undefined');
    await withGlobals(dom.globals, async () => {
      const drawsOf = dom.drawsOf;
      const container = document.createElement('div');
      container.style.width = '320px';
      container.style.height = '180px';
      document.body.appendChild(container);
      // CASE-01: mount, scene, viewport, rect, render, text skeleton, render loop, unmount / remount / dispose
      const engine = new L.Engine('unit-main', { elementWidth: 320, elementHeight: 180, dpr: 1 });
      engine.mount(container);
      assert.equal(container.children.length, 1);
      assert.equal(container.children[0], engine.getCanvasElement());
      assert.equal(engine.width, 320);
      assert.equal(engine.height, 180);
      assert.equal(engine.getCanvasElement().dataset.uComp, 'render-canvas');
      assert.equal(engine.getCanvasElement().style.position, 'absolute');
      const scene = new L.Scene('scene-main', engine);
      scene.transformByState({ width: 320, height: 180, scaleX: 1, scaleY: 1 });
      const viewport = new L.Viewport(L.MAIN_VIEW_PORT_KEY, scene, { left: 0, top: 0, width: 320, height: 180, active: true, allowCache: false, bufferEdgeX: 8, bufferEdgeY: 6 });
      const rect = new L.Rect('rect-main', { left: 10, top: 20, width: 100, height: 50, fill: '#ff0000', stroke: '#000000', strokeWidth: 1 });
      scene.addObject(rect, 1);
      assert.equal(engine.getScene('scene-main'), scene);
      assert.equal(engine.activeScene, scene);
      assert.equal(scene.getViewport(L.MAIN_VIEW_PORT_KEY), viewport);
      assert.equal(scene.getObject('rect-main'), rect);
      assert.equal(scene.isDirty(), true);
      scene.render();
      assert.equal(scene.isDirty(), false);
      const draws = drawsOf(engine);
      const clear = draws.find((d) => d.type === 'clearRect');
      assert.deepEqual(clear && clear.props, { x: 0, y: 0, width: 320, height: 180 });
      // the fill carries the 100x50 rect path node at the stroke half-pixel offset
      assert.ok(findNodeInFill(draws, (n) => n.type === 'rect' && n.props.width === 100 && n.props.height === 50 && n.transform[4] === 10.5 && n.transform[5] === 20.5));
      assert.ok(draws.some((d) => d.type === 'stroke'));
      const skeleton = new L.DocSimpleSkeleton('Hello', '16px Arial', false, 120, 40);
      const lines = skeleton.calculate();
      assert.ok(lines.length >= 1 && lines[0].text === 'Hello' && lines[0].width > 0);
      const canvas2 = new L.Canvas({ width: 200, height: 80, pixelRatio: 1 });
      L.Text.drawWith(canvas2.getContext(), { text: 'Hello', fontStyle: '16px Arial', width: 120, height: 40, left: 0, top: 0, color: '#222222' }, skeleton);
      const fillText = drawsOf(canvas2).find((d) => d.type === 'fillText');
      assert.equal(fillText.props.text, 'Hello');
      assert.ok(Number.isFinite(fillText.props.x) && Number.isFinite(fillText.props.y));
      scene.makeDirty(true);
      await scene.requestRender();
      let frames = 0;
      const loop = () => { frames += 1; };
      engine.runRenderLoop(loop);
      await new Promise((resolve) => setTimeout(resolve, 80));
      engine.stopRenderLoop(loop);
      assert.ok(frames >= 1);
      assert.ok(engine.frameId >= 1);
      engine.unmount();
      assert.equal(container.children.length, 0);
      engine.mount(container, false);
      assert.equal(container.children.length, 1);
      // CASE-02: hit testing of the shape primitives
      const circle = new L.Circle('circle-shape', { radius: 30, left: 150, top: 20, fill: '#00ff00' });
      assert.equal(circle.width, 60);
      assert.equal(rect.isHit(new L.Vector2(20, 30)), true);
      assert.equal(rect.isHit(new L.Vector2(200, 30)), false);
      assert.equal(circle.isHit(new L.Vector2(160, 30)), true);
      assert.equal(circle.isHit(new L.Vector2(10, 10)), false);
      // CASE-03: picking, input dispatch through the engine, cursor, detach
      assert.equal(scene.pick(new L.Vector2(20, 30)), rect);
      assert.equal(scene.pick(new L.Vector2(300, 170)), scene);
      scene.attachControl({ enableDown: true, enableUp: true, enableMove: true });
      let clicks = 0, rectDowns = 0, sceneDowns = 0;
      const offsets = [];
      rect.onClick$.subscribeEvent((evt) => { clicks += 1; offsets.push([evt.offsetX, evt.offsetY]); });
      rect.onPointerDown$.subscribeEvent(() => { rectDowns += 1; });
      scene.onPointerDown$.subscribeEvent(() => { sceneDowns += 1; });
      const event = (type, x, y) => ({ type, pointerId: 1, pointerType: 'mouse', button: 0, inputIndex: L.PointerInput.LeftClick, deviceType: L.DeviceType.Mouse,
        clientX: x, clientY: y, offsetX: x, offsetY: y, movementX: 0, movementY: 0, deltaX: 0, deltaY: 0, deltaZ: 0, shiftKey: false, preventDefault() {}, stopPropagation() {} });
      engine.onInputChanged$.emitEvent(event('click', 20, 30));
      engine.onInputChanged$.emitEvent(event('pointerdown', 20, 30));
      engine.onInputChanged$.emitEvent(event('pointerdown', 280, 160));
      assert.equal(clicks, 1);
      assert.deepEqual(offsets, [[20, 30]]);
      assert.equal(rectDowns, 1);
      assert.equal(sceneDowns, 2);
      engine.setCanvasCursor(L.CURSOR_TYPE.POINTER);
      assert.equal(engine.getCanvasElement().style.cursor, 'pointer');
      scene.detachControl();
      engine.onInputChanged$.emitEvent(event('click', 20, 30));
      assert.equal(clicks, 1);
      engine.dispose();
      assert.equal(container.children.length, 0);
      // CASE-04 step 4: font measure cache lifecycle
      L.FontCache.clearFontMeasureCache('16px Arial');
      const metrics = L.FontCache.getMeasureText('hello', '16px Arial');
      assert.ok(metrics.width > 0);
      assert.equal(L.FontCache.getMeasureText('hello', '16px Arial'), metrics);
      assert.equal(L.FontCache.getFontMeasureCache('16px Arial', 'hello'), metrics);
      const custom = { width: 42, fontBoundingBoxAscent: 12, fontBoundingBoxDescent: 3, actualBoundingBoxAscent: 11, actualBoundingBoxDescent: 2 };
      L.FontCache.setFontMeasureCache('16px Arial', 'World', custom);
      assert.deepEqual({ ...L.FontCache.getMeasureText('World', '16px Arial') }, custom);
      assert.equal(L.FontCache.clearFontMeasureCache('16px Arial/World'), true);
      assert.equal(L.FontCache.getFontMeasureCache('16px Arial', 'World') == null, true);
      // CASE-05: a real Univer workbook's skeleton rendered through Spreadsheet, with the render engine plugin registered
      const univer = new C.Univer();
      univer.registerPlugin(L.UniverRenderEnginePlugin);
      const injector = univer.__getInjector();
      const renderManager = injector.get(L.IRenderManagerService);
      assert.equal(typeof renderManager.create, 'function');
      injector.get(C.ILogService).setLogLevel(C.LogLevel.SILENT);
      const workbook = univer.createUnit(C.UniverInstanceType.UNIVER_SHEET, {
        id: 'sheet-render-workbook', appVersion: '3.0.0-alpha', locale: C.LocaleType.EN_US, name: 'sheet-render-workbook', sheetOrder: ['sheet-1'], styles: {},
        sheets: { 'sheet-1': { id: 'sheet-1', name: 'Sheet-1', rowCount: 20, columnCount: 12, defaultColumnWidth: 72, defaultRowHeight: 24, rowHeader: { width: 46 }, columnHeader: { height: 28 },
          mergeData: [{ startRow: 2, endRow: 3, startColumn: 2, endColumn: 3, rangeType: C.RANGE_TYPE.NORMAL }], rowData: { 6: { hd: C.BooleanNumber.TRUE } },
          columnData: { 5: { hd: C.BooleanNumber.TRUE }, 1: { w: 48 }, 2: { w: 64 } }, cellData: { 0: { 0: { v: 'A1' }, 1: { v: 'long text' }, 2: { v: 'wrap text' } }, 2: { 2: { v: 'merged-main' } } } } },
      });
      const sheetSkeleton = injector.createInstance(L.SpreadsheetSkeleton, workbook.getActiveSheet(), workbook.getStyles()).calculate();
      assert.equal(sheetSkeleton.getColWidth(2), 64);
      assert.equal(sheetSkeleton.getRowHeight(2), 24);
      const sheetContainer = document.createElement('div');
      sheetContainer.style.width = '640px';
      sheetContainer.style.height = '360px';
      document.body.appendChild(sheetContainer);
      const sheetEngine = new L.Engine('sheet-engine', { elementWidth: 620, elementHeight: 340, dpr: 1 });
      sheetEngine.mount(sheetContainer, false);
      const sheetScene = new L.Scene('sheet-scene', sheetEngine);
      sheetScene.transformByState({ width: 1800, height: 1200, scaleX: 1, scaleY: 1 });
      new L.Viewport(L.MAIN_VIEW_PORT_KEY, sheetScene, { left: 0, top: 0, width: 420, height: 240, active: true, allowCache: false, bufferEdgeX: 12, bufferEdgeY: 8 });
      sheetSkeleton.setScene(sheetScene);
      const spreadsheet = new L.Spreadsheet('sheet-component', sheetSkeleton, true);
      sheetScene.addObject(spreadsheet, 1);
      assert.equal(spreadsheet.getSkeleton(), sheetSkeleton);
      sheetScene.render();
      const sheetDraws = drawsOf(sheetEngine);
      const texts = sheetDraws.filter((d) => d.type === 'fillText').map((d) => d.props.text);
      assert.ok(sheetDraws.length >= 5);
      assert.ok(texts.length >= 3);
      for (const text of ['A1', 'long text', 'wrap text']) assert.ok(texts.includes(text), text);
      const visible = sheetSkeleton.getVisibleRangeByViewport(L.MAIN_VIEW_PORT_KEY);
      assert.equal(visible.startRow, 0);
      assert.equal(visible.startColumn, 0);
      assert.ok(visible.endRow > 0 && visible.endColumn > 0 && visible.endRow <= 19 && visible.endColumn <= 11);
      assert.deepEqual([sheetSkeleton.getHiddenRowsInRange({ startRow: 0, endRow: 10 }).includes(6), sheetSkeleton.getHiddenColumnsInRange({ startColumn: 0, endColumn: 8 }).includes(5)], [true, true]);
      assert.deepEqual(((m) => [m.startRow, m.endRow, m.startColumn, m.endColumn])(sheetSkeleton.getCellWithMergeInfoByIndex(2, 2)), [2, 3, 2, 3]);
      assert.equal(spreadsheet.isHit(new L.Vector2(100, 100)), true);
      spreadsheet.setForceDisableGridlines(true);
      assert.equal(spreadsheet.forceDisableGridlines, true);
      spreadsheet.setForceDisableGridlines(false);
      assert.equal(spreadsheet.forceDisableGridlines, false);
      sheetEngine.dispose();
      // CASE-06: Slide page navigation and thumbnail rendering
      const slideContainer = document.createElement('div');
      slideContainer.style.width = '760px';
      slideContainer.style.height = '460px';
      document.body.appendChild(slideContainer);
      const slideEngine = new L.Engine('slide-engine', { elementWidth: 700, elementHeight: 420, dpr: 1 });
      slideEngine.mount(slideContainer, false);
      const page = (key, color) => {
        const pageScene = new L.Scene(key, slideEngine);
        pageScene.transformByState({ width: 640, height: 360, scaleX: 1, scaleY: 1 });
        new L.Viewport(L.MAIN_VIEW_PORT_KEY, pageScene, { left: 0, top: 0, width: 420, height: 240, active: true, allowCache: false, bufferEdgeX: 8, bufferEdgeY: 6 });
        pageScene.addObject(new L.Rect(`${key}-rect`, { left: 24, top: 24, width: 120, height: 70, fill: color, stroke: '#222222' }), 1);
        return pageScene;
      };
      page('page-a', '#cc8844');
      page('page-b', '#4488cc');
      const slide = new L.Slide('slide-main', { width: 640, height: 360 });
      slide.enableNav();
      const keys = [];
      slide.subSceneChanged$.subscribeEvent((s) => keys.push(s.sceneKey));
      slide.addPageScene(slideEngine.getScene('page-a'));
      slide.addPageScene(slideEngine.getScene('page-b'));
      assert.equal(slide.getSubScenes().size, 2);
      assert.deepEqual(keys, ['page-a', 'page-b']);
      assert.equal(slide.getActiveSubScene().sceneKey, 'page-b');
      slide.activeFirstPage();
      assert.equal(slide.getActiveSubScene().sceneKey, 'page-a');
      const navigated = [];
      slide.slideChangePageByNavigation$.subscribeEvent((key) => navigated.push(String(key)));
      slide.getActiveSubScene().getObject(L.SLIDE_NAVIGATION_KEY.RIGHT).onPointerDown$.emitEvent({});
      assert.equal(slide.getActiveSubScene().sceneKey, 'page-b');
      slide.getActiveSubScene().getObject(L.SLIDE_NAVIGATION_KEY.LEFT).onPointerDown$.emitEvent({});
      assert.equal(slide.getActiveSubScene().sceneKey, 'page-a');
      assert.deepEqual(navigated, ['page-b', 'page-a']);
      const thumb = new L.Canvas({ width: 320, height: 180, pixelRatio: 1 });
      slide.renderToThumb(thumb.getContext(), 'page-a', 0.5, 0.5);
      const thumbDraws = drawsOf(thumb);
      assert.ok(thumbDraws.length >= 1);
      assert.ok(findNodeInFill(thumbDraws, (n) => n.type === 'rect' && n.props.width === 120 && n.props.height === 70 && n.transform[0] === 0.5 && n.transform[3] === 0.5 && n.transform[4] === 12 && n.transform[5] === 12));
      slideEngine.dispose();
      univer.dispose();
      assert.equal(typeof globalThis.document, 'object');
    });
    assert.equal(typeof globalThis.document, 'undefined');
    assert.equal(typeof globalThis.window, 'undefined');
  });

  console.log(JSON.stringify({
    status: 'passed', node: process.versions.node, mode, version: pkg.version,
    cases: ['identity', 'inventory-and-audited-rewrites', ...cases.slice(2)],
  }));
})().catch((error) => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
