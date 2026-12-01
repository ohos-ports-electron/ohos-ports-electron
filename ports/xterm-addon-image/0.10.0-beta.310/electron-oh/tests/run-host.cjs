'use strict';
// Host regression runner for the candidate tgz (no device required).
// Expected: cwd contains node_modules with the candidate package installed.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const LIB_ID = process.env.XTERM_IMAGE_LIB || '@ohos-ports-electron/xterm-addon-image';
process.env.XTERM_IMAGE_LIB = LIB_ID;

const pkg = path.dirname(require.resolve(LIB_ID + '/package.json'));
const meta = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
const files = {};
for (const rel of ['lib/addon-image.mjs', 'lib/addon-image.js', 'typings/addon-image.d.ts', 'package.json']) {
  files[rel] = crypto.createHash('sha256').update(fs.readFileSync(path.join(pkg, rel))).digest('hex');
}
fs.writeFileSync(path.join(__dirname, 'addon-image-expected.json'), JSON.stringify({ packageName: meta.name, packageVersion: meta.version, files }, null, 2) + '\n');

const { runSuite } = require('./run-suite.cjs');
(async () => {
  const doc = require('./cases-node.json');
  const suite = require('./suite.cjs');
  const results = await runSuite(doc, suite, 'all');
  fs.writeFileSync(path.join(__dirname, 'host-results.json'), JSON.stringify(results, null, 2) + '\n');
  if (results.some(r => r.result !== 'pass')) process.exitCode = 1;
})().catch(e => { console.error(e.stack || e); process.exitCode = 1; });