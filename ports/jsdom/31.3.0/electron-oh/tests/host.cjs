const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const config = require('./config.json');
(async () => {
  const entry = path.dirname(require.resolve(config.packageName + '/package.json'));
  assert.equal(require(config.packageName + '/package.json').version, config.packageVersion);
  const result = await require('./shared/suite.cjs').run({
    phase: 'candidate', packageDir: entry, packageSha256: config.sha256
  });
  fs.writeFileSync('host-results.json', JSON.stringify(result, null, 2));
  // Electron 34 uses newer Chromium V8 than ordinary Node 20. This host is
  // outside upstream engines and must not be presented as supported.
  if (process.versions.node === '20.18.1' && !process.versions.electron) {
    assert.equal(typeof Iterator, 'undefined');
    assert.equal(result.pass, 0);
    assert.equal(result.fail, 1);
    assert.equal(result.notRun, 7);
    assert.equal(result.results[0].name, 'package loads');
    assert.match(result.results[0].error, /ReferenceError: Iterator is not defined/);
    console.log(JSON.stringify({runtime: process.versions, status: 'expected-unsupported',
      reason: 'Ordinary Node 20 lacks Iterator; exact Electron-OH 34 device evidence is separate.'}));
    return;
  }
  console.log(JSON.stringify({runtime: process.versions, pass: result.pass, fail: result.fail,
    notRun: result.notRun, errors: result.results.filter(x => x.status !== 'passed')}, null, 2));
  assert.equal(result.status, 'passed');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
