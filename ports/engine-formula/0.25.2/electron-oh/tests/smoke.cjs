'use strict';
// Host smoke for @ohos-ports-electron/engine-formula. Runs after ordinary npm
// install of the frozen candidate tgz. This is host compatibility evidence,
// not a HarmonyOS device run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');

const cwd = process.cwd();
const pkgDir = path.join(cwd, 'node_modules', '@ohos-ports-electron', 'engine-formula');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const checks = [];

assert.equal(pkg.name, '@ohos-ports-electron/engine-formula');
assert.equal(pkg.version, '0.25.2-electron-oh.0');
assert.equal(pkg.license, 'Apache-2.0');
assert.equal(pkg.repository.directory, 'ports/engine-formula/0.25.2');
assert.equal(pkg.main, './lib/es/index.js');
assert.equal(pkg.types, './lib/types/index.d.ts');
assert.equal(pkg.exports['.'].import, './lib/es/index.js');
assert.equal(pkg.exports['.'].require, './lib/cjs/index.js');
assert.equal(pkg.exports['./facade'].import, './lib/es/facade.js');
assert.equal(pkg.exports['./facade'].require, './lib/cjs/facade.js');
checks.push('identity');

const expected = {
  'package.json': 'ad6c450f0ae0307c63bdd9833dedc0b388840ab48d69a41f7a02e72a6f8de17c',
  'lib/es/index.js': 'd4a8987843b0bf4164e63e368529110b80e8c3b79d5c02dd67561011cccdeac0',
  'lib/cjs/index.js': '10ee0ac8972b82258e940adba266b50f0090305732c69fea0d8ead9d78f550a3',
  'lib/es/facade.js': '5a09469cd08c3c37240856aa007a6931c041719bb53749744ff9329b6d15f67f',
  'lib/cjs/facade.js': '4833d4e4b441b4ff8d60ed254b110adf6f5fe85d98a530f7c24ade30766e8c47',
  'lib/types/facade/f-formula.d.ts': '7a503508149c1b690494250803240935afa360d8571dd16d88804d8ecd49f151',
  'lib/umd/index.js': '430692d7163299f4857c92d79fc02e524167dbb8731af383266828b79fc25d85',
  'LICENSE': 'a6cba85bc92e0cff7a450b1d873c0eaa2e9fc96bf472df0247a26bec77bf3ff9',
};
for (const [rel, digest] of Object.entries(expected)) {
  assert.ok(fs.existsSync(path.join(pkgDir, rel)), 'missing ' + rel);
  assert.equal(sha(path.join(pkgDir, rel)), digest, 'hash mismatch ' + rel);
}
assert.equal(fs.readdirSync(path.join(pkgDir, 'lib/es')).sort().join(','), 'facade.js,index.js');
checks.push('files-and-inventory');

(async () => {
  let esmMode = 'esm';
  let exportsCount = 0;
  try {
    const engine = await import(pathToFileURL(path.join(pkgDir, 'lib/es/index.js')).href);
    assert.equal(typeof engine.UniverFormulaEnginePlugin, 'function');
    assert.equal(engine.UniverFormulaEnginePlugin.packageName, '@ohos-ports-electron/engine-formula');
    assert.equal(engine.UniverFormulaEnginePlugin.version, '0.25.2');
    const builder = new engine.LexerTreeBuilder();
    const nodes = builder.sequenceNodesBuilder('=SUM(A1,B2)');
    assert.ok(Array.isArray(nodes) && nodes.length === 6);
    assert.equal(builder.moveFormulaRefOffset('=SUM($A$1,B2)', 1, 1), '=SUM($A$1,C3)');
    exportsCount = Object.keys(engine).length;
    const facade = await import(pathToFileURL(path.join(pkgDir, 'lib/es/facade.js')).href);
    assert.equal(typeof facade.FFormula, 'function');
    checks.push('esm-exports', 'lexer-reference-utils', 'esm-facade');
  } catch (error) {
    const nodeMajor = Number(process.versions.node.split('.')[0]);
    if (error instanceof SyntaxError && nodeMajor === 20) {
      // Node 20 (Electron 34 embedded) cannot auto-detect ESM in the upstream
      // type-less .js layout. Device runs on Electron-OH 34 use an app-owned
      // byte-identical type=module copy; identity/files are still verified here.
      esmMode = 'skipped-node20-syntax-detection';
      checks.push('identity-files-node20');
    } else {
      throw error;
    }
  }
  console.log(JSON.stringify({
    status: 'passed', node: process.version, esmMode, checks, exportsCount,
    package: '@ohos-ports-electron/engine-formula', version: '0.25.2-electron-oh.0',
    candidateSha256: 'e26913e4c4d4cafc200d7a1776d5d72749d62ae4877cfbe8f74db6e54d4468bc',
  }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
