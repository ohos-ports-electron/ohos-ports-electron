'use strict';
// Host smoke for @ohos-ports-electron/sheets. Runs after the ordinary npm install
// of the frozen candidate tgz. This is host compatibility evidence, not a
// HarmonyOS device run. Works on Node 20.18.1 and later.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'sheets');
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

// Dependencies of the candidate that ship an ESM `module` build but no `exports` map (opentype.js 2.x): Node's ESM loader
// resolves them to the CommonJS/UMD `main` file, and `@univerjs/engine-render` cannot bind the named export `parse` from
// it. The demo payload staging gives the installed manifest the exports map `import` -> module file (the reference build
// rule); the smoke expresses the same rule as a resolve hook, so node_modules stays untouched.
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

const hooks = () => {
  const { register } = require('node:module');
  const url = (source) => 'data:text/javascript,' + encodeURIComponent(source);
  register(url(RESOLVE_HOOK));
  const [major, minor] = process.versions.node.split('.').map(Number);
  const needsLoadHook = major === 20 && minor < 19;
  if (needsLoadHook) register(url(LOAD_HOOK));
  return needsLoadHook;
};

async function loadRuntime() {
  // Bare specifiers resolved from inside the package (package self-reference through exports), like any consumer.
  const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
  // 1. The CommonJS entries wherever require(esm) exists (Node 20.19+/22.12+).
  let cjs = null;
  try {
    // the CommonJS locale entries export the locale table itself, the ESM ones export it as `default`
    cjs = { sheets: self(pkg.name), facade: self(pkg.name + '/facade'), core: self('@univerjs/core'), coreFacade: self('@univerjs/core/facade'),
      formula: self('@univerjs/engine-formula'), zhCN: self(pkg.name + '/locale/zh-CN'), enUS: self(pkg.name + '/locale/en-US') };
  } catch (error) {
    if (error.code !== 'ERR_REQUIRE_ESM') throw error;
  }
  // 2. The ESM entries (package main / exports import), which the device suite loads on every target.
  const needsLoadHook = hooks();
  const esm = (name, rel) => import(pathToFileURL(self.resolve(name + '/lib/es/' + rel)).href);
  const es = { sheets: await esm(pkg.name, 'index.js'), facade: await esm(pkg.name, 'facade.js'), core: await esm('@univerjs/core', 'index.js'),
    coreFacade: await esm('@univerjs/core', 'facade.js'), formula: await esm('@univerjs/engine-formula', 'index.js'),
    zhCN: (await esm(pkg.name, 'locale/zh-CN.js')).default, enUS: (await esm(pkg.name, 'locale/en-US.js')).default };
  return { mode: cjs ? 'cjs+esm' : needsLoadHook ? 'esm-node20-hooks' : 'esm', cjs, es, runtime: cjs || es };
}

(async () => {
  await check('identity', () => {
    assert.equal(pkg.name, '@ohos-ports-electron/sheets');
    assert.equal(pkg.version, '0.25.2-electron-oh.0');
    assert.equal(pkg.license, 'Apache-2.0');
    assert.equal(pkg.repository.directory, 'ports/sheets/0.25.2');
    assert.equal(pkg.main, './lib/es/index.js');
    assert.equal(pkg.module, './lib/es/index.js');
    assert.equal(pkg.types, './lib/types/index.d.ts');
    assert.equal(pkg.exports['.'].import, './lib/es/index.js');
    assert.equal(pkg.exports['.'].require, './lib/cjs/index.js');
    assert.equal(pkg.exports['./facade'].import, './lib/es/facade.js');
    assert.equal(pkg.exports['./facade'].require, './lib/cjs/facade.js');
    assert.equal(pkg.exports['./locale/*'].import, './lib/es/locale/*.js');
    assert.deepEqual(pkg.dependencies, { '@univerjs/core': '0.25.2', '@univerjs/engine-formula': '0.25.2', '@univerjs/engine-render': '0.25.2',
      '@univerjs/protocol': '0.25.2', '@univerjs/rpc': '0.25.2' });
    assert.deepEqual(pkg.peerDependencies, { rxjs: '>=7.0.0' });
  });

  await check('inventory-and-audited-rewrites', () => {
    const files = walk(pkgRoot).sort();
    assert.equal(files.length, 377);
    for (const rel of ['LICENSE', 'README.md', 'lib/index.js', 'lib/facade.js', 'lib/es/index.js', 'lib/es/facade.js', 'lib/es/locale/zh-CN.js',
      'lib/cjs/index.js', 'lib/cjs/facade.js', 'lib/umd/index.js', 'lib/umd/facade.js', 'lib/locale/zh-CN.js', 'lib/types/index.d.ts',
      'lib/types/facade/index.d.ts']) {
      assert.ok(files.includes(rel), 'missing ' + rel);
    }
    // the facade entries resolve the package by its port name in every build and in the declarations
    assert.ok(read('lib/es/facade.js').includes('} from "@ohos-ports-electron/sheets";'));
    assert.ok(read('lib/facade.js').includes('} from "@ohos-ports-electron/sheets";'));
    assert.ok(read('lib/cjs/facade.js').includes('require("@ohos-ports-electron/sheets");'));
    assert.ok(read('lib/umd/facade.js').includes('require("@ohos-ports-electron/sheets")'));
    assert.ok(read('lib/umd/facade.js').includes('`@ohos-ports-electron/sheets`'));
    assert.equal(/@univerjs\/sheets(?!-ui)/.test(read('lib/es/facade.js') + read('lib/cjs/facade.js') + read('lib/umd/facade.js')), false);
    assert.equal(files.filter((rel) => rel.startsWith('lib/types/') && rel.endsWith('.dts') && /from '@univerjs\/sheets';/.test(read(rel))).length, 0);
    assert.equal(files.filter((rel) => rel.startsWith('lib/types/facade/') && rel.endsWith('.d.ts') && /from '@ohos-ports-electron\/sheets';/.test(read(rel))).length, 11);
    // inlined plugin identity: port name, upstream version (sibling packages compare the version)
    for (const rel of ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js']) {
      assert.ok(read(rel).includes('var name = "@ohos-ports-electron/sheets";'), rel);
      assert.ok(read(rel).includes('var version = "0.25.2";'), rel);
    }
    assert.ok(read('lib/umd/index.js').includes('=`@ohos-ports-electron/sheets`,') && read('lib/umd/index.js').includes('=`0.25.2`;'));
    // the FWorkbook.getUrl host guard is present in every facade build
    for (const rel of ['lib/es/facade.js', 'lib/facade.js', 'lib/cjs/facade.js']) {
      assert.ok(read(rel).includes('getUrl() {\n\t\tif (typeof location === "undefined") {\n\t\t\treturn "";\n\t\t}\n\t\treturn location.href;\n\t}'), rel);
    }
    assert.ok(read('lib/umd/facade.js').includes('getUrl(){if(typeof location===`undefined`)return``;return location.href}'));
  });

  const { mode, cjs, es, runtime } = await loadRuntime();

  await check('runtime-entries-and-plugin-identity', () => {
    for (const rt of cjs ? [cjs, es] : [es]) {
      assert.equal(typeof rt.sheets.UniverSheetsPlugin, 'function');
      assert.equal(rt.sheets.UniverSheetsPlugin.packageName, '@ohos-ports-electron/sheets');
      assert.equal(rt.sheets.UniverSheetsPlugin.version, '0.25.2');
      assert.equal(typeof rt.sheets.UniverFormulaEnginePlugin, 'undefined'); // stays in its own package
      assert.equal(typeof rt.formula.UniverFormulaEnginePlugin, 'function');
      for (const name of ['FWorkbook', 'FWorksheet', 'FRange', 'FSelection', 'FSheetHooks', 'FWorkbookPermission']) assert.equal(typeof rt.facade[name], 'function', name);
      assert.equal(typeof rt.sheets.SetRangeValuesCommand.id, 'string');
      assert.equal(typeof rt.sheets.SheetInterceptorService, 'function');
      assert.equal(typeof rt.zhCN.sheets.tabs.sheet, 'string');
      assert.equal(rt.enUS.sheets.tabs.sheet, 'Sheet');
    }
  });

  await check('workbook-facade-commands-and-geturl-guard', async () => {
    const { core, coreFacade, formula, sheets, zhCN, enUS } = runtime;
    const univer = new core.Univer({ locale: core.LocaleType.ZH_CN, locales: { [core.LocaleType.ZH_CN]: zhCN, [core.LocaleType.EN_US]: enUS } });
    univer.registerPlugin(formula.UniverFormulaEnginePlugin);
    univer.registerPlugin(sheets.UniverSheetsPlugin);
    const injector = univer.__getInjector();
    const api = coreFacade.FUniver.newAPI(injector);
    const workbook = api.createWorkbook({ id: 'smoke-book', name: 'Smoke', sheetOrder: ['s1'], styles: {},
      sheets: { s1: { id: 's1', name: 'Sheet1', rowCount: 20, columnCount: 10, cellData: {} } } });
    assert.equal(workbook.getId(), 'smoke-book');
    assert.equal(api.getActiveWorkbook().getId(), 'smoke-book');
    const sheet = workbook.getActiveSheet();
    const range = sheet.getRange('A1:B2');
    await range.setValues([[1, 'x'], [true, 2]]);
    assert.deepEqual(range.getValues(), [[1, 'x'], [1, 2]]);
    assert.deepEqual(range.getDisplayValues(), [['1', 'x'], ['1', '2']]);
    range.setBackgroundColor('#ffff00');
    assert.equal(range.getBackground(), '#ffff00');
    await sheet.getRange('C1').setValue('before');
    await sheet.getRange('C1').setValue('after');
    assert.equal(sheet.getRange('C1').getValue(), 'after');
    workbook.undo();
    assert.equal(sheet.getRange('C1').getValue(), 'before');
    workbook.redo();
    assert.equal(sheet.getRange('C1').getValue(), 'after');
    assert.equal(await injector.get(core.ICommandService).executeCommand(sheets.EmptyMutation.id, {}), true);
    // FWorkbook.getUrl: the host guard returns an empty string without a location global and keeps the page URL with one
    assert.equal(await withGlobals({ location: undefined }, () => workbook.getUrl()), '');
    assert.equal(await withGlobals({ location: { href: 'https://univer.example/sheets?book=smoke-book' } }, () => workbook.getUrl()),
      'https://univer.example/sheets?book=smoke-book');
    assert.equal(typeof globalThis.location, 'undefined');
    workbook.dispose(); // FWorkbook.dispose is callable and does not throw
    univer.dispose();
  });

  console.log(JSON.stringify({
    status: 'passed', node: process.versions.node, mode, version: pkg.version,
    cases: ['identity', 'inventory-and-audited-rewrites', ...cases.slice(2)],
  }));
})().catch((error) => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
