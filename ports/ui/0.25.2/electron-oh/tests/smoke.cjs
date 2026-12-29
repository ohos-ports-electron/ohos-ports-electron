'use strict';
// Host smoke for @ohos-ports-electron/ui. Runs after the ordinary npm install of the frozen
// candidate tgz on a Node host WITHOUT a DOM (CI compatibility matrix, Node 20.18.1+).
//
// What this covers honestly:
//   - package identity, the 237-file inventory and the 13 build/declaration files that carry the
//     mandatory identity rewrites (inlined UniverUIPlugin.packageName, facade self-imports); the port
//     adds no runtime patch and the inlined plugin version stays 0.25.2;
//   - the ESM entries (package main / exports import, /facade, the 19 /locale/* packs) on every host,
//     with the opentype.js `module` resolution rule as a resolve hook and, on Node 20.18.x, the ESM
//     load hook; the CommonJS entries wherever require(esm) exists and the upstream dependency allows
//     it (the loader outcome is reported: @univerjs/icons 1.4.0 ships a CommonJS build Node cannot load);
//   - the DOM-free surface: the HTML/string style and text utilities, plain-text table conversion,
//     merge-data normalisation, menu config merging, the shortcut key enums and locale packs, and
//     react-dom/server rendering of the label components through a real Univer injector;
//   - the exported surface (components, controllers, services, facade classes).
// What it does NOT cover: the workbench, the React components and the DOM/Canvas/IndexedDB-bound
// services; those are exercised on the device by the roster in demos/test-plan.json, which runs the
// same scenarios inside the Electron-OH renderer process on the real Chromium DOM.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'ui');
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

// opentype.js 2.x (through @univerjs/engine-render) ships an ESM `module` build but no exports map: Node's ESM loader
// resolves it to the CommonJS/UMD `main` file and the ESM entry cannot bind the named export `parse` from it. The roster
// bundle resolves the `module` field through esbuild; the smoke expresses the same rule as a resolve hook.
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

// @univerjs/icons 1.4.0 (through @univerjs/design) is the only dependency whose CommonJS build the CommonJS entry of
// this package needs and Node's loader cannot use: its manifest names ./dist/cjs/index.js in exports.require while the
// tarball ships index.cjs (and that file requires ./<icon>.js siblings that are shipped as .cjs). Upstream
// @univerjs/ui@0.25.2 behaves identically; the package main and the renderer bundle use the ESM build. The reference
// build normalized the installed manifest (require -> ./dist/cjs/index.cjs) and the demo staging trees get the same
// metadata-only rule. The smoke loads the CommonJS entries through the plain loader first and reports the outcome; the
// manifest rule is then applied as a resolve shim (the npm-installed tree stays untouched) and the outcome reported again.
const MISSING_EXPORT_TARGETS = ['@univerjs/icons'];
const NOT_FOUND = ['ERR_MODULE_NOT_FOUND', 'MODULE_NOT_FOUND'];
function cjsResolveShim(state) {
  const Module = require('node:module');
  const original = Module._resolveFilename;
  Module._resolveFilename = function (request, ...rest) {
    try {
      return original.call(this, request, ...rest);
    } catch (error) {
      if (!NOT_FOUND.includes(error.code) || !MISSING_EXPORT_TARGETS.includes(request)) throw error;
      const manifestFile = Module._nodeModulePaths(pkgRoot).map((dir) => path.join(dir, ...request.split('/'), 'package.json')).find((file) => fs.existsSync(file));
      assert.ok(manifestFile, `package.json of ${request}`);
      const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      const rel = String(manifest.exports['.'].require).replace(/^\.\//, '');
      const stem = path.basename(rel).replace(/\.[^.]+$/, '');
      const siblings = fs.readdirSync(path.join(path.dirname(manifestFile), path.dirname(rel)))
        .filter((name) => name !== path.basename(rel) && /\.(js|cjs|mjs)$/.test(name) && name.replace(/\.[^.]+$/, '') === stem);
      if (siblings.length !== 1) throw error;
      state.manifestRule = `${request}: exports.require ${manifest.exports['.'].require} -> ./${rel.replace(/[^/]+$/, siblings[0])}`;
      return path.join(path.dirname(manifestFile), path.dirname(rel), siblings[0]);
    }
  };
  return () => { Module._resolveFilename = original; };
}

// The CommonJS entries load wherever require(esm) exists (Node 20.19+/22.12+): the nested builds require ESM-only dependencies.
function loadCommonJs() {
  const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
  const state = { loaded: false, plainLoader: 'loaded', manifestRule: 'not needed' };
  const attempt = () => ({ ui: self(pkg.name), facade: self(pkg.name + '/facade'), core: self('@univerjs/core') });
  const names = (error) => MISSING_EXPORT_TARGETS.filter((name) => error.message.includes(name) || error.message.includes(name.replace('/', '\\')));
  let cjs;
  try {
    cjs = attempt();
  } catch (error) {
    if (error.code === 'ERR_REQUIRE_ESM') {
      state.plainLoader = `not available on Node ${process.version} (${error.code}): the nested CommonJS builds require ESM-only dependencies`;
      return state;
    }
    if (!NOT_FOUND.includes(error.code) || !names(error).length) throw error;
    state.plainLoader = `${error.code}: the upstream ${names(error)[0]} tarball omits the file named by exports.require`;
  }
  if (!cjs) {
    const restore = cjsResolveShim(state);
    try {
      cjs = attempt();
    } catch (error) {
      if (!NOT_FOUND.includes(error.code)) throw error;
      state.manifestRule += `; the CommonJS build of ${names(error)[0] || 'a dependency'} is still not loadable: ${String(error.message).split('\n')[0]}`;
    } finally {
      restore();
    }
  }
  if (cjs) {
    state.loaded = true;
    state.cjs = cjs;
  }
  return state;
}

async function main() {
  const LOCALES = ['ar-SA', 'ca-ES', 'de-DE', 'en-US', 'es-ES', 'fa-IR', 'fr-FR', 'id-ID', 'it-IT', 'ja-JP', 'ko-KR', 'pl-PL', 'pt-BR', 'ru-RU', 'sk-SK', 'vi-VN', 'zh-CN', 'zh-HK', 'zh-TW'];
  const REWRITTEN = ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js', 'lib/umd/index.js', 'lib/facade.js', 'lib/es/facade.js', 'lib/cjs/facade.js', 'lib/umd/facade.js',
    'lib/types/facade/f-enum.d.ts', 'lib/types/facade/f-menu-builder.d.ts', 'lib/types/facade/f-shortcut.d.ts', 'lib/types/facade/f-univer.d.ts', 'lib/types/utils/di.d.ts'];

  await check('identity, inventory and the audited identity rewrites', async () => {
    assert.equal(pkg.name, '@ohos-ports-electron/ui');
    assert.equal(pkg.version, '0.25.2-electron-oh.0');
    assert.equal(pkg.openharmony.upstream, '@univerjs/ui@0.25.2');
    const files = walk(pkgRoot);
    assert.equal(files.length, 237);
    for (const rel of ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js', 'lib/umd/index.js', 'lib/facade.js', 'lib/index.css', 'LICENSE', 'README.md', 'lib/types/index.d.ts',
      ...LOCALES.map((l) => `lib/es/locale/${l}.js`), ...LOCALES.map((l) => `lib/cjs/locale/${l}.js`), ...LOCALES.map((l) => `lib/umd/locale/${l}.js`), ...LOCALES.map((l) => `lib/locale/${l}.js`)]) {
      assert.ok(files.includes(rel), `missing ${rel}`);
    }
    for (const rel of ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js']) {
      const text = read(rel);
      assert.ok(text.includes('var name = "@ohos-ports-electron/ui";'), rel);
      assert.ok(!text.includes('var name = "@univerjs/ui";'), rel);
      assert.ok(text.includes('var version = "0.25.2";'), rel);
    }
    const umd = read('lib/umd/index.js');
    assert.ok(umd.includes('`@ohos-ports-electron/ui`') && !umd.includes('`@univerjs/ui`'));
    assert.ok(umd.includes('`0.25.2`'));
    assert.ok(umd.includes('@univerjs/ui-adapter-vue3'), 'the unrelated adapter package name is untouched');
    for (const [rel, needle] of [['lib/facade.js', '} from "@ohos-ports-electron/ui";'], ['lib/es/facade.js', '} from "@ohos-ports-electron/ui";'],
      ['lib/cjs/facade.js', 'require("@ohos-ports-electron/ui");'], ['lib/umd/facade.js', 'require("@ohos-ports-electron/ui")'], ['lib/umd/facade.js', '`@ohos-ports-electron/ui`'],
      ['lib/types/facade/f-enum.d.ts', "from '@ohos-ports-electron/ui';"], ['lib/types/facade/f-menu-builder.d.ts', "from '@ohos-ports-electron/ui';"],
      ['lib/types/facade/f-shortcut.d.ts', "from '@ohos-ports-electron/ui';"], ['lib/types/facade/f-univer.d.ts', "from '@ohos-ports-electron/ui';"],
      ['lib/types/utils/di.d.ts', "declare module '@ohos-ports-electron/ui' {"]]) {
      assert.ok(read(rel).includes(needle), `${rel}: ${needle}`);
    }
    for (const rel of REWRITTEN) assert.ok(!/from ['"]@univerjs\/ui['"]|require\(['"]@univerjs\/ui['"]\)|declare module ['"]@univerjs\/ui['"]/.test(read(rel)), rel);
    // the dependency names stay upstream
    for (const name of ['@univerjs/core', '@univerjs/design', '@univerjs/engine-render', '@univerjs/icons', '@wendellhu/redi', 'localforage']) {
      assert.ok(pkg.dependencies[name], name);
    }
    assert.ok(read('lib/es/index.js').includes('from "@univerjs/engine-render"') && read('lib/es/index.js').includes('from "react/jsx-runtime"'));
  });

  let runtime;
  await check('ESM entries on every host; CommonJS entries where require(esm) exists and the upstream dependency allows it', async () => {
    // Bare specifiers resolved from inside the package (package self-reference through exports), like any consumer.
    const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
    // 1. The CommonJS entries wherever require(esm) exists (Node 20.19+/22.12+): the nested builds require ESM-only dependencies.
    const cjs = loadCommonJs();
    // 2. The ESM entries (package main / exports import): the build the device roster bundles for the renderer.
    const needsLoadHook = hooks();
    const esm = (name, rel) => import(pathToFileURL(self.resolve(name + '/lib/es/' + rel)).href);
    const es = { ui: await esm(pkg.name, 'index.js'), facade: await esm(pkg.name, 'facade.js'), core: await esm('@univerjs/core', 'index.js') };
    runtime = { mode: cjs.loaded ? 'cjs+esm' : needsLoadHook ? 'esm-node20-hooks' : 'esm', cjs: cjs.cjs, es, cjsLoader: cjs };
    // the CommonJS entry is verified whenever the host and the upstream dependency allow it; its loader outcome is reported
    assert.equal(typeof cjs.loaded, 'boolean');
    assert.ok(cjs.loaded || cjs.plainLoader.startsWith('not available') || cjs.plainLoader.includes('the upstream @univerjs/icons tarball omits'));
    for (const [label, mod] of Object.entries({ cjs: cjs.cjs && cjs.cjs.ui, esm: es.ui })) {
      if (!mod) continue;
      assert.equal(mod.UniverUIPlugin.pluginName, 'UNIVER_UI_PLUGIN', label);
      assert.equal(mod.UniverUIPlugin.packageName, '@ohos-ports-electron/ui', label);
      assert.equal(mod.UniverUIPlugin.version, '0.25.2', label);
      assert.equal(mod.UniverMobileUIPlugin.pluginName, 'UNIVER_MOBILE_UI_PLUGIN', label);
      assert.equal(mod.UniverMobileUIPlugin.packageName, '@ohos-ports-electron/ui', label);
      assert.equal(mod.UniverMobileUIPlugin.version, '0.25.2', label);
      assert.equal(typeof mod.UniverUIPlugin, 'function', label);
    }
    assert.equal(es.ui.UniverUIPlugin.packageName, '@ohos-ports-electron/ui');
  });

  await check('plugin identity, enums and the exported surface', async () => {
    const UI = runtime.cjs ? runtime.cjs.ui : runtime.es.ui;
    for (const key of ['UniverUIPlugin', 'UniverMobileUIPlugin', 'DesktopUIController', 'CanvasFloatDomService', 'ComponentManager', 'ZIndexManager', 'MenuManagerService',
      'ContextMenuService', 'DesktopDialogService', 'DesktopConfirmService', 'DesktopMessageService', 'DesktopNotificationService', 'DesktopLocalStorageService',
      'DesktopLocalFileService', 'DesktopLayoutService', 'DesktopRibbonService', 'DesktopSidebarService', 'DesktopZenZoneService', 'ShortcutService', 'ShortcutPanelService',
      'BrowserClipboardService', 'ThemeSwitcherService', 'CanvasPopupService', 'DesktopGalleryService', 'PlatformService', 'UIPartsService', 'ErrorController',
      'ILayoutService', 'IMenuManagerService', 'IShortcutService', 'IClipboardInterfaceService', 'IDialogService', 'IMessageService', 'INotificationService', 'IFontService',
      'IUIPartsService', 'IRibbonService', 'IZenZoneService', 'IContextMenuService', 'IBeforeCloseService', 'ComponentContainer', 'AnchoredContextMenu', 'ContextMenu',
      'FloatDom', 'CanvasPopup', 'RectPopup', 'Ribbon', 'ToolbarItem', 'Sidebar', 'ZenZone', 'Slider', 'ProgressBar', 'FontFamily', 'FontSize', 'CommonLabel', 'CustomLabel',
      'HeadingItem', 'useEvent', 'useObservable', 'useInjector', 'connectInjector', 'RediProvider', 'handleDomToJson', 'handleStringToStyle', 'splitSpanText',
      'handlePlainToJson', 'handleTableMergeData', 'sanitizeParsedHtml', 'parseHtmlFragment', 'parseHtmlDocument', 'textTrim', 'mergeMenuConfigs']) {
      assert.ok(key in UI, `missing export ${key}`);
    }
    assert.equal(typeof UI.connectInjector, 'function');
    assert.equal(typeof UI.handleDomToJson, 'function');
    assert.equal(UI.PLAIN_TEXT_CLIPBOARD_MIME_TYPE, 'text/plain');
    assert.equal(UI.HTML_CLIPBOARD_MIME_TYPE, 'text/html');
    assert.equal(UI.imageMimeTypeSet.size, 4);
    assert.ok(UI.imageMimeTypeSet.has('image/png'));
    assert.equal(UI.DISABLE_AUTO_FOCUS_KEY, 'DISABLE_AUTO_FOCUS');
    assert.equal(UI.UI_PLUGIN_CONFIG_KEY, 'ui.config');
    // the key, meta-key, menu-item and UI-part enums the package defines
    assert.equal(UI.KeyCode.B, 66);
    assert.equal(UI.KeyCode.ENTER, 13);
    assert.equal(UI.KeyCode.ESC, 27);
    for (const key of ['B', 'C', 'V', 'Z', 'Y', 'ENTER', 'ESC', 'A']) assert.ok(typeof UI.KeyCode[key] === 'number', `KeyCode.${key}`);
    for (const key of ['SHIFT', 'ALT', 'CTRL_COMMAND', 'MAC_CTRL']) assert.ok(typeof UI.MetaKeys[key] === 'number', `MetaKeys.${key}`);
    assert.equal(UI.MenuItemType.BUTTON, 0);
    assert.equal(UI.MenuItemType.SUBITEMS, 3);
    for (const key of ['HEADER', 'FOOTER', 'CONTENT', 'TOOLBAR', 'GLOBAL']) assert.ok(typeof UI.BuiltInUIPart[key] === 'string', `BuiltInUIPart.${key}`);
    assert.equal(UI.BuiltInUIPart.HEADER, 'header');
    assert.equal(UI.FONT_SIZE_LIST.length, 15);
    assert.equal(UI.HEADING_LIST.length, 8);
    assert.equal(UI.COMMON_LABEL_COMPONENT, 'UI_PLUGIN_COMMON_LABEL_COMPONENT');
    assert.equal(UI.COLOR_PICKER_COMPONENT, 'UI_COLOR_PICKER_COMPONENT');
    assert.equal(UI.CopyCommand.id, 'univer.command.copy');
    assert.equal(UI.PasteCommand.id, 'univer.command.paste');
    assert.equal(UI.CutCommand.id, 'univer.command.cut');
    assert.equal(UI.SheetPasteShortKeyCommandName, 'sheet.command.paste-by-short-key');
  });

  await check('DOM-free utilities', async () => {
    const UI = runtime.cjs ? runtime.cjs.ui : runtime.es.ui;
    const style = UI.handleStringToStyle(undefined, 'font-weight:bold;font-style:italic;font-size:12px;color:#ff0000');
    assert.deepEqual(style, { bl: 1, it: 1, fs: 9, cl: { rgb: 'rgb(255,0,0)' } });
    assert.deepEqual(UI.handleStringToStyle(), {});
    assert.deepEqual(UI.splitSpanText(''), ['']);
    assert.deepEqual(UI.splitSpanText('line1\nline2'), ['line1', '\r\nline2']);
    assert.deepEqual(UI.handlePlainToJson('a\tb\r\n1\t2\nonly'), [[{ v: 'a', m: 'a' }, { v: 'b', m: 'b' }], [{ v: '1', m: '1' }, { v: '2', m: '2' }]]);
    assert.deepEqual(UI.handlePlainToJson('a\t\n\tb'), [[{ v: 'a', m: 'a' }, null], [null, { v: 'b', m: 'b' }]]);
    assert.equal(UI.textTrim('  a  \n b \n'), 'a\nb');
    assert.equal(UI.textTrim(''), '');
    const merged = UI.handleTableMergeData([
      [{ v: 'A', mc: { rs: 1, cs: 0, r: 0, c: 0 } }, { mc: null }, { v: 'C', mc: { rs: 0, cs: 1, r: 0, c: 2 } }, { mc: null }],
      [{ mc: null }, { v: 'D' }, { v: 'E' }, { v: '' }],
    ], { startRow: 1, startColumn: 2 });
    assert.deepEqual(JSON.parse(JSON.stringify(merged)), {
      data: [[{ v: 'A' }, null, { v: 'C' }, null], [null, { v: 'D' }, { v: 'E' }, { v: '' }]],
      mergeData: [{ startRow: 1, endRow: 2, startColumn: 2, endColumn: 2 }, { startRow: 1, endRow: 1, startColumn: 4, endColumn: 5 }],
    });
    const mergedConfig = UI.mergeMenuConfigs({ id: 'cfg-item', type: 0, title: 'Orig' }, { type: 2, icon: 'icon-i', title: 'NewTitle', tooltip: 'NewTooltip', disabled: true });
    assert.equal(mergedConfig.type, 2);
    assert.equal(mergedConfig.icon, 'icon-i');
    assert.equal(mergedConfig.title, 'NewTitle');
    assert.equal(mergedConfig.tooltip, 'NewTooltip');
    const baseRef = { id: 'cfg-keep', type: 0 };
    assert.equal(UI.mergeMenuConfigs(baseRef, null), baseRef);
  });

  await check('the 19 locale packs (ESM subpaths and CommonJS subpaths where require(esm) exists)', async () => {
    const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
    const pick = (obj, p) => p.split('.').reduce((cur, key) => (cur == null ? undefined : cur[key]), obj);
    assert.equal(LOCALES.length, 19);
    for (const locale of LOCALES) {
      const mod = (await import(pathToFileURL(self.resolve(`${pkg.name}/lib/es/locale/${locale}.js`)).href)).default;
      assert.equal(typeof mod.ui, 'object', locale);
      for (const key of ['ui.toolbar.heading.normal', 'ui.ribbon.start', 'ui.ribbon.more', 'ui.shortcut.copy', 'ui.row', 'ui.column']) {
        assert.ok(typeof pick(mod, key) === 'string' && pick(mod, key).length > 0, `${locale}:${key}`);
      }
      if (runtime.cjs) {
        const cjsMod = self(`${pkg.name}/locale/${locale}`);
        assert.equal(typeof cjsMod.ui, 'object', `${locale} (cjs)`);
        assert.equal(cjsMod.ui.ribbon.start, mod.ui.ribbon.start, `${locale} (cjs)`);
      }
    }
    const en = (await import(pathToFileURL(self.resolve(`${pkg.name}/lib/es/locale/en-US.js`)).href)).default;
    const zh = (await import(pathToFileURL(self.resolve(`${pkg.name}/lib/es/locale/zh-CN.js`)).href)).default;
    assert.equal(pick(en, 'ui.toolbar.heading.normal'), 'Normal');
    assert.equal(pick(en, 'ui.ribbon.start'), 'Start');
    assert.equal(pick(en, 'ui.ribbon.more'), 'More');
    assert.equal(pick(en, 'ui.shortcut.copy'), 'Copy');
    assert.equal(pick(en, 'ui.row'), 'Row');
    assert.equal(pick(en, 'ui.column'), 'Column');
    assert.equal(pick(zh, 'ui.toolbar.heading.normal'), '正文');
    assert.equal(pick(zh, 'ui.ribbon.start'), '开始');
    assert.equal(pick(zh, 'ui.ribbon.more'), '更多');
    assert.equal(pick(zh, 'ui.shortcut.copy'), '复制');
    assert.equal(pick(zh, 'ui.row'), '行');
    assert.equal(pick(zh, 'ui.column'), '列');
  });

  await check('facade entry mixes the UI facade into the core facade (ESM; CommonJS where require(esm) exists)', async () => {
    const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
    const UI = runtime.es.ui;
    // the facade module exports nothing: it extends the core FEnum/FUniver/FShortcut/... mixins when loaded
    assert.equal(Object.keys(runtime.es.facade).length, 0);
    const coreFacade = await import(pathToFileURL(self.resolve('@univerjs/core/lib/es/facade.js')).href);
    assert.equal(typeof coreFacade.FUniver.newAPI, 'function');
    // a real Univer instance exposes the UI facade methods and enums the device roster drives (CASE-02)
    const core = runtime.es.core;
    const univer = new core.Univer({ locale: core.LocaleType.EN_US, locales: { [core.LocaleType.EN_US]: {} } });
    const api = coreFacade.FUniver.newAPI(univer);
    for (const method of ['getURL', 'getShortcut', 'getHooks', 'createMenu', 'createSubmenu', 'getComponentManager', 'showMessage', 'setUIVisible', 'isUIVisible',
      'registerUIPart', 'registerComponent', 'setCurrent', 'addFonts']) assert.equal(typeof api[method], 'function', `FUniver.${method}`);
    assert.equal(api.Enum.BuiltInUIPart, UI.BuiltInUIPart);
    assert.equal(api.Enum.KeyCode, UI.KeyCode);
    // the hooks and shortcut facades need the renderer services (IRenderManagerService, IShortcutService); the DOM-less host stops here
    univer.dispose();
  });

  await check('server rendering of the label components through the real injector (no DOM, no effects)', async () => {
    // react-dom/server renders the library's React components with a real Univer injector; layout effects, the workbench
    // and the DOM-bound services are out of reach without a document (see the header).
    const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
    const React = self('react');
    const { renderToStaticMarkup } = self('react-dom/server');
    const UI = runtime.es.ui;
    const core = runtime.es.core;
    const univer = new core.Univer({ locale: core.LocaleType.EN_US, locales: { [core.LocaleType.EN_US]: {} } });
    const injector = univer.__getInjector();
    injector.add([UI.ComponentManager]);
    const CommonLabel = UI.connectInjector(UI.CommonLabel, injector);
    const html = renderToStaticMarkup(React.createElement(CommonLabel, { value: 2, selections: [{ value: 1, label: 'ui.ribbon.start' }, { value: 2, label: 'ui.ribbon.insert' }] }));
    assert.ok(html.includes('>ui.ribbon.insert<'), html);
    const missing = renderToStaticMarkup(React.createElement(CommonLabel, { value: 99, selections: [{ value: 1, label: 'ui.ribbon.start' }] }));
    assert.ok(!missing.includes('ui.ribbon.start'), missing);
    const HeadingItem = UI.connectInjector(UI.HeadingItem, injector);
    const heading = renderToStaticMarkup(React.createElement(HeadingItem, { value: core.NamedStyleType.HEADING_1, text: 'ui.toolbar.heading.1' }));
    assert.ok(heading.includes('univer-font-bold') && heading.includes('font-size:20px'), heading);
    univer.dispose();
  });

  console.log(JSON.stringify({ package: `${pkg.name}@${pkg.version}`, mode: runtime.mode, node: process.version, cjsLoader: runtime.cjsLoader, cases, pass: cases.length }));
}

main().catch((error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
