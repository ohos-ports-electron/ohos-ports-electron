'use strict';
// Host smoke for @ohos-ports-electron/docs-ui. Runs after the ordinary npm install of the frozen
// candidate tgz on a Node host WITHOUT a DOM (CI compatibility matrix, Node 20.18.1+).
//
// What this covers honestly:
//   - package identity, the 252-file inventory and the 8 build files that carry the mandatory
//     identity rewrites (inlined UniverDocsUIPlugin.packageName, facade self-imports); the port
//     adds no runtime patch and the inlined plugin version stays 0.25.2;
//   - the ESM entries (package main / exports import, /facade, the 19 /locale/* packs) on every host,
//     with the opentype.js `module` resolution rule as a resolve hook and, on Node 20.18.x, the ESM
//     load hook; the CommonJS entries wherever require(esm) exists and the upstream dependency allows
//     it (the loader outcome is reported: @univerjs/icons 1.4.0 ships a CommonJS build Node cannot load);
//   - the DOM-free surface: document-body-to-HTML conversion, custom-block and table helpers, drawing
//     position conversion, menu ids and schema keys, command ids, table source generation, the 19
//     locale packs and the exported surface;
//   - the Facade mixin on a real Univer instance: createUniverDoc / getUniverDoc / getActiveDocument,
//     the FDocument identity accessors and the edit-path helper (model-level contract; the renderer's
//     render registry is a no-op stand-in because the render engine plugin is DOM/Canvas bound).
// What it does NOT cover: registering UniverDocsUIPlugin (its render modules need document, window and
// Canvas 2D), selection rendering, the clipboard services, the editor and the React components; those
// are exercised on the device by the roster in demos/test-plan.json, which runs the same scenarios
// inside the Electron-OH renderer process on the real Chromium DOM.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'docs-ui');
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

// @univerjs/icons 1.4.0 (a direct dependency of this package) is the only dependency whose CommonJS build the CommonJS
// entry needs and Node's loader cannot use: its manifest names ./dist/cjs/index.js in exports.require while the tarball
// ships index.cjs (and that file requires ./<icon>.js siblings that are shipped as .cjs). Upstream
// @univerjs/docs-ui@0.25.2 behaves identically; the package main and the renderer bundle use the ESM build. The reference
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
  const attempt = () => ({ docsUi: self(pkg.name), facade: self(pkg.name + '/facade'), core: self('@univerjs/core') });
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

function makeBody(dataStream, extra = {}) {
  return {
    dataStream,
    textRuns: [{ st: 0, ed: Math.max(0, dataStream.length - 2), ts: {} }],
    paragraphs: [{ startIndex: Math.max(0, dataStream.length - 2) }],
    sectionBreaks: [{ startIndex: Math.max(0, dataStream.length - 1) }],
    customBlocks: [],
    ...extra,
  };
}

async function main() {
  const LOCALES = ['ar-SA', 'ca-ES', 'de-DE', 'en-US', 'es-ES', 'fa-IR', 'fr-FR', 'id-ID', 'it-IT', 'ja-JP', 'ko-KR', 'pl-PL', 'pt-BR', 'ru-RU', 'sk-SK', 'vi-VN', 'zh-CN', 'zh-HK', 'zh-TW'];
  const REWRITTEN = ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js', 'lib/umd/index.js', 'lib/facade.js', 'lib/es/facade.js', 'lib/cjs/facade.js', 'lib/umd/facade.js'];

  await check('identity, inventory and the audited identity rewrites', async () => {
    assert.equal(pkg.name, '@ohos-ports-electron/docs-ui');
    assert.equal(pkg.version, '0.25.2-electron-oh.0');
    assert.equal(pkg.openharmony.upstream, '@univerjs/docs-ui@0.25.2');
    const files = walk(pkgRoot);
    assert.equal(files.length, 252);
    for (const rel of ['lib/index.js', 'lib/facade.js', 'lib/index.css', 'LICENSE', 'README.md', 'lib/types/index.d.ts', 'lib/types/facade/index.d.ts',
      ...LOCALES.map((l) => `lib/es/locale/${l}.js`), ...LOCALES.map((l) => `lib/cjs/locale/${l}.js`), ...LOCALES.map((l) => `lib/umd/locale/${l}.js`), ...LOCALES.map((l) => `lib/locale/${l}.js`)]) {
      assert.ok(files.includes(rel), `missing ${rel}`);
    }
    assert.equal(files.filter((rel) => rel.startsWith('lib/types/')).length, 164);
    for (const rel of ['lib/index.js', 'lib/es/index.js', 'lib/cjs/index.js']) {
      const text = read(rel);
      assert.ok(text.includes('var name = "@ohos-ports-electron/docs-ui";'), rel);
      assert.ok(!text.includes('var name = "@univerjs/docs-ui";'), rel);
      assert.ok(text.includes('var version = "0.25.2";'), rel);
    }
    const umd = read('lib/umd/index.js');
    assert.ok(umd.includes('`@ohos-ports-electron/docs-ui`') && !umd.includes('`@univerjs/docs-ui`'));
    assert.ok(umd.includes('`0.25.2`'));
    assert.ok(umd.includes('`@univerjs/docs`'), 'the sibling package name is untouched');
    for (const [rel, needle] of [['lib/facade.js', '} from "@ohos-ports-electron/docs-ui";'], ['lib/es/facade.js', '} from "@ohos-ports-electron/docs-ui";'],
      ['lib/cjs/facade.js', 'require("@ohos-ports-electron/docs-ui");'], ['lib/umd/facade.js', 'require("@ohos-ports-electron/docs-ui")'], ['lib/umd/facade.js', '`@ohos-ports-electron/docs-ui`']]) {
      assert.ok(read(rel).includes(needle), `${rel}: ${needle}`);
    }
    for (const rel of REWRITTEN) assert.ok(!/from ['"]@univerjs\/docs-ui['"]|require\(['"]@univerjs\/docs-ui['"]\)|`@univerjs\/docs-ui`/.test(read(rel)), rel);
    // the dependency names stay upstream
    for (const name of ['@univerjs/core', '@univerjs/docs', '@univerjs/engine-render', '@univerjs/ui', '@univerjs/drawing', '@univerjs/design', '@univerjs/icons']) {
      assert.ok(pkg.dependencies[name], name);
    }
    assert.ok(pkg.peerDependencies.react && pkg.peerDependencies.rxjs);
    assert.ok(read('lib/es/index.js').includes('from "@univerjs/engine-render"') && read('lib/es/index.js').includes('from "react/jsx-runtime"'));
    assert.ok(read('lib/es/facade.js').includes('from "@univerjs/core/facade"'));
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
    const es = { docsUi: await esm(pkg.name, 'index.js'), facade: await esm(pkg.name, 'facade.js'), core: await esm('@univerjs/core', 'index.js') };
    runtime = { mode: cjs.loaded ? 'cjs+esm' : needsLoadHook ? 'esm-node20-hooks' : 'esm', cjs: cjs.cjs, es, cjsLoader: cjs };
    // the CommonJS entry is verified whenever the host and the upstream dependency allow it; its loader outcome is reported
    assert.equal(typeof cjs.loaded, 'boolean');
    assert.ok(cjs.loaded || cjs.plainLoader.startsWith('not available') || cjs.plainLoader.includes('the upstream @univerjs/icons tarball omits'));
    for (const [label, mod] of Object.entries({ cjs: cjs.cjs && cjs.cjs.docsUi, esm: es.docsUi })) {
      if (!mod) continue;
      assert.equal(mod.UniverDocsUIPlugin.pluginName, 'DOC_UI_PLUGIN', label);
      assert.equal(mod.UniverDocsUIPlugin.packageName, '@ohos-ports-electron/docs-ui', label);
      assert.equal(mod.UniverDocsUIPlugin.version, '0.25.2', label);
      assert.equal(typeof mod.UniverDocsUIPlugin, 'function', label);
    }
    assert.equal(es.docsUi.UniverDocsUIPlugin.packageName, '@ohos-ports-electron/docs-ui');
  });

  await check('plugin identity, commands, menu ids and the exported surface', async () => {
    const UI = runtime.cjs ? runtime.cjs.docsUi : runtime.es.docsUi;
    for (const key of ['UniverDocsUIPlugin', 'DocsRenderService', 'DocSelectionRenderService', 'DocStateChangeManagerService', 'DocContentInsertService', 'DocCanvasPopManagerService',
      'DocEventManagerService', 'DocIMEInputManagerService', 'DocParagraphMenuService', 'DocPrintInterceptorService', 'EditorService', 'DocUIController', 'DocAutoFormatService',
      'IDocClipboardService', 'IEditorService', 'DOCS_VIEW_KEY', 'VIEWPORT_KEY', 'DOCS_COMPONENT_DEFAULT_Z_INDEX', 'DOCS_COMPONENT_MAIN_LAYER_INDEX', 'DOCS_COMPONENT_HEADER_LAYER_INDEX',
      'DOCS_COMPONENT_BACKGROUND_LAYER_INDEX', 'DOC_VERTICAL_PADDING', 'TEXT_RANGE_LAYER_INDEX', 'FLOAT_TOOLBAR_MENU_POSITION', 'NORMAL_TEXT_SELECTION_PLUGIN_NAME',
      'InsertCommand', 'DeleteCommand', 'DeleteLeftCommand', 'DeleteRightCommand', 'DeleteCustomBlockCommand', 'SetInlineFormatCommand', 'SetInlineFormatBoldCommand',
      'SetInlineFormatItalicCommand', 'SetInlineFormatUnderlineCommand', 'SetInlineFormatStrikethroughCommand', 'SetInlineFormatSubscriptCommand', 'SetInlineFormatSuperscriptCommand',
      'SetInlineFormatFontSizeCommand', 'SetInlineFormatFontFamilyCommand', 'SetInlineFormatTextColorCommand', 'SetInlineFormatTextBackgroundColorCommand',
      'ResetInlineFormatTextBackgroundColorCommand', 'BreakLineCommand', 'EnterCommand', 'TabCommand', 'AfterSpaceCommand', 'IMEInputCommand', 'BulletListCommand', 'OrderListCommand',
      'CheckListCommand', 'ToggleCheckListCommand', 'QuickListCommand', 'ListOperationCommand', 'ChangeListNestingLevelCommand', 'ChangeListTypeCommand', 'AlignLeftCommand',
      'AlignCenterCommand', 'AlignRightCommand', 'AlignJustifyCommand', 'AlignOperationCommand', 'HorizontalLineCommand', 'CreateDocTableCommand', 'DocTableInsertRowCommand',
      'DocTableInsertRowAboveCommand', 'DocTableInsertRowBellowCommand', 'DocTableInsertColumnCommand', 'DocTableInsertColumnLeftCommand', 'DocTableInsertColumnRightCommand',
      'DocTableDeleteRowsCommand', 'DocTableDeleteColumnsCommand', 'DocTableDeleteTableCommand', 'DocTableTabCommand', 'DocCopyCommand', 'DocCutCommand',
      'DocPasteCommand', 'InnerPasteCommand', 'DocSelectAllCommand', 'CoverContentCommand', 'CutContentCommand', 'ReplaceContentCommand', 'ReplaceSelectionCommand', 'ReplaceSnapshotCommand',
      'ReplaceTextRunsCommand', 'MergeTwoParagraphCommand', 'InsertCustomRangeCommand', 'MoveDocBlockCommand', 'MoveCursorOperation', 'MoveSelectionOperation',
      'SetParagraphNamedStyleCommand', 'SetDocZoomRatioCommand', 'SetDocZoomRatioOperation', 'SwitchDocModeCommand', 'UpdateCommand', 'DocCreateTableOperation', 'NodePositionConvertToCursor',
      'NodePositionConvertToRectRange', 'TextRange', 'RectRange', 'Editor', 'RichTextEditor', 'DocsUIMenuSchema', 'PastePluginLark', 'PastePluginUniver', 'PastePluginWord',
      'useEditor', 'useEditorClickOutside', 'useIsFocusing', 'useKeyboardEvent', 'useLeftAndRightArrow', 'useOnChange', 'useResize', 'whenDocAndEditorFocused']) {
      assert.ok(key in UI, `missing export ${key}`);
    }
    assert.equal(UI.FLOAT_TEXT_STYLE_MENU_ID, 'doc.menu.float-text-style');
    assert.equal(UI.DOC_CONTENT_INSERT_MENU_ID, 'doc.menu.content-insert');
    assert.equal(UI.EMPTY_PARAGRAPH_MENU_ID, 'doc.menu.empty-paragraph');
    assert.equal(UI.INSERT_BELLOW_MENU_ID, 'doc.menu.insert-bellow');
    assert.equal(UI.DOCS_VIEW_KEY.MAIN, '__Document_Render_Main__');
    assert.equal(UI.DOCS_VIEW_KEY.BACKGROUND, '__Document_Render_Background__');
    assert.equal(UI.DeleteCommand.id, 'doc.command.delete-text');
    assert.equal(UI.BreakLineCommand.id, 'doc.command.break-line');
    assert.equal(UI.BulletListCommand.id, 'doc.command.bullet-list');
    assert.equal(UI.AlignCenterCommand.id, 'doc.command.align-center');
    assert.equal(UI.DocSelectAllCommand.id, 'doc.command.select-all');
    assert.equal(UI.SetInlineFormatCommand.id, 'doc.command.set-inline-format');
    assert.equal(UI.InsertCommand.id, UI.EditorInsertTextCommandId);
    assert.equal(UI.DocCopyCommand.id, 'univer.command.copy');
    assert.equal(UI.DocCutCommand.id, 'univer.command.cut');
    assert.equal(UI.DocPasteCommand.id, 'univer.command.paste');
  });

  await check('DOM-free utilities: HTML conversion, custom blocks, tables, drawing positions, menu ids', async () => {
    const UI = runtime.cjs ? runtime.cjs.docsUi : runtime.es.docsUi;
    const core = runtime.cjs ? runtime.cjs.core : runtime.es.core;
    assert.deepEqual(UI.getCustomBlockIdsInSelections({ dataStream: 'Hello world\r\n', customBlocks: [{ startIndex: 2, blockId: 'blk-1' }] }, [{ startOffset: 0, endOffset: 5 }]), ['blk-1']);
    assert.deepEqual(UI.getCustomBlockIdsInSelections({ customBlocks: [{ startIndex: 9, blockId: 'blk-2' }] }, [{ startOffset: 0, endOffset: 5 }]), []);
    assert.deepEqual(UI.getCustomBlockIdsInSelections({}, [{ startOffset: 0, endOffset: 5 }]), []);
    const tables = [{ startIndex: 2, endIndex: 20, tableId: 't-1' }];
    assert.equal(UI.hasParagraphInTable({ startIndex: 5 }, tables), true);
    assert.equal(UI.hasParagraphInTable({ startIndex: 0 }, tables), false);
    assert.equal(UI.hasParagraphInTable({ startIndex: 20 }, tables), false);
    const cellA = { path: ['skeTables', 'table-1', 'rows', 0, 'cells', 0] };
    const cellB = { path: ['skeTables', 'table-1', 'rows', 0, 'cells', 1] };
    assert.equal(UI.isInSameTableCell(cellA, cellA), true);
    assert.equal(UI.isInSameTableCell(cellA, cellB), false);
    assert.equal(UI.isInSameTableCell({ path: ['body'] }, { path: ['body'] }), false);
    const position = { positionH: { relativeFrom: 0, posOffset: 10 }, positionV: { relativeFrom: 0, posOffset: 20 }, size: { width: 30, height: 40 }, angle: 0 };
    assert.deepEqual(UI.docDrawingPositionToTransform(position), { left: 10, top: 20, width: 30, height: 40 });
    const back = UI.transformToDocDrawingPosition({ left: 10, top: 20, width: 30, height: 40, angle: 15 }, 4, 6);
    assert.equal(back.size.width, 30);
    assert.equal(back.size.height, 40);
    assert.equal(back.positionH.posOffset, 6);
    assert.equal(back.positionV.posOffset, 14);
    assert.equal(back.angle, 15);
    assert.equal(back.positionH.relativeFrom, core.ObjectRelativeFromH.MARGIN);
    assert.equal(back.positionV.relativeFrom, core.ObjectRelativeFromV.PAGE);
    assert.equal(UI.getDocBlockRangeMenuId('table'), 'doc.block-range.table.menu');
    for (const key of ['doc.menu.float-toolbar', 'ribbon.start.format', 'ribbon.start.layout', 'ribbon.insert.media', 'contextMenu.mainArea', 'contextMenu.paragraph']) {
      assert.ok(key in UI.DocsUIMenuSchema, `DocsUIMenuSchema.${key}`);
    }
    const tableSource = UI.genTableSource(2, 3, 400);
    assert.equal(tableSource.tableRows.length, 2);
    assert.equal(tableSource.tableColumns.length, 3);
    assert.equal(tableSource.tableColumns[0].size.width.v, 400 / 3);
    assert.equal(tableSource.tableRows[0].tableCells.length, 3);
    assert.equal(tableSource.tableId.length, 6);
    // document body -> HTML (the CASE-04 fixture: heading semantics, bold run and a stripped control character)
    const html = UI.convertBodyToHtml({
      id: 'doc-html',
      body: {
        dataStream: 'Title\r\nBody\u0008 text\r\n',
        textRuns: [{ st: 0, ed: 5, ts: { bl: 1 } }],
        paragraphs: [{ startIndex: 5, paragraphStyle: { namedStyleType: core.NamedStyleType.HEADING_1 } }, { startIndex: 17 }],
        sectionBreaks: [{ startIndex: 18 }],
        customBlocks: [],
      },
    });
    assert.ok(html.includes('role="heading"') && html.includes('aria-level="1"'), html.slice(0, 220));
    assert.ok(html.includes('UniverHeading') && html.includes('<strong>Title</strong>'), html.slice(0, 220));
    assert.ok(html.includes('UniverNormal') && !html.includes('\u0008'), html.slice(0, 220));
    const plain = UI.convertBodyToHtml({ id: 'doc-plain', body: makeBody('Hello world\r\n') });
    assert.equal(plain.replace(/<[^>]+>/g, ''), 'Hello world');
    assert.ok(plain.includes('UniverNormal'), plain);
  });

  await check('the 19 locale packs (ESM subpaths and CommonJS subpaths where require(esm) exists)', async () => {
    const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
    assert.equal(LOCALES.length, 19);
    for (const locale of LOCALES) {
      const mod = (await import(pathToFileURL(self.resolve(`${pkg.name}/lib/es/locale/${locale}.js`)).href)).default;
      assert.equal(typeof mod['docs-ui'], 'object', locale);
      assert.ok(typeof mod['docs-ui'].toolbar === 'object' && typeof mod['docs-ui'].toolbar.undo === 'string' && mod['docs-ui'].toolbar.undo.length > 0, `${locale}:toolbar.undo`);
      if (runtime.cjs) {
        const cjsMod = self(`${pkg.name}/locale/${locale}`);
        assert.equal(typeof cjsMod['docs-ui'], 'object', `${locale} (cjs)`);
        assert.equal(cjsMod['docs-ui'].toolbar.undo, mod['docs-ui'].toolbar.undo, `${locale} (cjs)`);
      }
    }
    const en = (await import(pathToFileURL(self.resolve(`${pkg.name}/lib/es/locale/en-US.js`)).href)).default;
    const zh = (await import(pathToFileURL(self.resolve(`${pkg.name}/lib/es/locale/zh-CN.js`)).href)).default;
    assert.equal(en['docs-ui'].toolbar.undo, 'Undo');
    assert.equal(zh['docs-ui'].toolbar.undo, '撤销');
  });

  await check('facade entry mixes the Docs UI facade into the core facade (ESM; CommonJS where require(esm) exists)', async () => {
    const self = require('node:module').createRequire(path.join(pkgRoot, 'package.json'));
    const core = runtime.es.core;
    // the facade module exports FDocument only: it extends the core FUniver mixin when loaded
    assert.deepEqual(Object.keys(runtime.es.facade), ['FDocument']);
    assert.equal(typeof runtime.es.facade.FDocument, 'function');
    const coreFacade = await import(pathToFileURL(self.resolve('@univerjs/core/lib/es/facade.js')).href);
    assert.equal(typeof coreFacade.FUniver.newAPI, 'function');
    // a real Univer instance exposes the Docs UI facade methods the device roster drives (CASE-01 step 2 and step 7)
    const univer = new core.Univer({ locale: core.LocaleType.EN_US, locales: { [core.LocaleType.EN_US]: {} } });
    const injector = univer.__getInjector();
    // FDocument takes the renderer's render registry (IRenderManagerService) as its fifth dependency; the render engine plugin
    // (DOM/Canvas bound) is not registered on this host, so a no-op stand-in without render units is registered instead
    const engineRender = await import(pathToFileURL(self.resolve('@univerjs/engine-render/lib/es/index.js')).href);
    injector.add([engineRender.IRenderManagerService, { getRenderById: () => undefined }]);
    const api = coreFacade.FUniver.newAPI(univer);
    for (const method of ['createUniverDoc', 'getUniverDoc', 'getActiveDocument']) assert.equal(typeof api[method], 'function', `FUniver.${method}`);
    const doc = api.createUniverDoc({ id: 'doc-1', title: 'Test Doc', body: makeBody('Hello world\r\n'), documentStyle: { pageSize: { width: 594.3, height: 840.51 } } });
    assert.equal(doc.getId(), 'doc-1');
    assert.equal(doc.getName(), 'Test Doc');
    assert.equal(doc.getSnapshot().body.dataStream, 'Hello world\r\n');
    assert.equal(api.getUniverDoc('doc-1').getId(), 'doc-1');
    assert.equal(api.getActiveDocument().getId(), 'doc-1');
    const model = injector.get(core.IUniverInstanceService).getUniverDocInstance('doc-1');
    const UI = runtime.cjs ? runtime.cjs.docsUi : runtime.es.docsUi;
    assert.deepEqual(UI.getRichTextEditPath(model, ''), ['body']);
    assert.throws(() => UI.getRichTextEditPath(model, 'seg-x'), /Document data model must have headers or footers when update by segment id/);
    // a document model without a body is rejected before any renderer service is touched (CASE-01 step 7)
    const emptyDoc = new runtime.es.facade.FDocument({ getUnitId: () => 'doc-empty', getSnapshot: () => ({ id: 'doc-empty' }) }, injector,
      injector.get(core.IUniverInstanceService), injector.get(core.ICommandService), injector.get(core.IResourceManagerService), injector.get(engineRender.IRenderManagerService));
    assert.throws(() => emptyDoc.appendText('x'), /The document body is empty/);
    // the text-writing facade methods wait for the renderer's DocSelectionRenderService; the DOM-less host stops here
    univer.dispose();
  });

  console.log(JSON.stringify({ package: `${pkg.name}@${pkg.version}`, mode: runtime.mode, node: process.version, cjsLoader: runtime.cjsLoader, cases, pass: cases.length }));
}

main().catch((error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
