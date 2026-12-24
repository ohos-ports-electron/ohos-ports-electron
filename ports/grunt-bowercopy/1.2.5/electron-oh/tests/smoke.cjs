'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'grunt-bowercopy');
const meta = require(path.join(pkgRoot, 'package.json'));
assert.equal(meta.name, '@ohos-ports-electron/grunt-bowercopy');
assert.equal(meta.version, '1.2.5-electron-oh.0');
const plugin = require(path.join(pkgRoot, 'tasks', 'bowercopy.js'));
assert.equal(typeof plugin, 'function');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ohpt-bowercopy-smoke-'));
const original = process.cwd();
let registered = null;
try {
  fs.writeFileSync(path.join(temp, 'bower.json'), JSON.stringify({ name: 'fixture', dependencies: { pkg: '1.0.0' } }));
  const grunt = {
    file: {
      exists: (p) => fs.existsSync(path.resolve(temp, p)),
      readJSON: (p) => JSON.parse(fs.readFileSync(path.resolve(temp, p), 'utf8')),
      isDir: () => false,
      isPathAbsolute: (p) => path.isAbsolute(p),
      copy: () => {},
      recurse: () => {},
      delete: () => {},
      mkdir: () => {},
      write: () => {},
    },
    config: (key) => key === 'bowercopy' ? { options: { runBower: false, destPrefix: 'out' }, t: { files: { 'a.js': 'pkg/lib/a.js' } } } : undefined,
    registerMultiTask: (name, description, fn) => { registered = { name, description, fn }; },
    log: { writeln() {}, ok() {}, error() {}, warn() {} },
    verbose: { writeln() {}, ok() {} },
    fail: { fatal(message) { throw new Error(String(message)); }, warn() {} },
  };
  process.chdir(temp);
  plugin(grunt);
} finally {
  process.chdir(original);
  fs.rmSync(temp, { recursive: true, force: true });
}
assert.equal(registered && registered.name, 'bowercopy');
assert.equal(typeof registered.fn, 'function');
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['package-identity', 'load-tasks-entry', 'register-multitask'] }));
