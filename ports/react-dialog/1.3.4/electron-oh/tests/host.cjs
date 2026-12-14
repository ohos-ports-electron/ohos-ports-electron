const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const config = require('./config.json');
(async () => {
  // Path-based resolution: upstream "exports" does not expose ./package.json.
  const entry = path.join(__dirname, 'node_modules', config.packageName);
  assert.equal(JSON.parse(fs.readFileSync(path.join(entry, 'package.json'), 'utf8')).version, config.packageVersion);
  let result;
  try {
    result = await require('./shared/suite.cjs').run({
      phase: 'candidate', packageDir: entry, packageSha256: config.sha256
    });
  } catch (e) {
    // Ordinary Node 20.18.1 (Electron-OH 34's Node major) lacks Iterator helpers
    // required by the jsdom DOM fixture; Electron-OH 34's newer V8 has them and
    // its exact device evidence is recorded separately. This host is outside the
    // supported fixture surface and must not be presented as supported.
    if (process.versions.node === '20.18.1' && !process.versions.electron && /Iterator is not defined/.test(String(e && e.message || e))) {
      console.log(JSON.stringify({ runtime: process.versions, status: 'expected-unsupported',
        reason: 'Ordinary Node 20 lacks Iterator helpers required by the DOM fixture; exact Electron-OH 34 device evidence is separate.' }));
      return;
    }
    throw e;
  }
  fs.writeFileSync('host-results.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ runtime: process.versions, pass: result.pass, fail: result.fail,
    notRun: result.notRun, errors: result.results.filter(x => x.status !== 'passed') }, null, 2));
  assert.equal(result.status, 'passed');
})().catch(error => { console.error(error.stack); process.exitCode = 1; });