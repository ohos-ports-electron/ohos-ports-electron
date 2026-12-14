'use strict';
// Host regression for @ohos-ports-electron/tiptap-react: validate the public
// exports and the core re-export without a DOM (device Chromium runs separately).
const fs = require('node:fs');
const path = require('node:path');

const cases = {
  'CASE-01': async (ctx) => {
    const api = require('@ohos-ports-electron/tiptap-react');
    for (const name of ['EditorContent', 'useEditor', 'useEditorState', 'EditorProvider',
      'ReactNodeViewRenderer', 'NodeViewWrapper', 'NodeViewContent', 'Tiptap']) {
      ctx.check(['EditorContent', 'useEditor', 'useEditorState', 'EditorProvider',
        'ReactNodeViewRenderer', 'NodeViewWrapper', 'NodeViewContent', 'Tiptap'].indexOf(name),
        typeof api[name] === 'function' || typeof api[name] === 'object');
    }
  },
  'CASE-02': async (ctx) => {
    const menus = require('@ohos-ports-electron/tiptap-react/menus');
    ctx.check(0, menus.BubbleMenu !== undefined);
    ctx.check(1, menus.FloatingMenu !== undefined);
  },
  'CASE-03': async (ctx) => {
    const api = require('@ohos-ports-electron/tiptap-react');
    const core = require('@tiptap/core');
    ctx.check(0, api.Editor === core.Editor);
    ctx.check(1, api.Node === core.Node);
    ctx.check(2, api.Extension === core.Extension);
  },
  'CASE-04': async (ctx) => {
    const pkgPath = path.join(path.dirname(require.resolve('@ohos-ports-electron/tiptap-react')), '..', 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    ctx.check(0, pkg.name === '@ohos-ports-electron/tiptap-react');
    ctx.check(1, pkg.version === '3.30.3-electron-oh.0');
    ctx.check(2, Boolean(pkg.exports && pkg.exports['.'] && pkg.exports['./menus']));
  },
};

async function run(config, resultsPath) {
  const results = [];
  let allPassed = true;
  for (const [id, fn] of Object.entries(cases)) {
    const checks = [];
    const ctx = { case: { id }, check(cp, ok) { checks.push({ cp, ok: ok === true }); },
                  inContext: async () => { throw new Error('host regression is headless'); },
                  block(reason) { throw new Error(reason); } };
    let result = 'pass';
    try { await fn(ctx); } catch (error) { result = 'fail'; }
    if (result === 'pass' && (checks.length === 0 || checks.some((item) => !item.ok))) result = 'fail';
    if (result !== 'pass') allPassed = false;
    results.push({ id, name: id, result, checks: checks.length });
  }
  const out = { status: allPassed ? 'passed' : 'failed', phase: 'candidate',
                targetId: 'host-' + process.version, results };
  if (resultsPath) {
    const target = /\.json$/.test(resultsPath) ? resultsPath : path.join(resultsPath, 'results.json');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(out, null, 2) + '\n');
  }
  return out;
}

module.exports = Object.assign({ run }, cases);
