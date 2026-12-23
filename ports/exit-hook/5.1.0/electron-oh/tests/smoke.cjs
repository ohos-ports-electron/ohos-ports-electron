'use strict';
// Host-safe exit-hook regression: installs the exact frozen candidate and asserts package
// identity and the exit-hook contract in a real child process. This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

(async () => {
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  const entry = req.resolve('@ohos-ports-electron/exit-hook');
  const pkgJson = JSON.parse(fs.readFileSync(path.join(path.dirname(entry), 'package.json'), 'utf8'));
  assert.equal(pkgJson.name, '@ohos-ports-electron/exit-hook');
  assert.equal(pkgJson.version, '5.1.0-electron-oh.0');
  const mod = await import(pathToFileURL(entry).href);
  assert.equal(typeof mod.default, 'function');
  assert.equal(typeof mod.asyncExitHook, 'function');
  assert.equal(typeof mod.gracefulExit, 'function');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'exit-hook-smoke-'));
  const fixture = path.join(tmp, 'fx.mjs');
  fs.writeFileSync(fixture, [
    `import exitHook, { asyncExitHook, gracefulExit } from ${JSON.stringify(pathToFileURL(entry).href)};`,
    "exitHook(() => console.log('sync'));",
    "const off = exitHook(() => console.log('removed'));",
    'off();',
    "asyncExitHook(() => console.log('async'), { wait: 200 });",
    'gracefulExit(7);',
    '',
  ].join('\n'));
  const child = spawnSync(process.execPath, [fixture], { encoding: 'utf8' });
  fs.rmSync(tmp, { recursive: true, force: true });
  assert.equal(child.status, 7);
  assert.deepEqual(child.stdout.split('\n').filter(Boolean), ['sync', 'async']);

  assert.throws(() => mod.default(null), TypeError);
  assert.throws(() => mod.asyncExitHook(() => {}, { wait: 'abc' }), TypeError);
  const unsubscribe = mod.default(() => {});
  assert.equal(typeof unsubscribe, 'function');
  unsubscribe();
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['identity', 'sync-order-unsubscribe', 'async-completion', 'exit-code', 'contract-typeof'] }));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
