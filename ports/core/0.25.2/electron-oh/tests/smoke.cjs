'use strict';
// Host smoke for @ohos-ports-electron/core. Runs after the ordinary npm install
// of the frozen candidate tgz. This is host compatibility evidence, not a
// HarmonyOS device run. Works on Node 20.18.1 and later.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'core');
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

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function loadRuntime() {
  // Bare specifiers resolved from inside the package (package self-reference through exports), like any consumer.
  const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
  // 1. The CommonJS entries wherever require(esm) exists (Node 20.19+/22.12+).
  try {
    return { mode: 'cjs', core: self(pkg.name), facade: self(pkg.name + '/facade') };
  } catch (error) {
    if (error.code !== 'ERR_REQUIRE_ESM') throw error;
  }
  const esm = (rel) => import(pathToFileURL(path.join(pkgRoot, rel)).href);
  // 2. Node 20.18.x (embedded in Electron-OH 34) cannot detect ESM syntax in type-less .js files: mark such files as
  //    modules in a load hook so the same delivered bytes run through Node's ESM loader.
  const [major, minor] = process.versions.node.split('.').map(Number);
  const needsHook = major === 20 && minor < 19;
  if (needsHook) {
    const { register } = require('node:module');
    const hook = [
      "import fs from 'node:fs';",
      "import { fileURLToPath } from 'node:url';",
      'export async function load(url, context, nextLoad) {',
      '  const result = await nextLoad(url, context);',
      "  if (result.format !== 'commonjs') return result;",
      "  const source = result.source == null ? (url.startsWith('file:') ? fs.readFileSync(fileURLToPath(url), 'utf8') : null)",
      "    : typeof result.source === 'string' ? result.source : Buffer.from(result.source).toString('utf8');",
      '  if (source == null) return result;',
      "  return /^\\s*(?:import\\s*[\\w{*\'\"]|export\\s*(?:\\{|\\*|default\\b|const\\b|let\\b|var\\b|function\\b|class\\b|async\\b))/m.test(source)",
      "    ? { ...result, format: 'module', source } : result;",
      '}',
    ].join('\n');
    register('data:text/javascript,' + encodeURIComponent(hook));
  }
  // 3. The ESM entries (module syntax detected by Node 20.19+/22.7+).
  return { mode: needsHook ? 'esm-node20-hook' : 'esm', core: await esm(pkg.exports['.'].import), facade: await esm(pkg.exports['./facade'].import) };
}

(async () => {
  await check('identity', () => {
    assert.equal(pkg.name, '@ohos-ports-electron/core');
    assert.equal(pkg.version, '0.25.2-electron-oh.0');
    assert.equal(pkg.license, 'Apache-2.0');
    assert.equal(pkg.repository.directory, 'ports/core/0.25.2');
    assert.equal(pkg.main, './lib/es/index.js');
    assert.equal(pkg.module, './lib/es/index.js');
    assert.equal(pkg.types, './lib/types/index.d.ts');
    assert.equal(pkg.exports['.'].import, './lib/es/index.js');
    assert.equal(pkg.exports['.'].require, './lib/cjs/index.js');
    assert.equal(pkg.exports['./facade'].import, './lib/es/facade.js');
    assert.equal(pkg.exports['./facade'].require, './lib/cjs/facade.js');
  });

  await check('inventory-and-audited-rewrites', () => {
    const files = walk(pkgRoot).sort();
    assert.equal(files.length, 206);
    for (const rel of ['LICENSE', 'README.md', 'lib/index.js', 'lib/facade.js', 'lib/es/index.js', 'lib/es/facade.js', 'lib/cjs/index.js',
      'lib/cjs/facade.js', 'lib/umd/index.js', 'lib/umd/facade.js', 'lib/types/index.d.ts', 'lib/types/facade/index.d.ts']) {
      assert.ok(files.includes(rel), 'missing ' + rel);
    }
    // the facade entries resolve the package by its port name in every build and in the declarations
    assert.ok(read('lib/es/facade.js').includes('} from "@ohos-ports-electron/core";'));
    assert.ok(read('lib/facade.js').includes('} from "@ohos-ports-electron/core";'));
    assert.ok(read('lib/cjs/facade.js').includes('require("@ohos-ports-electron/core");'));
    assert.ok(read('lib/umd/facade.js').includes('require("@ohos-ports-electron/core")'));
    assert.ok(read('lib/umd/facade.js').includes('`@ohos-ports-electron/core`'));
    assert.equal(/@univerjs\/core/.test(read('lib/es/facade.js') + read('lib/cjs/facade.js') + read('lib/umd/facade.js')), false);
    assert.ok(files.filter((rel) => rel.startsWith('lib/types/facade/') && rel.endsWith('.d.ts') && /from '@univerjs\/core';/.test(read(rel))).length === 0);
    // inlined plugin identity: port name, upstream version (sibling packages compare the version)
    for (const rel of ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js']) {
      assert.ok(read(rel).includes('var name = "@ohos-ports-electron/core";'), rel);
      assert.ok(read(rel).includes('var version = "0.25.2";'), rel);
    }
    assert.ok(read('lib/umd/index.js').includes('ng=`@ohos-ports-electron/core`,rg=`0.25.2`;'));
    // the four DOM-boundary guards are present in every runtime build
    for (const rel of ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js', 'lib/umd/index.js']) {
      const text = read(rel);
      assert.ok(text.includes('openharmony'), rel + ' OpenHarmony detection');
      assert.ok(text.includes('OpenHarmony'), rel + ' OpenHarmony detection');
      assert.ok(text.includes('ArkWeb'), rel + ' ArkWeb detection');
      assert.ok(text.includes('typeof navigator'), rel + ' navigator guard');
      assert.ok(text.includes('typeof Image'), rel + ' image guard');
      assert.ok(text.includes('typeof requestAnimationFrame'), rel + ' animation frame fallback');
      assert.ok(text.includes('typeof URL'), rel + ' blob URL fallback');
    }
  });

  const { mode, core, facade } = await loadRuntime();

  await check('runtime-entries-and-plugin-identity', () => {
    assert.equal(typeof core.Univer, 'function');
    assert.equal(typeof core.Plugin, 'function');
    assert.equal(core.Plugin.packageName, '@ohos-ports-electron/core');
    assert.equal(core.Plugin.version, '0.25.2');
    assert.equal(typeof core.DocumentDataModel, 'function');
    assert.equal(typeof core.Workbook, 'function');
    for (const name of ['FUniver', 'FUtil', 'FEnum', 'FEventName', 'FBlob', 'FBase', 'FBaseInitialable']) assert.equal(typeof facade[name], 'function', name);
    assert.equal(facade.FUtil.get(), facade.FUtil.get());
    assert.equal(facade.FUtil.get().tools, core.Tools);
    assert.equal(facade.FUtil.get().rectangle, core.Rectangle);
    assert.equal(facade.FUtil.get().numfmt, core.numfmt);
  });

  await check('univer-instance-services-and-commands', async () => {
    const { Univer, LocaleType, LogLevel, UniverInstanceType, IUniverInstanceService, ICommandService, CommandType, Workbook, LifecycleStages } = core;
    const univer = new Univer({ locale: LocaleType.EN_US, darkMode: true, logLevel: LogLevel.SILENT });
    const injector = univer.__getInjector();
    const instances = injector.get(IUniverInstanceService);
    const commands = injector.get(ICommandService);
    assert.equal(injector.get(core.LocaleService).getCurrentLocale(), LocaleType.EN_US);
    assert.equal(injector.get(core.ThemeService).darkMode, true);
    const api = facade.FUniver.newAPI(univer);
    const workbook = univer.createUnit(UniverInstanceType.UNIVER_SHEET, {
      id: 'smoke-book', name: 'Smoke', appVersion: '0.25.2', locale: LocaleType.EN_US, styles: {}, sheetOrder: ['s1'], resources: [],
      sheets: { s1: { id: 's1', name: 'Sheet1', rowCount: 10, columnCount: 10, cellData: { 0: { 0: { v: 1 } } } } },
    });
    assert.ok(workbook instanceof Workbook);
    assert.equal(workbook.getUnitId(), 'smoke-book');
    assert.equal(instances.getUnit('smoke-book'), workbook);
    assert.equal(instances.getUnitType('smoke-book'), UniverInstanceType.UNIVER_SHEET);
    assert.equal(workbook.getSheetBySheetName('Sheet1').getCell(0, 0).v, 1);
    assert.ok(api.getCurrentLifecycleStage() >= LifecycleStages.Ready);
    let calls = 0;
    commands.registerCommand({ id: 'smoke.command', type: CommandType.COMMAND, handler: () => { calls += 1; return true; } });
    assert.equal(await commands.executeCommand('smoke.command'), true);
    assert.equal(calls, 1);
    assert.equal(instances.disposeUnit('smoke-book'), true);
    assert.equal(instances.getUnit('smoke-book') ?? null, null);
    univer.dispose();
    univer.dispose();
  });

  await check('document-and-rich-text-model', () => {
    const { DocumentDataModel, RichTextBuilder, TextStyleBuilder, BooleanNumber, BuildTextUtils } = core;
    const model = new DocumentDataModel({ id: 'smoke-doc', title: 'Smoke Doc', body: { dataStream: 'Hello World\r\n', paragraphs: [{ startIndex: 11 }] } });
    assert.equal(model.getUnitId(), 'smoke-doc');
    assert.equal(model.getTitle(), 'Smoke Doc');
    assert.equal(model.sliceBody(0, 5).dataStream, 'Hello');
    assert.equal(BuildTextUtils.transform.getPlainText(model.getBody().dataStream), 'Hello World');
    const textStyle = TextStyleBuilder.create({ ff: 'Inter', fs: 14, bl: BooleanNumber.TRUE }).build();
    assert.equal(textStyle.ff, 'Inter');
    const richText = RichTextBuilder.create(RichTextBuilder.newEmptyData())
      .insertText('Hello')
      .insertLink(' Univer', 'https://univer.ai');
    assert.ok(richText.toPlainText().includes('Hello'));
    assert.equal(richText.getLinks().length, 1);
    model.dispose();
  });

  await check('tools-navigator-guards-and-ohos-detection', async () => {
    const { Tools } = core;
    assert.equal(typeof Tools.getSystemType(), 'string');
    assert.equal(typeof Tools.getBrowserType(), 'string');
    assert.equal(await withGlobals({ navigator: undefined }, () => Tools.getSystemType()), 'Unknown system');
    assert.equal(await withGlobals({ navigator: undefined }, () => Tools.getBrowserType()), 'Unknown browser');
    assert.equal(await withGlobals({ navigator: undefined }, () => Tools.isTablet()), false);
    assert.equal(await withGlobals({ navigator: undefined }, () => Tools.isIPhone()), false);
    assert.equal(await withGlobals({ navigator: { platform: 'openharmony', userAgent: 'OpenHarmony/7.0 Node.js/24' } }, () => Tools.getSystemType()), 'OpenHarmony');
    assert.equal(await withGlobals({ navigator: { platform: 'openharmony', userAgent: 'Mozilla/5.0 (OpenHarmony; ArkWeb) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } }, () => Tools.getBrowserType()), 'ArkWeb');
    assert.equal(await withGlobals({ navigator: { platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, () => Tools.getSystemType()), 'Windows 10');
    assert.equal(await withGlobals({ navigator: { platform: 'MacIntel', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X)' } }, () => Tools.getSystemType()), 'Mac');
    assert.equal(await withGlobals({ navigator: { platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' } }, () => Tools.getBrowserType()), 'Chrome');
  });

  await check('delay-animation-frame-fallback', async () => {
    const started = Date.now();
    await withGlobals({ requestAnimationFrame: undefined, cancelAnimationFrame: undefined }, () => core.delayAnimationFrame(2));
    const elapsed = Date.now() - started;
    assert.ok(elapsed >= 24 && elapsed < 5000, 'elapsed ' + elapsed);
    let scheduled = 0;
    await withGlobals({ requestAnimationFrame: (callback) => { scheduled += 1; return setTimeout(() => callback(Date.now()), 5); } }, () => core.delayAnimationFrame(2));
    assert.equal(scheduled, 2);
  });

  await check('code-to-blob-fallbacks', async () => {
    let captured = null;
    const renderer = await withGlobals({ window: { URL: { createObjectURL(blob) { captured = blob; return 'blob:renderer'; } } } }, () => core.codeToBlob('console.log(1)'));
    assert.equal(renderer, 'blob:renderer');
    assert.ok(captured instanceof Blob);
    assert.equal(captured.type, 'text/javascript');
    assert.equal(await captured.text(), 'console.log(1)');
    const nodeUrl = await withGlobals({ window: undefined }, () => core.codeToBlob('console.log(1)'));
    assert.ok(typeof nodeUrl === 'string' && nodeUrl.startsWith('blob:'), 'url ' + nodeUrl);
    assert.equal(await withGlobals({ window: undefined, URL: { createObjectURL: undefined } }, () => core.codeToBlob('console.log(1)')), '');
  });

  await check('image-cache-guard', async () => {
    const { ImageCacheMap, ImageSourceType, Injector } = core;
    const withoutImage = await withGlobals({ Image: undefined, window: undefined }, async () => {
      const cacheMap = new ImageCacheMap(new Injector(), 10);
      const first = cacheMap.getImage(ImageSourceType.URL, 'https://example.com/a.png');
      const second = cacheMap.getImage(ImageSourceType.URL, 'https://example.com/a.png');
      await sleep(20);
      return { first, second };
    });
    assert.deepEqual(withoutImage, { first: null, second: null });
    const created = [];
    class FakeImage {
      constructor() {
        this.src = '';
        this.onload = null;
        this.onerror = null;
        created.push(this);
      }
      setAttribute() {}
      removeAttribute() {}
    }
    const withImage = await withGlobals({ Image: FakeImage }, async () => {
      const cacheMap = new ImageCacheMap(new Injector(), 10);
      const first = cacheMap.getImage(ImageSourceType.URL, 'https://example.com/b.png');
      await sleep(10);
      const cached = cacheMap.getImage(ImageSourceType.URL, 'https://example.com/b.png');
      return { first, cached, count: created.length, src: created[0] && created[0].src };
    });
    assert.deepEqual({ first: withImage.first, count: withImage.count, src: withImage.src }, { first: null, count: 1, src: 'https://example.com/b.png' });
    assert.equal(withImage.cached, created[0]);
  });

  console.log(JSON.stringify({
    status: 'passed', node: process.versions.node, mode, version: pkg.version,
    cases: ['identity', 'inventory-and-audited-rewrites', ...cases.slice(2)],
  }));
})().catch((error) => {
  console.error(error && error.stack || error);
  process.exitCode = 1;
});
