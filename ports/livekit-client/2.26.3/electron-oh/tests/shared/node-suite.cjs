'use strict';
// Standalone OpenHarmony Node harness for livekit-client. Every assertion runs in
// the device Node process against the packaged distribution; the only external
// fixtures are the reachable token endpoint and the LiveKit signalling URL.
const fs = require('node:fs');
const path = require('node:path');
const { commonCases } = require('./cases-common.js');

function packageMeta(packageDir, phase) {
  const manifest = JSON.parse(fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'));
  const dist = path.join(packageDir, 'dist');
  const exists = (name) => fs.existsSync(path.join(dist, name));
  return {
    name: manifest.name,
    version: manifest.version,
    main: manifest.main,
    module: manifest.module,
    types: manifest.types,
    dependencies: manifest.dependencies || {},
    phase,
    distFiles: {
      umd: exists('livekit-client.umd.js'),
      esm: exists('livekit-client.esm.mjs'),
      umdWorkers: ['livekit-client.e2ee.worker.js', 'livekit-client.fm.worker.js'].filter(exists),
    },
  };
}

function newRunId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

async function run(config) {
  const runId = newRunId();
  const startedAt = new Date().toISOString();
  const pkg = require(config.packageDir);
  const cases = commonCases();
  const results = [];
  const environment = {
    isNode: true,
    packageDir: config.packageDir,
    packageName: config.packageName,
    packageVersion: config.packageVersion,
    packageMeta: packageMeta(config.packageDir, config.phase),
    tokenEndpoint: config.tokenEndpoint,
    tokenStatsUrl: config.tokenStatsUrl,
    serverUrl: config.serverUrl,
  };
  for (const item of cases) {
    const started = Date.now();
    const checks = [];
    const ctx = {
      check(label, ok, expected, actual) {
        checks.push({ name: label, status: ok ? 'passed' : 'failed', expected: expected === undefined ? null : expected, actual: actual === undefined ? null : actual });
        if (!ok) throw new Error(`断言失败: ${label}; expected=${JSON.stringify(expected)}; actual=${JSON.stringify(actual)}`);
      },
    };
    try {
      const detail = await item.run(pkg, environment, ctx);
      results.push({ name: item.name, scope: item.scope, status: 'passed', durationMs: Date.now() - started, expected: detail && detail.expected !== undefined ? detail.expected : 'all assertions hold', actual: detail === undefined ? null : detail, assertions: checks });
    } catch (error) {
      results.push({ name: item.name, scope: item.scope, status: 'failed', durationMs: Date.now() - started, error: String((error && error.stack) || error), assertions: checks });
    }
  }
  const pass = results.filter((r) => r.status === 'passed').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  const report = {
    phase: config.phase,
    runId,
    pid: process.pid,
    startedAt,
    finishedAt: new Date().toISOString(),
    status: failed === 0 ? 'passed' : 'failed',
    packageName: environment.packageMeta.name,
    packageVersion: environment.packageMeta.version,
    packageSha256: config.packageSha256,
    versions: { ...process.versions },
    platform: process.platform,
    arch: process.arch,
    runtime: 'standalone-ohos-node',
    expectedTotal: cases.length,
    total: results.length,
    pass,
    fail: failed,
    notRun: 0,
    results,
  };
  return report;
}

module.exports = { run };
