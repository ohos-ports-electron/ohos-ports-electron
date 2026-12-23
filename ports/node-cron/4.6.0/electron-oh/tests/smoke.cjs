'use strict';
// Host-safe node-cron regression: installs the exact frozen candidate and asserts package identity,
// both module entries, expression validation and real scheduled executions. This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (fn, timeoutMs, label) => {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(50);
  }
  throw new Error('timeout waiting for ' + label);
};

(async () => {
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  const entry = req.resolve('@ohos-ports-electron/node-cron');
  const pkgRoot = path.dirname(path.dirname(entry));
  const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
  assert.equal(pkgJson.name, '@ohos-ports-electron/node-cron');
  assert.equal(pkgJson.version, '4.6.0-electron-oh.0');

  const cjs = req('@ohos-ports-electron/node-cron');
  const esm = await import(pathToFileURL(req.resolve('@ohos-ports-electron/node-cron')).href);
  for (const mod of [cjs, esm]) {
    assert.equal(typeof mod.schedule, 'function');
    assert.equal(typeof mod.validate, 'function');
    assert.equal(typeof mod.getTasks, 'function');
  }
  assert.equal(cjs.validate('not a cron'), false);
  assert.equal(cjs.validate('*/2 * * * * *'), true);

  // Inline scheduled task fires on a two-second cadence.
  let inlineRuns = 0;
  const started = Date.now();
  const inline = esm.schedule('*/2 * * * * *', () => { inlineRuns += 1; }, { name: 'smoke-inline' });
  await waitFor(() => inlineRuns >= 2, 9000, 'two inline executions');
  const elapsed = Date.now() - started;
  inline.stop();
  // The first execution lands on the next even second, so two runs take between two and four seconds.
  assert.ok(elapsed >= 1900 && elapsed <= 6500, `two runs took ${elapsed}ms`);

  // Background scheduled task runs in the forked daemon.
  let bgRuns = 0;
  const background = esm.schedule('*/2 * * * * *', async () => { bgRuns += 1; return bgRuns; }, { name: 'smoke-background', background: true });
  await waitFor(() => bgRuns >= 2, 12000, 'two background executions');
  const stopped = background.stop();
  if (stopped && typeof stopped.then === 'function') await stopped;
  await sleep(2100);
  const settled = bgRuns;
  await sleep(1000);
  assert.equal(bgRuns, settled, 'background task kept running after stop()');
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, platform: process.platform, cases: ['identity', 'cjs-esm-entries', 'validate-expression', 'inline-schedule', 'background-daemon', 'stop-terminates'] }));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
