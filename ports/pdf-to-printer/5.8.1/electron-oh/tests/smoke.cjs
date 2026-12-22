'use strict';
// Host-side compatibility smoke for the published tarball. On non-Windows the
// library must still expose its public API and keep the documented platform
// guard contract ("Operating System not supported" as a string rejection).
const assert = require('node:assert');
const path = require('node:path');
const lib = require(path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'pdf-to-printer'));

assert.strictEqual(typeof lib.print, 'function');
assert.strictEqual(typeof lib.getPrinters, 'function');
assert.strictEqual(typeof lib.getDefaultPrinter, 'function');

async function outcome(fn) {
  try {
    return {resolved: await fn()};
  } catch (error) {
    return {error};
  }
}

(async () => {
  if (process.platform !== 'win32') {
    for (const name of ['print', 'getPrinters', 'getDefaultPrinter']) {
      const {error} = await outcome(() => lib[name]());
      assert.strictEqual(error, 'Operating System not supported', name + ' guard contract');
    }
    console.log('host smoke passed on ' + process.platform + ' (platform guard contract intact)');
    return;
  }
  const {error} = await outcome(() => lib.print());
  assert.ok(error instanceof Error && error.message === 'No PDF specified', 'No PDF specified');
  console.log('host smoke passed on win32 (argument validation contract intact)');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
