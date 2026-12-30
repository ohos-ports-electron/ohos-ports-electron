'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'grunt-eslint');
const pkg = require(path.join(pkgRoot, 'package.json'));
const taskFile = path.join(pkgRoot, 'tasks', 'eslint.js');
const cases = [];

// Minimal stand-in for the grunt plugin host API that tasks/eslint.js uses.
function createGrunt(task) {
  const grunt = { tasks: {}, lines: [], warns: [], written: {} };
  grunt.registerMultiTask = (name, description, handler) => { grunt.tasks[name] = { description, handler }; };
  grunt.log = { writeln: text => { grunt.lines.push(String(text)); } };
  grunt.warn = message => { grunt.warns.push(String(message)); };
  grunt.file = { write: (file, data) => { grunt.written[file] = data; } };
  task(grunt);
  return grunt;
}

// Runs the registered multi task like grunt does: this.options() merged over the task defaults, this.filesSrc
// and this.async(); returns what the task passed to done() plus everything it printed.
function runTask(grunt, filesSrc, options) {
  const printed = [];
  const originalLog = console.log;
  console.log = (...args) => { printed.push(args.map(String).join(' ')); };
  return new Promise(resolve => {
    const context = {
      options: defaults => ({ ...defaults, ...options }),
      filesSrc,
      async: () => value => {
        console.log = originalLog;
        resolve({ done: value, printed: printed.join('\n') });
      },
    };
    grunt.tasks.eslint.handler.call(context);
  });
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'grunt-eslint-smoke-'));
const source = {
  'two-warnings.js': 'var first_name = \'foo\';\nvar second_name = \'bar\';\n',
  'one-error.js': 'missingGlobal();\n',
  'mixed.js': 'var bad_name = missingGlobal;\n',
  'fixable.js': 'var answer = "forty-two"\n',
};
for (const [name, text] of Object.entries(source)) {
  fs.writeFileSync(path.join(work, name), text);
}
function config(name, rules) {
  const file = path.join(work, 'conf', name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `'use strict';\nmodule.exports = [{rules: ${JSON.stringify(rules)}}];\n`);
  return file;
}
const camelcase = config('camelcase.js', { camelcase: 1 });
const noUndef = config('no-undef.js', { 'no-undef': 2 });
const mixed = config('mixed.js', { camelcase: 1, 'no-undef': 2 });
const fixable = config('fixable.js', { quotes: ['error', 'single'], semi: ['error', 'always'] });

async function main() {
  cases.push('identity');
  assert.equal(pkg.name, '@ohos-ports-electron/grunt-eslint');
  assert.equal(pkg.version, '27.0.0-electron-oh.0');
  assert.deepEqual(pkg.dependencies, { chalk: '^6.0.0', eslint: '^10.9.1' });
  assert.deepEqual(pkg.peerDependencies, { grunt: '>=1' });

  // chalk@6 is ESM-only: the task module must load without require(esm) and take the default export through import().
  cases.push('task-registration');
  assert.doesNotMatch(fs.readFileSync(taskFile, 'utf8'), /require\(['"]chalk['"]\)/);
  const grunt = createGrunt(require(taskFile));
  assert.equal(typeof grunt.tasks.eslint, 'object');
  assert.equal(grunt.tasks.eslint.description, 'Validate files with ESLint');
  assert.equal(typeof grunt.tasks.eslint.handler, 'function');
  const warningsFile = path.join(work, 'two-warnings.js');
  const errorFile = path.join(work, 'one-error.js');
  const mixedFile = path.join(work, 'mixed.js');
  const fixableFile = path.join(work, 'fixable.js');

  let run = await runTask(grunt, [warningsFile], { cwd: work, overrideConfigFile: camelcase });
  cases.push('lint-warnings');
  assert.equal(run.done, true);
  assert.match(run.printed, /two-warnings\.js/);
  assert.match(run.printed, /camelcase/);
  assert.match(run.printed, /2 problems \(0 errors, 2 warnings\)/);

  run = await runTask(grunt, [errorFile], { cwd: work, overrideConfigFile: noUndef });
  cases.push('lint-error-fails');
  assert.equal(run.done, false);
  assert.match(run.printed, /no-undef/);
  assert.match(run.printed, /1 problem \(1 error, 0 warnings\)/);

  run = await runTask(grunt, [mixedFile], { cwd: work, overrideConfigFile: mixed, quiet: true, failOnError: false });
  cases.push('quiet-reports-errors-only');
  assert.equal(run.done, 0);
  assert.match(run.printed, /no-undef/);
  assert.doesNotMatch(run.printed, /camelcase/);
  assert.match(run.printed, /1 problem \(1 error, 0 warnings\)/);
  run = await runTask(grunt, [mixedFile], { cwd: work, overrideConfigFile: mixed, failOnError: false });
  assert.equal(run.done, 0);
  assert.match(run.printed, /2 problems \(1 error, 1 warning\)/);

  run = await runTask(grunt, [warningsFile], { cwd: work, overrideConfigFile: camelcase, maxWarnings: 0 });
  cases.push('max-warnings');
  assert.equal(run.done, true);
  assert.deepEqual(grunt.warns, ['ESLint found too many warnings (maximum: 0)']);
  grunt.warns.length = 0;
  run = await runTask(grunt, [warningsFile], { cwd: work, overrideConfigFile: camelcase, maxWarnings: 2 });
  assert.equal(run.done, true);
  assert.deepEqual(grunt.warns, []);

  run = await runTask(grunt, [warningsFile], { cwd: work, overrideConfigFile: camelcase, outputFile: 'out/report.txt', silent: true });
  cases.push('output-file-and-silent');
  assert.equal(run.done, true);
  assert.equal(run.printed, '');
  assert.match(grunt.written['out/report.txt'], /two-warnings\.js[\s\S]*2 problems \(0 errors, 2 warnings\)/);

  run = await runTask(grunt, [fixableFile], { cwd: work, overrideConfigFile: fixable, fix: true });
  cases.push('fix-rewrites-source');
  assert.equal(run.done, true);
  assert.equal(fs.readFileSync(fixableFile, 'utf8'), 'var answer = \'forty-two\';\n');

  run = await runTask(grunt, [], { cwd: work, overrideConfigFile: camelcase });
  cases.push('empty-input-branch');
  assert.equal(run.done, true);
  assert.equal(run.printed, '');
  assert.equal(grunt.lines.length, 1);
  assert.match(grunt.lines[0], /Could not find any files to validate/);

  run = await runTask(grunt, [warningsFile], { cwd: work, overrideConfigFile: camelcase, format: 'definitely-not-a-real-formatter' });
  cases.push('unknown-formatter-fails');
  assert.ok(run.done instanceof Error);
  assert.match(run.done.message, /problem loading formatter/i);

  fs.rmSync(work, { recursive: true, force: true });
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, version: pkg.version, cases }));
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : String(error));
  process.exitCode = 1;
});
