'use strict';
// Structured runner for the react-dialog device suite. Same result contract as
// the jsdom port precedent: per-case name/status/expected/actual/durationMs plus
// nested assertions; runId/PID/versions/platform/arch/packageSha256 bind results
// to this exact cold start and package byte set.
const crypto = require('crypto');
const { isDeepStrictEqual } = require('util');

exports.run = async function run(config) {
  const startedAt = new Date().toISOString();
  const runId = Date.now() + '-' + process.pid + '-' + crypto.randomBytes(4).toString('hex');
  const r = {
    phase: config.phase, runId, pid: process.pid, startedAt,
    versions: process.versions, platform: process.platform, arch: process.arch,
    packageSha256: config.packageSha256, expectedTotal: 0, results: [],
  };
  // DOM environment must exist before react-dom and Radix modules load.
  const { createEnvironment } = require('./env.cjs');
  const dom = createEnvironment();
  const { createHarness } = require('./harness.cjs');
  const harness = createHarness(dom);
  const { CASES } = require('./dialog-cases.cjs');
  const names = Object.keys(CASES);
  const includeRenderer = typeof config.rendererSmoke === 'function';
  r.expectedTotal = names.length + (includeRenderer ? 1 : 0);

  let Dialog = null; let loadError = null;
  const t0 = Date.now();
  try { Dialog = require(config.packageDir); } catch (e) { loadError = e; }
  const loaded = !loadError;
  if (!loaded) {
    r.results.push({ name: 'package loads', status: 'failed', expected: 'public Dialog components exported', actual: null, error: String(loadError && loadError.stack || loadError), durationMs: Date.now() - t0 });
  }

  for (const [name, fn] of Object.entries(CASES)) {
    const assertions = []; let error; const t = Date.now();
    const ctx = {
      ...harness, Dialog, h: harness.React.createElement, packageDir: config.packageDir,
      eq(label, actual, expected) {
        assertions.push({ name: label, expected: expected === undefined ? 'undefined' : expected, actual: actual === undefined ? 'undefined' : actual, status: isDeepStrictEqual(actual, expected) ? 'passed' : 'failed', durationMs: 0 });
      },
      ok(label, value) {
        const actual = Boolean(value);
        assertions.push({ name: label, expected: true, actual, status: actual ? 'passed' : 'failed', durationMs: 0 });
      },
    };
    if (!loaded) { r.results.push({ name, status: 'not-run', expected: 'all assertions pass', actual: null, durationMs: 0 }); continue; }
    try { await fn(ctx); } catch (e) { error = String(e && e.stack || e); }
    finally { try { harness.unmount(); } catch (e) { if (!error) error = String(e && e.stack || e); } }
    const failed = assertions.filter((a) => a.status === 'failed').length;
    if (name === 'package loads') {
      r.results.push({ name, status: error || failed ? 'failed' : 'passed', expected: 'public Dialog components exported', actual: { pass: assertions.length - failed, fail: failed }, durationMs: Date.now() - t0, assertions, ...(error ? { error } : {}) });
    } else {
      r.results.push({ name, status: error || failed ? 'failed' : 'passed', expected: 'all assertions pass', actual: { pass: assertions.length - failed, fail: failed }, durationMs: Date.now() - t, assertions, ...(error ? { error } : {}) });
    }
  }

  if (includeRenderer) {
    const t = Date.now();
    try {
      const smoke = await config.rendererSmoke();
      const assertions = smoke.assertions || [];
      const failed = assertions.filter((a) => a.status === 'failed').length;
      r.results.push({ name: 'renderer dialog smoke', status: smoke.error || failed ? 'failed' : 'passed', expected: 'real Chromium renderer dialog assertions pass', actual: { pass: assertions.length - failed, fail: failed }, durationMs: Date.now() - t, assertions, ...(smoke.error ? { error: smoke.error } : {}) });
    } catch (e) {
      r.results.push({ name: 'renderer dialog smoke', status: 'failed', expected: 'real Chromium renderer dialog assertions pass', actual: null, error: String(e && e.stack || e), durationMs: Date.now() - t });
    }
  }

  try { dom.window.close(); } catch (e) { /* fixture teardown best effort */ }
  r.total = r.results.length;
  r.pass = r.results.filter((x) => x.status === 'passed').length;
  r.fail = r.results.filter((x) => x.status === 'failed').length;
  r.notRun = r.results.filter((x) => x.status === 'not-run').length;
  r.status = r.pass === r.expectedTotal && r.fail === 0 && r.notRun === 0 ? 'passed' : 'failed';
  return r;
};