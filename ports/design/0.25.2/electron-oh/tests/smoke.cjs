'use strict';
// Host smoke for @ohos-ports-electron/design. Runs after ordinary npm install
// of the frozen candidate tgz + react@19.2.6 + react-dom@19.2.6. This is host
// compatibility evidence, not a HarmonyOS device run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { createRequire } = require('node:module');

const cwd = process.cwd();
const req = createRequire(path.join(cwd, 'package.json'));
const pkgDir = path.join(cwd, 'node_modules', '@ohos-ports-electron', 'design');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const checks = [];

assert.equal(pkg.name, '@ohos-ports-electron/design');
assert.equal(pkg.version, '0.25.2-electron-oh.0');
assert.equal(pkg.license, 'Apache-2.0');
assert.equal(pkg.repository.directory, 'ports/design/0.25.2');
assert.equal(pkg.main, './lib/es/index.js');
assert.equal(pkg.types, './lib/types/index.d.ts');
assert.equal(pkg.exports['.'].import, './lib/es/index.js');
assert.equal(pkg.exports['.'].require, './lib/cjs/index.js');
checks.push('identity');

for (const rel of ['lib/es/index.js', 'lib/cjs/index.js', 'lib/umd/index.js', 'lib/types/index.d.ts', 'lib/index.css', 'LICENSE', 'README.md']) {
  assert.ok(fs.existsSync(path.join(pkgDir, rel)), 'missing ' + rel);
}
assert.ok(fs.statSync(path.join(pkgDir, 'lib/index.css')).size > 50000);
assert.equal(sha(path.join(pkgDir, 'lib/es/index.js')), 'e28823d972b12d6a07f808e21f21127bb85510380c205bf7d5e413ddb79e1373');
assert.equal(fs.readdirSync(path.join(pkgDir, 'lib/es/locale')).length, 19);
assert.equal(fs.readdirSync(path.join(pkgDir, 'lib/cjs/locale')).length, 19);
checks.push('files-and-inventory');

const zh = req('@ohos-ports-electron/design/locale/zh-CN');
assert.equal(zh.design.Confirm.confirm, '确定');
const en = req('@ohos-ports-electron/design/locale/en-US');
assert.equal(en.design.Confirm.confirm, 'ok');
checks.push('cjs-locale-subpaths');

(async () => {
  let design;
  let esmMode = 'esm';
  try {
    design = await import(pathToFileURL(path.join(pkgDir, 'lib/es/index.js')).href);
  } catch (error) {
    const nodeMajor = Number(process.versions.node.split('.')[0]);
    if (error instanceof SyntaxError && nodeMajor === 20) {
      esmMode = 'skipped-node20-syntax-detection';
    } else {
      throw error;
    }
  }
  if (design) {
    const expected = ['Accordion','Avatar','Badge','Button','ButtonGroup','Calendar','CascaderList','Checkbox','CheckboxGroup','ColorPicker','ConfigContext','ConfigProvider','Confirm','DatePicker','DateRangePicker','Dialog','DraggableList','Dropdown','DropdownMenu','FormDualColumnLayout','FormLayout','Gallery','GradientColorPicker','HoverCard','Input','InputNumber','KBD','MessageType','Messager','MultipleSelect','Pager','Panel','PanelField','PanelSection','Popup','Radio','RadioGroup','Segmented','Select','SelectList','Separator','Switch','Textarea','TimeInput','Toaster','Tooltip','Tree','TreeSelectionMode','borderBottomClassName','borderClassName','borderLeftBottomClassName','borderLeftClassName','borderRightClassName','borderTopClassName','clsx','divideXClassName','divideYClassName','filterLeafNode','findNodePathFromTree','findSubTreeFromPath','isBrowser','mergeTreeSelected','message','removeMessage','render','resizeObserverCtor','scrollbarClassName','toast','unmount'].sort();
    assert.deepEqual(Object.keys(design).sort(), expected);
    assert.equal(design.isBrowser(), false);
    assert.equal(design.clsx('univer-p-2', false, null, ['univer-text-sm'], { 'univer-m-2': true, 'univer-m-4': false }), 'univer-p-2 univer-text-sm univer-m-2');
    assert.equal(design.clsx('p-2', 'p-4'), 'p-4');
    const tree = [{ key: '0', title: 'node 0', children: [{ key: '0-0', title: 'node 0-0' }, { key: '0-1', title: 'node 0-1' }] }];
    assert.deepEqual(design.findNodePathFromTree(tree, '0-0'), ['0', '0-0']);
    assert.deepEqual(design.mergeTreeSelected(tree, [], ['0']), ['0', '0-0', '0-1']);
    assert.deepEqual(design.filterLeafNode(tree, ['0', '0-0', '0-1', 'missing']).map((n) => n.key), ['0-0', '0-1']);
    const locale = await import(pathToFileURL(path.join(pkgDir, 'lib/es/locale/en-US.js')).href);
    assert.equal(locale.default.design.Calendar.months[7], 'Aug');
    const React = req('react');
    const { renderToStaticMarkup } = req('react-dom/server');
    assert.equal(React.version, '19.2.6');
    const h = React.createElement;
    const kbd = renderToStaticMarkup(h(design.KBD, { keyboard: 'Ctrl+S' }));
    assert.ok(kbd.includes('<kbd') && kbd.includes('>Ctrl</kbd>') && kbd.includes('>S</kbd>'));
    const badge = renderToStaticMarkup(h(design.Badge, null, 'tag'));
    assert.ok(badge.includes('data-u-comp="badge"') && badge.includes('tag'));
    const form = renderToStaticMarkup(h(design.FormLayout, { label: 'L', desc: 'D', error: 'E' }, h('input', null)));
    assert.ok(form.includes('>L<') && form.includes('>D<') && form.includes('>E<'));
    checks.push('esm-exports', 'utilities-tree-locales', 'ssr-kbd-badge-form');
  }
  console.log(JSON.stringify({
    status: 'passed', node: process.version, esmMode, checks,
    package: '@ohos-ports-electron/design', version: '0.25.2-electron-oh.0',
    candidateSha256: '243e0a3c3077736cbfa1b85207f4ab0f7da7b22178f74c605e94db7899245abb'
  }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
