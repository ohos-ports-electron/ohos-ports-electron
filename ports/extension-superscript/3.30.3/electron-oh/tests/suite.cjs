'use strict';
// Host regression: load the frozen candidate and exercise a stable public export.
const path = require('node:path');
async function run(config, out) {
  const lib = await import("@ohos-ports-electron/extension-superscript");
  const names = Object.keys(lib).filter(k => k !== 'default');
  const status = names.length > 0 ? 'passed' : 'failed';
  const result = { status, packageName: config.packageName, packageSha256: config.packageSha256,
                   exports: names.slice(0, 50) };
  require('node:fs').writeFileSync(out + '.json', JSON.stringify(result, null, 2));
  return result;
}
module.exports = { run };
