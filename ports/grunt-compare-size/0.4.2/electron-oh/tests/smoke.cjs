'use strict';
const assert = require('node:assert/strict');
const childProcess = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'grunt-compare-size');
const pkg = require(path.join(pkgRoot, 'package.json'));
const cases = [];

async function check(name, fn) {
  await fn();
  cases.push(name);
}

// The task colours cells with the String getters that grunt's logger installs (colors package).
for (const color of ['red', 'green', 'grey']) {
  if (!Object.getOwnPropertyDescriptor(String.prototype, color)) {
    Object.defineProperty(String.prototype, color, { get() { return String(this); }, configurable: true, enumerable: false });
  }
}

// External git boundary: tasks/compare-size.js captures child_process.exec when it is loaded.
const realExec = childProcess.exec;
const git = { mode: 'missing', calls: [] };
childProcess.exec = function (command, callback) {
  git.calls.push(command);
  setImmediate(() => {
    if (git.mode === 'missing') return callback(new Error('Command failed: git branch --no-color --verbose --no-abbrev --contains HEAD'), '');
    if (/^git branch /.test(command)) {
      const branchLine = git.mode === 'detached' ? '* (HEAD detached at abc12345) abc1234567890 commit' : '* main abc1234567890 commit';
      return callback(null, branchLine + '\n  feature def6789012345 commit\n');
    }
    callback(git.mode === 'dirty' ? new Error('Command failed') : null, '');
  });
};

// Minimal stand-in for the grunt plugin host API that tasks/compare-size.js uses.
function createGrunt() {
  const tasks = new Map();
  const queue = [];
  const counters = { warnings: 0, errors: 0 };
  let config = {};
  let out = [];
  const absolute = rel => path.resolve(process.cwd(), rel);
  const log = {
    write(text) { out.push(String(text)); return log; },
    writeln(text) { out.push(text === undefined ? '\n' : String(text) + '\n'); return log; },
    warn(text) { counters.warnings += 1; return log.writeln('>> ' + String(text)); },
    error(text) { counters.errors += 1; return log.warn(text); },
    writetableln(widths, cells) {
      const line = cells.map((cell, i) => String(cell) + ' '.repeat(Math.max(0, widths[i] - String(cell).length)) + ' ').join('');
      return log.writeln(line.trimEnd());
    }
  };
  log.verbose = { write() { return log.verbose; }, error() { return log.verbose; } };
  const grunt = {
    config(key) { return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), config); },
    file: {
      expand(options, patterns) {
        const found = [];
        for (const pattern of [].concat(patterns || [])) {
          if (!/[*?]/.test(pattern)) {
            if (fs.existsSync(absolute(pattern)) && fs.statSync(absolute(pattern)).isFile()) found.push(pattern);
            continue;
          }
          const dir = path.dirname(pattern);
          const dirAbs = absolute(dir);
          if (!fs.existsSync(dirAbs)) continue;
          const matcher = new RegExp('^' + path.basename(pattern).split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
          for (const entry of fs.readdirSync(dirAbs).sort()) {
            if (matcher.test(entry) && fs.statSync(path.join(dirAbs, entry)).isFile()) found.push(dir + '/' + entry);
          }
        }
        return found;
      },
      read(rel) { return fs.readFileSync(absolute(rel), 'utf8'); },
      readJSON(rel) { return JSON.parse(fs.readFileSync(absolute(rel), 'utf8')); },
      write(rel, data) {
        fs.mkdirSync(path.dirname(absolute(rel)), { recursive: true });
        fs.writeFileSync(absolute(rel), data);
      }
    },
    task: { run(names) { queue.push(...[].concat(names)); } },
    registerTask(name, description, fn) { tasks.set(name, { fn: typeof description === 'function' ? description : fn }); },
    registerMultiTask(name, description, fn) { tasks.set(name, { multi: true, fn }); },
    initConfig(data) { config = data; },
    registered() { return [...tasks.keys()].sort(); },
    async run(taskName) {
      // grunt binds the longest registered "a:b:c" name; the rest of the parts are the task's arguments.
      const parts = taskName.split(':');
      let depth = parts.length;
      let task;
      do { task = tasks.get(parts.slice(0, depth).join(':')); } while (!task && --depth > 0);
      assert.ok(task, 'task not registered: ' + taskName);
      const name = parts.slice(0, depth).join(':');
      const flags = parts.slice(depth);
      // A multi task's first argument is its target (here the empty target); the rest are its flags.
      const flagMap = {};
      for (const flag of flags) if (flag || !task.multi) flagMap[flag] = true;
      let finish;
      const finished = new Promise(resolve => { finish = resolve; });
      const context = {
        flags: flagMap,
        errorCount: 0,
        options: () => Object.assign({}, grunt.config(name + '.options')),
        async: () => finish
      };
      if (task.multi) context.filesSrc = grunt.config(name + '.files');
      const before = { warnings: counters.warnings, errors: counters.errors };
      out = [];
      const returned = task.fn.call(context);
      if (task.multi && returned !== false) {
        let timer;
        await Promise.race([finished, new Promise((resolve, reject) => {
          timer = setTimeout(() => reject(new Error('task did not finish: ' + taskName)), 15000);
        })]);
        clearTimeout(timer);
      }
      const text = out.join('');
      return {
        taskName, text, ok: returned !== false,
        lines: text.split(/\r?\n/).map(line => line.replace(/[ \t]+$/, '')),
        warnings: counters.warnings - before.warnings,
        errors: counters.errors - before.errors
      };
    },
    async drain() {
      const ran = [];
      while (queue.length) ran.push(await grunt.run(queue.shift()));
      return ran;
    }
  };
  grunt.log = log;
  grunt.verbose = log.verbose;
  grunt.fail = counters;
  return grunt;
}

// Runs an alias task, then what it asked grunt.task.run to queue.
async function alias(name) {
  const own = await grunt.run(name);
  return [own].concat(await grunt.drain());
}

function findLine(lines, regex) {
  return lines.findIndex(line => regex.test(line));
}

function tableRows(lines, headerIndex) {
  const rows = [];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const match = /^\s*((?:[-+=?0-9]+\s+)+)(\S.*?)\s*$/.exec(lines[i]);
    if (!match) break;
    rows.push({ cells: match[1].trim().split(/\s+/), name: match[2].trim() });
  }
  return rows;
}

function rawTable(result) {
  const index = findLine(result.lines, /\sSizes$/);
  return index < 0 ? null : { columns: result.lines[index].trim().split(/\s+/).slice(0, -1), rows: tableRows(result.lines, index) };
}

function comparisonLabels(result) {
  return result.lines.map(line => /Compared to (.+?)\s*$/.exec(line)).filter(Boolean).map(match => match[1]);
}

function comparison(result, label) {
  const index = findLine(result.lines, new RegExp('Compared to ' + label + '\\s*$'));
  return index < 0 ? null : tableRows(result.lines, index);
}

function singleFileTable(result) {
  const index = findLine(result.lines, /^\s*raw\s+gz\s*$/);
  return index < 0 ? null : tableRows(result.lines, index);
}

function messageLines(result) {
  return result.lines.map(line => line.trim()).filter(line => line && !/^>>/.test(line));
}

const RUN_ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'gcs-smoke-'));
const ORIGINAL_CWD = process.cwd();
const SAMPLE_A = 'var alpha = 1;\nvar beta = 2;\n';
const SAMPLE_B = 'console.log("hello grunt-compare-size");\n';
const gz = text => text.replace(/\s+/g, '').length;

function fixture(name, options) {
  const opts = options || {};
  const dir = path.join(RUN_ROOT, name);
  fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'dist', 'a.js'), SAMPLE_A);
  fs.writeFileSync(path.join(dir, 'dist', 'b.js'), SAMPLE_B);
  const cache = opts.defaultCache ? '.sizecache.json' : (opts.cache || 'size-cache.json');
  const settings = {};
  if (!opts.defaultCache) settings.cache = cache;
  if (opts.compress !== false) settings.compress = { gz };
  grunt.initConfig({ compare_size: { files: ['dist/a.js', 'dist/b.js'], options: settings } });
  const expected = {
    'dist/a.js': { '': Buffer.byteLength(SAMPLE_A), gz: gz(SAMPLE_A) },
    'dist/b.js': { '': Buffer.byteLength(SAMPLE_B), gz: gz(SAMPLE_B) }
  };
  const cachePath = path.join(dir, cache);
  if (opts.cacheData !== undefined) {
    const data = typeof opts.cacheData === 'function' ? opts.cacheData(expected) : opts.cacheData;
    fs.writeFileSync(cachePath, typeof data === 'string' ? data : JSON.stringify(data));
  }
  process.chdir(dir);
  return { dir, cachePath, expected, readCache: () => JSON.parse(fs.readFileSync(cachePath, 'utf8')) };
}

function zeroSizes() {
  return { 'dist/a.js': { '': 0, gz: 0 }, 'dist/b.js': { '': 0, gz: 0 } };
}

function plusOneSizes(expected) {
  return {
    'dist/a.js': { '': expected['dist/a.js'][''] + 1, gz: expected['dist/a.js'].gz + 1 },
    'dist/b.js': { '': expected['dist/b.js'][''] + 1, gz: expected['dist/b.js'].gz + 1 }
  };
}

const plugin = require(path.join(pkgRoot, 'tasks', 'compare-size.js'));
const grunt = createGrunt();
plugin(grunt);

class ExitSignal extends Error {
  constructor(code) {
    super('process.exit(' + code + ')');
    this.exitCode = code;
  }
}

async function main() {
  await check('identity', () => {
    assert.equal(pkg.name, '@ohos-ports-electron/grunt-compare-size');
    assert.equal(pkg.version, '0.4.2-electron-oh.0');
    assert.equal(pkg.main, 'Gruntfile.js');
    assert.equal(pkg.bin, 'bin/grunt-compare-size');
    assert.equal(typeof require(pkgRoot), 'function');
    assert.equal(typeof plugin, 'function');
    assert.deepEqual(grunt.registered(), [
      'compare_size', 'compare_size:add', 'compare_size:empty', 'compare_size:list',
      'compare_size:prune', 'compare_size:remove', 'compare_size_add', 'compare_size_empty',
      'compare_size_list', 'compare_size_remove'
    ]);
  });

  await check('measure-compress-cache-last-run', async () => {
    const fx = fixture('first-run');
    assert.deepEqual(fx.expected, { 'dist/a.js': { '': 29, gz: 21 }, 'dist/b.js': { '': 41, gz: 39 } });
    git.mode = 'missing';
    git.calls.length = 0;
    let result = await grunt.run('compare_size');
    assert.equal(result.ok, true);
    assert.equal(result.warnings, 1);
    assert.equal(result.errors, 0);
    assert.deepEqual(git.calls, ['git branch --no-color --verbose --no-abbrev --contains HEAD']);
    const raw = rawTable(result);
    assert.deepEqual(raw.columns, ['raw', 'gz']);
    assert.deepEqual(raw.rows, [
      { cells: ['29', '21'], name: 'dist/a.js' },
      { cells: ['41', '39'], name: 'dist/b.js' }
    ]);
    assert.match(result.text, /Command failed: git branch/);
    assert.doesNotMatch(result.text, /Saved as:/);
    assert.deepEqual(fx.readCache(), { '': { version: 0.4, tips: {} }, ' last run': fx.expected });
    result = await grunt.run('compare_size');
    assert.deepEqual(comparisonLabels(result), ['last run']);
    assert.deepEqual(comparison(result, 'last run').map(row => row.cells), [['=', '='], ['=', '=']]);
    const grown = 'var gamma = 3;\n';
    fs.appendFileSync(path.join(fx.dir, 'dist', 'a.js'), grown);
    const grownSizes = { '': 29 + Buffer.byteLength(grown), gz: 21 + gz(grown) };
    assert.deepEqual(grownSizes, { '': 44, gz: 32 });
    result = await grunt.run('compare_size');
    assert.deepEqual(comparison(result, 'last run').map(row => row.cells), [
      ['+' + (grownSizes[''] - 29), '+' + (grownSizes.gz - 21)], ['=', '=']
    ]);
    assert.deepEqual(fx.readCache()[' last run']['dist/a.js'], grownSizes);
  });

  await check('deltas-against-saved-records', async () => {
    const fx = fixture('deltas', { cacheData: expected => ({
      '': { version: 0.4, tips: { branch: 'abc12345' } },
      branch: expected,
      zeroes: zeroSizes(),
      ones: plusOneSizes(expected),
      partial: { 'dist/a.js': expected['dist/a.js'] },
      ' last run': expected
    }) });
    git.mode = 'missing';
    const result = await grunt.run('compare_size');
    assert.equal(result.ok, true);
    assert.deepEqual(comparisonLabels(result), ['branch @ abc12345', 'zeroes', 'ones', 'partial', 'last run']);
    assert.deepEqual(comparison(result, 'branch @ abc12345').map(row => row.cells), [['=', '='], ['=', '=']]);
    assert.deepEqual(comparison(result, 'zeroes').map(row => row.cells), [['+29', '+21'], ['+41', '+39']]);
    assert.deepEqual(comparison(result, 'ones').map(row => row.cells), [['-1', '-1'], ['-1', '-1']]);
    assert.deepEqual(comparison(result, 'partial').map(row => row.cells), [['=', '='], ['?', '?']]);
    assert.deepEqual(comparison(result, 'last run').map(row => row.cells), [['=', '='], ['=', '=']]);
    const cache = fx.readCache();
    assert.deepEqual(cache[''].tips, { branch: 'abc12345' });
    assert.deepEqual(cache[' last run'], fx.expected);
  });

  await check('single-file-and-unknown-file', async () => {
    const fx = fixture('single-file', { cacheData: expected => ({
      '': { version: 0.4, tips: { branch: 'abc12345' } },
      branch: expected,
      zeroes: zeroSizes(),
      ' last run': expected
    }) });
    let result = await grunt.run('compare_size::dist/a.js');
    assert.equal(result.ok, true);
    assert.deepEqual(singleFileTable(result), [
      { cells: ['29', '21'], name: 'dist/a.js' },
      { cells: ['=', '='], name: 'branch @ abc12345' },
      { cells: ['+29', '+21'], name: 'zeroes' },
      { cells: ['=', '='], name: 'last run' }
    ]);
    assert.doesNotMatch(result.text, /dist\/b\.js/);
    const before = fs.readFileSync(fx.cachePath, 'utf8');
    git.calls.length = 0;
    result = await grunt.run('compare_size::nope.js');
    assert.equal(result.ok, false);
    assert.deepEqual(git.calls, []);
    assert.match(result.text, /Unknown file: nope\.js/);
    assert.doesNotMatch(result.text, /Sizes|Compared to/);
    assert.equal(fs.readFileSync(fx.cachePath, 'utf8'), before);
  });

  await check('cache-upgrade-0.3-to-0.4', async () => {
    const fx = fixture('upgrade', { cacheData: expected => ({
      'dist/a.js': expected['dist/a.js'][''],
      'dist/b.js': expected['dist/b.js'][''],
      'dist/b.js.gz': expected['dist/b.js'].gz
    }) });
    git.mode = 'missing';
    const result = await grunt.run('compare_size');
    assert.equal(result.ok, true);
    assert.ok(rawTable(result));
    assert.deepEqual(comparison(result, 'last run').map(row => row.cells), [['=', '?'], ['=', '=']]);
    assert.deepEqual(fx.readCache(), { '': { version: 0.4, tips: {} }, ' last run': fx.expected });
  });

  await check('list-add-remove-prune-empty', async () => {
    const fx = fixture('records', { cacheData: expected => ({
      '': { version: 0.4, tips: { branch: 'abc12345', other: 'def67890' } },
      branch: expected,
      other: expected,
      zeroes: zeroSizes(),
      ones: plusOneSizes(expected),
      ' last run': expected
    }) });
    git.mode = 'missing';
    const initial = fs.readFileSync(fx.cachePath, 'utf8');
    let ran = await alias('compare_size_list');
    assert.deepEqual(ran.map(r => r.taskName), ['compare_size_list', 'compare_size:list']);
    assert.deepEqual(messageLines(ran[1]), ['branch @ abc12345', 'other @ def67890', 'zeroes', 'ones']);
    assert.equal(fs.readFileSync(fx.cachePath, 'utf8'), initial);
    ran = [await grunt.run('compare_size:add:branch:custom')];
    assert.ok(ran.every(r => r.ok));
    assert.match(ran[0].text, /\(removed branch data\) Last run saved as: branch/);
    assert.match(ran[0].text, /Last run saved as: custom/);
    let cache = fx.readCache();
    assert.deepEqual(cache.custom, fx.expected);
    assert.deepEqual(cache.branch, fx.expected);
    assert.deepEqual(cache[''].tips, { other: 'def67890' });
    ran = [await grunt.run('compare_size:remove:custom')];
    assert.match(ran[0].text, /^Removed: custom$/m);
    cache = fx.readCache();
    assert.equal(Object.prototype.hasOwnProperty.call(cache, 'custom'), false);
    assert.deepEqual(cache.branch, fx.expected);
    assert.deepEqual(cache.other, fx.expected);
    assert.deepEqual(cache[''].tips, { other: 'def67890' });
    assert.deepEqual(cache[' last run'], fx.expected);
    ran = [await grunt.run('compare_size:prune:branch')];
    assert.deepEqual(ran[0].lines.map(line => line.trim()).filter(line => /^Removed:/.test(line)).sort(), ['Removed: ones', 'Removed: other', 'Removed: zeroes']);
    cache = fx.readCache();
    assert.deepEqual(Object.keys(cache).sort(), ['', ' last run', 'branch']);
    assert.deepEqual(cache.branch, fx.expected);
    assert.deepEqual(cache[' last run'], fx.expected);
    assert.deepEqual(cache[''].tips, {});
    ran = await alias('compare_size_empty');
    assert.doesNotMatch(ran[1].text, /Removed:/);
    assert.equal(fs.existsSync(fx.cachePath), false);
  });

  await check('add-without-last-run', async () => {
    const fx = fixture('no-last-run', { cacheData: { '': { version: 0.4, tips: {} } } });
    const before = fs.readFileSync(fx.cachePath, 'utf8');
    const ran = await alias('compare_size_add:custom');
    assert.equal(ran[1].ok, false);
    assert.equal(ran[1].errors, 1);
    assert.match(ran[1].text, /No size data found/);
    assert.doesNotMatch(ran[1].text, /Last run saved as:/);
    assert.equal(fs.readFileSync(fx.cachePath, 'utf8'), before);
  });

  await check('git-branch-tip-save', async () => {
    let fx = fixture('branch-tip');
    git.mode = 'branch';
    git.calls.length = 0;
    let result = await grunt.run('compare_size');
    assert.equal(result.ok, true);
    assert.equal(result.warnings, 0);
    assert.match(result.text, /Saved as: main/);
    assert.deepEqual(git.calls, ['git branch --no-color --verbose --no-abbrev --contains HEAD', 'git diff --quiet HEAD']);
    assert.deepEqual(fx.readCache(), { '': { version: 0.4, tips: { main: 'abc1234567890' } }, main: fx.expected, ' last run': fx.expected });
    result = (await alias('compare_size_list'))[1];
    assert.deepEqual(messageLines(result), ['main @ abc1234567890']);
    fx = fixture('dirty-tree', { defaultCache: true });
    git.mode = 'dirty';
    result = await grunt.run('compare_size');
    assert.equal(result.ok, true);
    assert.equal(result.warnings, 0);
    assert.doesNotMatch(result.text, /Saved as:/);
    assert.deepEqual(fx.readCache(), { '': { version: 0.4, tips: {} }, ' last run': fx.expected });
    fx = fixture('detached-head');
    git.mode = 'detached';
    result = await grunt.run('compare_size');
    assert.equal(result.ok, true);
    assert.equal(result.warnings, 1);
    assert.match(result.text, /not a branch tip: abc12345\b/);
    assert.doesNotMatch(result.text, /Saved as:/);
    assert.deepEqual(fx.readCache()[' last run'], fx.expected);
    git.mode = 'missing';
  });

  await check('bin-launcher', async () => {
    const binPath = path.join(pkgRoot, 'bin', 'grunt-compare-size');
    const source = fs.readFileSync(binPath, 'utf8').replace(/^#!.*\r?\n/, '');
    const logs = [];
    const required = [];
    let exitCode = null;
    let thrown = null;
    try {
      vm.runInNewContext(source, {
        require(id) {
          required.push(id);
          const error = new Error("Cannot find module '" + id + "'");
          error.code = 'MODULE_NOT_FOUND';
          throw error;
        },
        console: { log(...args) { logs.push(args.map(String).join(' ')); } },
        process: { exit(code) { exitCode = code; throw new ExitSignal(code); } }
      }, { filename: binPath });
    } catch (error) {
      thrown = error;
    }
    const output = logs.join('\n');
    assert.deepEqual(required, ['grunt']);
    assert.equal(exitCode, 31);
    assert.ok(thrown instanceof ExitSignal && thrown.exitCode === 31);
    assert.match(output, /An error occurred while loading grunt, please ensure that it has been/);
    assert.match(output, /https:\/\/github\.com\/gruntjs\/grunt\//);
    assert.match(output, /Cannot find module 'grunt'/);
    let requested = null;
    let cliCalled = false;
    vm.runInNewContext(source, {
      require: () => ({ npmTasks(name) { requested = name; return { cli() { cliCalled = true; } }; } }),
      console: { log() {} },
      process: { exit() {} }
    }, { filename: binPath });
    assert.equal(requested, 'grunt-compare-size');
    assert.equal(cliCalled, true);
  });
}

function cleanup() {
  childProcess.exec = realExec;
  process.chdir(ORIGINAL_CWD);
  fs.rmSync(RUN_ROOT, { recursive: true, force: true });
}

main().then(() => {
  cleanup();
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, version: pkg.version, cases }));
}, error => {
  cleanup();
  console.error((error && error.stack) || error);
  process.exitCode = 1;
});
