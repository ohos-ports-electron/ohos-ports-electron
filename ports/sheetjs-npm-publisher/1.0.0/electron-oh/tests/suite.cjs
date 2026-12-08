'use strict';
// Host-safe regression suite for the frozen candidate. Device evidence lives in
// the first-stage project; this suite replays the deterministic, stubbed cases.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const crypto = require('node:crypto');

function pkgDir(name) { return path.dirname(require.resolve(name + '/package.json')); }

function runCli(index, sandbox, fixture) {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'stub_driver.mjs')], {
    cwd: sandbox,
    env: { ...process.env, STUB_FIXTURE: path.join(__dirname, 'fixtures', fixture), STUB_INDEX: index },
    encoding: 'utf8', timeout: 120000, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
  });
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

function sandboxWithReadme(pkg) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sjp-host-'));
  fs.copyFileSync(path.join(pkg, 'README.md'), path.join(dir, 'README.md'));
  return dir;
}

async function run(config, outputDir) {
  const startedAt = new Date().toISOString();
  const pkg = pkgDir(config.packageName);
  const index = path.join(pkg, 'index.js');
  const definitions = [
    ['package identity', (check) => {
      const meta = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
      check(0, meta.name === config.packageName, meta.name, config.packageName);
      check(1, meta.version === config.packageVersion, meta.version, config.packageVersion);
    }],
    ['CASE-01 no-action path', (check) => {
      const box = sandboxWithReadme(pkg);
      try {
        const r = runCli(index, box, 'noaction.json');
        check(0, r.status === 1, r.status, 1);
        check(1, r.stdout.includes('Latest version on the SheetJS CDN: 1.8.1'), r.stdout, 'CDN 1.8.1');
        check(2, r.stdout.includes('::notice title=No action required::npm already has SheetJS 1.9.0'), r.stdout, 'no-action notice');
        check(3, !fs.existsSync(path.join(box, 'sheetjs')), false, false);
      } finally { fs.rmSync(box, { recursive: true, force: true }); }
    }],
    ['CASE-04 error paths', (check) => {
      const variants = [
        ['errors-cdn-http.json', 'https://cdn.sheetjs.com/xlsx.lst responded with HTTP 500'],
        ['errors-empty-list.json', 'The CDN version list is empty'],
        ['errors-tgz-http.json', 'responded with HTTP 500'],
      ];
      variants.forEach(([fixture, message], i) => {
        const box = sandboxWithReadme(pkg);
        try {
          const r = runCli(index, box, fixture);
          check(i * 2, r.status !== 0, r.status, 'non-zero');
          check(i * 2 + 1, r.stderr.includes(message) && !r.stdout.includes('is ready in sheetjs/'), r.stderr, message);
        } finally { fs.rmSync(box, { recursive: true, force: true }); }
      });
    }],
  ];
  const results = [];
  for (const [name, body] of definitions) {
    const start = Date.now();
    const checks = [];
    let status = 'passed';
    let error = null;
    const check = (indexValue, ok, actual, expected) => {
      checks.push({ index: indexValue, ok: !!ok, actual, expected });
      if (!ok) status = 'failed';
    };
    try { body(check); } catch (e) { status = 'failed'; error = { name: e.name, message: e.message, stack: e.stack }; }
    results.push({ name, status, checks, durationMs: Date.now() - start, error });
  }
  const report = {
    runId: crypto.randomBytes(12).toString('hex'), pid: process.pid, startedAt, finishedAt: new Date().toISOString(),
    packageName: config.packageName, packageVersion: config.packageVersion, packageSha256: config.packageSha256,
    versions: process.versions, platform: process.platform, arch: process.arch,
    expectedTotal: results.length, total: results.length,
    pass: results.filter((r) => r.status === 'passed').length,
    fail: results.filter((r) => r.status === 'failed').length, results,
  };
  report.status = report.fail === 0 ? 'passed' : 'failed';
  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, report.runId + '.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(outputDir, 'latest.json'), JSON.stringify(report, null, 2));
  console.log('SJP_HOST ' + JSON.stringify({ status: report.status, pass: report.pass, total: report.total, runId: report.runId }));
  return report;
}

module.exports = { run };
