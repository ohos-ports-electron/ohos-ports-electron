const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const config = require('./config.json');
(async () => {
  const entry = path.join(__dirname, 'node_modules', config.packageName);
  assert.equal(JSON.parse(fs.readFileSync(path.join(entry, 'package.json'), 'utf8')).version, config.packageVersion);
  const result = await require('./shared/node-suite.cjs').run({
    phase: 'candidate', packageDir: entry, packageName: config.packageName,
    packageVersion: config.packageVersion, packageSha256: config.sha256,
    tokenEndpoint: 'http://127.0.0.1:7899/token', tokenStatsUrl: 'http://127.0.0.1:7899/stats',
    serverUrl: 'ws://127.0.0.1:7880'
  });
  fs.writeFileSync('host-results.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ runtime: { node: process.versions.node }, pass: result.pass, fail: result.fail,
    errors: result.results.filter((x) => x.status !== 'passed') }, null, 2));
  assert.equal(result.status, 'passed');
})().catch((error) => { console.error(error.stack); process.exitCode = 1; });
