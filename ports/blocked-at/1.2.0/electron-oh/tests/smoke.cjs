'use strict';
// Host smoke for @ohos-ports-electron/blocked-at. Runs after the ordinary npm install of the
// frozen candidate tgz on a Node host (CI compatibility matrix, Node 20.18.1+).
//
// What this covers: package identity, the 16-file inventory (zero functional patch: every
// published file is upstream blocked-at@1.2.0 bytes except package.json identity/metadata) and
// the six host scenarios mirrored from the device suite in demos/test-plan.json: default
// options/clean stack/details+stop (CASE-01), custom threshold (CASE-02), trimFalsePositives
// with nested AsyncResource (CASE-03), resourcesCap retention and fallback (CASE-04), stop()
// lifecycle (CASE-05), and options.debug lifecycle/stack output (CASE-06).
// What it does NOT cover: the OpenHarmony device runtimes themselves; those runs are summarized in
// electron-oh/release-evidence.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const TARGET = '@ohos-ports-electron/blocked-at';
const VERSION = '1.2.0-electron-oh.0';
const hostRoot = process.cwd();
const pkgRoot = path.join(hostRoot, 'node_modules', '@ohos-ports-electron', 'blocked-at');
process.env.NODE_PATH = path.join(hostRoot, 'node_modules');
Module._initPaths();
const consumer = Module.createRequire(path.join(hostRoot, 'smoke-consumer.cjs'));
const targetEntry = consumer.resolve(TARGET);
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === TARGET) return targetEntry;
  return originalResolve.call(this, request, parent, isMain, options);
};

// SHA256 of every published file of the frozen candidate.
const INVENTORY = {
  '.travis.yml': 'a22ebc707b03085f2873e9701038eca2d627b12405c1a0a6290bf58b5d2d5f88',
  'CONTRIBUTING.md': 'a8d9377f4dded3d2f121f740ac72634ddb1624ba3e741cafa53094e800a70b76',
  'LICENSE': '939b38e9eb33edd20135eee75a3014023d7abac57987c48bfe325d000dabd63c',
  'README.md': 'b381bc9c5c9c35dd0c081069c33e0a182766256579ef15b03a3ba0052dcdecb0',
  'index.js': '580127733b08b5fc4b8dbbe130e103b584418044e90d92db0692e963bc4970ac',
  'package.json': 'a13b5d4ae9724acf88e034df33f0e0e73600b8bcb3814e254ad59f0a680cfc9c',
  'test/cases/attribution.md': 'a2fd2d8ca18d86400c8f21a5d18cb4656517c2c59daced359ebcd43402425f65',
  'test/cases/example.js': 'f2cba3d061a31257f39e255d62c9f9daa356a3742de43ffbac6021fd25cfbe97',
  'test/cases/falsepositive.js': 'fcf9274a5978f612a7b0870694524d7e66c9eb3c5dea47ee12797c2cdd421abd',
  'test/cases/http.js': 'e6d686fe186466426e6514d676eb265d768f50e00abce8f84771070e778025d0',
  'test/cases/promise.js': 'f7c06cedec23e58d8db08e1978204b46592b7a4727b723b07378518a8b459e3f',
  'test/cases/recursive.js': 'a27d4c3a2d94d567c47afce5e19dc3b3df96f4bcb945d0d2f884d5508ea9c8b8',
  'test/index.js': 'd59a82745cc9e61fd61216814e0725067b48955846cfda2f217102d36a8f18b1',
  'test/resources.js': '39d823a285adf34d4dbde0d2d94e29f125084d9b2d9cc9338402f37b5f55d530',
  'test/runtime.js': '9b2c8d5d465e326bd6f0a4ec70d23a3c69aa74a77e478c554f2561b1063a151b',
  'test/slowfunc.js': '93a9a1ab40fe169ad05f70e84f78900fbb00ac96cd841147391ffd2689dbff82',
};

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

async function main() {
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
  assert.equal(pkg.name, TARGET);
  assert.equal(pkg.version, VERSION);
  assert.deepEqual(pkg.repository, {
    type: 'git',
    url: 'git+https://github.com/ohos-ports-electron/ohos-ports-electron.git',
    directory: 'ports/blocked-at/1.2.0',
  });
  assert.equal(pkg.license, 'ISC');

  const files = walk(pkgRoot).sort();
  assert.deepEqual(files, Object.keys(INVENTORY).sort(), 'packed file inventory mismatch');
  for (const [name, expected] of Object.entries(INVENTORY)) {
    assert.equal(sha256(path.join(pkgRoot, name)), expected, 'sha256 mismatch: ' + name);
  }

  const blocked = consumer(TARGET);
  assert.equal(typeof blocked, 'function');

  const suite = require('./suite.cjs');
  const caseIds = Object.keys(suite).sort();
  assert.deepEqual(caseIds, ['CASE-01', 'CASE-02', 'CASE-03', 'CASE-04', 'CASE-05', 'CASE-06']);
  const summary = [];
  let totalChecks = 0;
  for (const id of caseIds) {
    const checks = [];
    await suite[id]({
      check(cp, ok, actual, expected) {
        checks.push({ cp, ok: !!ok, actual, expected });
      },
    });
    const failed = checks.filter((c) => !c.ok);
    assert.equal(failed.length, 0, id + ' failed checks: ' + JSON.stringify(failed.slice(0, 3)));
    assert.ok(checks.length > 0, id + ' produced no checks');
    totalChecks += checks.length;
    summary.push({ id, checks: checks.length, status: 'passed' });
  }
  assert.ok(totalChecks >= 30, 'unexpectedly low assertion count: ' + totalChecks);
  return { package: TARGET, version: VERSION, status: 'passed', files: files.length, cases: summary.length, checks: totalChecks, summary };
}

main().then((result) => {
  console.log(JSON.stringify(result));
}, (error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
