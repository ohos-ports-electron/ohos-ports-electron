'use strict';
// Host regression for @ohos-ports-electron/tiptap-pm: imports every public subpath
// and exercises the document/state/transform/commands/tables APIs headlessly.
const fs = require('node:fs');
const path = require('node:path');

const cases = {
  'CASE-01': async (ctx) => {
    const model = require('@ohos-ports-electron/tiptap-pm/model');
    const schema = new model.Schema({
      nodes: {
        doc: { content: 'paragraph+' },
        paragraph: { group: 'block', content: 'text*' },
        text: {},
      },
      marks: { strong: {} },
    });
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('hello')])]);
    ctx.check(0, doc.textContent === 'hello');
    ctx.check(1, doc.childCount === 1);
  },
  'CASE-02': async (ctx) => {
    const state = require('@ohos-ports-electron/tiptap-pm/state');
    const model = require('@ohos-ports-electron/tiptap-pm/model');
    const schema = new model.Schema({
      nodes: { doc: { content: 'paragraph+' }, paragraph: { group: 'block', content: 'text*' }, text: {} },
    });
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('abc')])]);
    const editor = state.EditorState.create({ doc });
    ctx.check(0, editor.doc.textContent === 'abc');
  },
  'CASE-03': async (ctx) => {
    const transform = require('@ohos-ports-electron/tiptap-pm/transform');
    const model = require('@ohos-ports-electron/tiptap-pm/model');
    const schema = new model.Schema({
      nodes: { doc: { content: 'paragraph+' }, paragraph: { group: 'block', content: 'text*' }, text: {} },
    });
    const doc = schema.node('doc', null, [schema.node('paragraph', null, [schema.text('a')])]);
    const tr = new transform.Transform(doc);
    tr.delete(1, 2);
    ctx.check(0, tr.doc.textContent === '');
  },
  'CASE-04': async (ctx) => {
    const commands = require('@ohos-ports-electron/tiptap-pm/commands');
    ctx.check(0, typeof commands.toggleMark === 'function');
    ctx.check(1, typeof commands.deleteSelection === 'function');
  },
  'CASE-05': async (ctx) => {
    const tables = require('@ohos-ports-electron/tiptap-pm/tables');
    ctx.check(0, typeof tables.tableNodes === 'function');
    ctx.check(1, typeof tables.TableMap === 'function');
  },
  'CASE-06': async (ctx) => {
    const subpaths = ['changeset', 'commands', 'dropcursor', 'gapcursor', 'history', 'inputrules',
      'keymap', 'model', 'schema-list', 'state', 'tables', 'transform', 'view'];
    for (const subpath of subpaths) {
      ctx.check(subpaths.indexOf(subpath), require(`@ohos-ports-electron/tiptap-pm/${subpath}`) !== undefined);
    }
  },
};

async function run(config, resultsPath) {
  const results = [];
  let allPassed = true;
  for (const [id, fn] of Object.entries(cases)) {
    const checks = [];
    const ctx = {
      case: { id },
      check(cp, ok) { checks.push({ cp, ok: ok === true }); },
      inContext: async () => { throw new Error('host regression is headless'); },
      block(reason) { throw new Error(reason); },
    };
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
