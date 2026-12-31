'use strict';
// Host smoke for @ohos-ports-electron/jsonwebtoken. Runs after the ordinary npm install of the
// frozen candidate tgz on a Node host (CI compatibility matrix, Node 20.18.1+).
//
// What this covers: package identity, the 15-file inventory (zero functional patch: every
// published file is upstream jsonwebtoken@9.0.2 bytes except package.json identity/metadata),
// runtime dependency resolution, and the six host scenarios mirrored from the device suite in
// demos/test-plan.json: HS256/384/512 sign/verify/decode and algorithm whitelist (CASE-01),
// RSA/EC/RSA-PSS asymmetric sign/verify and key validation (CASE-02), claims/time validation
// (CASE-03), async sign/verify callbacks and key-callback errors (CASE-04), invalid inputs and
// none algorithm (CASE-05), decode behavior and error-class inheritance (CASE-06).
// What it does NOT cover: the OpenHarmony device runtimes themselves; those runs are summarized in
// electron-oh/release-evidence.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const TARGET = '@ohos-ports-electron/jsonwebtoken';
const VERSION = '9.0.2-electron-oh.0';
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'jsonwebtoken');
const consumer = Module.createRequire(path.join(process.cwd(), 'smoke-consumer.cjs'));
const targetEntry = consumer.resolve(TARGET);
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request === TARGET) return targetEntry;
  return originalResolve.call(this, request, parent, isMain, options);
};

// SHA256 of every published file of the frozen candidate.
const INVENTORY = {
  'LICENSE': '2144eb6894cb440fde6b2b3aaae3b617c8f1dc9bb19813079dcf62ec6c517042',
  'README.md': 'e57a769be325a07c979fe3126800dc919d13e58b87c5652aacc1d0479c7aaaca',
  'decode.js': '32fa49ba4da4e2eb75f91a84385d8718660fe5b51192ed317c6161b5d72a4a89',
  'index.js': 'aae460b3f08f3f8b1cb229ee226fb084540fec04b6ddc8fc01463068ebf4b7de',
  'lib/JsonWebTokenError.js': '35fdb68dea632779c5fa58f225fd02d65a6d8e15a004928a18b48724da423428',
  'lib/NotBeforeError.js': '7e7de14d16fc9c308c53d4303309e4f924116d470ffec8e91436064382df95ca',
  'lib/TokenExpiredError.js': 'ba5ac1133bbd1db3ebc297f04657b256294771f1688a42588abebdef172f5c70',
  'lib/asymmetricKeyDetailsSupported.js': 'aa5ce3d7b296793af5743836266b41c225f53ed3622fb93547b370876bfd6863',
  'lib/psSupported.js': '422fd617085929da78d1c4b2d4618af81bec231bffc635301056b4bd09a11b21',
  'lib/rsaPssKeyDetailsSupported.js': 'affc2e0df7e8928b52c2a3078cf2b31541bc39d764ddfbbd5047bb70b3d2147f',
  'lib/timespan.js': '328f90a9a030c4d63159c75123e679c80e851ea9ea732d7f3345db7f4cd519d7',
  'lib/validateAsymmetricKey.js': '46c209d93f601141c15ed4c5b91a4d5742048f2bfbd04d1aaa5831c03f2b856b',
  'package.json': '445b60418e4cefdd3f223375e7a0010e18c4faa2cd43d17ea080fbeee1076448',
  'sign.js': '00779cf25c179c89ff359a5544dea41850efb1c227f5c081cac04cf637ff53a8',
  'verify.js': 'fa01db296dfa5585bff7b097187ef65fcb017d636ab9900799eb53e0acee0b85',
};

const DEPENDENCIES = [
  'buffer-equal-constant-time',
  'ecdsa-sig-formatter',
  'jwa',
  'jws',
  'lodash.includes',
  'lodash.isboolean',
  'lodash.isinteger',
  'lodash.isnumber',
  'lodash.isplainobject',
  'lodash.isstring',
  'lodash.once',
  'ms',
  'safe-buffer',
  'semver',
];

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
    directory: 'ports/jsonwebtoken/9.0.2',
  });
  assert.equal(pkg.license, 'MIT');

  const files = walk(pkgRoot).sort();
  assert.deepEqual(files, Object.keys(INVENTORY).sort(), 'packed file inventory mismatch');
  for (const [name, expected] of Object.entries(INVENTORY)) {
    assert.equal(sha256(path.join(pkgRoot, name)), expected, 'sha256 mismatch: ' + name);
  }

  for (const dep of DEPENDENCIES) {
    assert.ok(consumer.resolve(dep + '/package.json'), 'missing dependency: ' + dep);
  }

  const jwt = consumer(TARGET);
  assert.equal(typeof jwt.sign, 'function');
  assert.equal(typeof jwt.verify, 'function');
  assert.equal(typeof jwt.decode, 'function');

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
  assert.ok(totalChecks >= 300, 'unexpectedly low assertion count: ' + totalChecks);
  return { package: TARGET, version: VERSION, status: 'passed', files: files.length, cases: summary.length, checks: totalChecks, summary };
}

main().then((result) => {
  console.log(JSON.stringify(result));
}, (error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
