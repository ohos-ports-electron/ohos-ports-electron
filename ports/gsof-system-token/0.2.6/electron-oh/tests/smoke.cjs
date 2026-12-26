'use strict';
// Host smoke for @ohos-ports-electron/gsof-system-token. Runs after ordinary
// npm install of the frozen candidate tgz. This is host compatibility evidence,
// not a HarmonyOS device run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const cwd = process.cwd();
const pkgDir = path.join(cwd, 'node_modules', '@ohos-ports-electron', 'gsof-system-token');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const checks = [];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

assert.equal(pkg.name, '@ohos-ports-electron/gsof-system-token');
assert.equal(pkg.version, '0.2.6-electron-oh.0');
assert.equal(pkg.license, 'MIT');
assert.equal(pkg.main, 'lib/index.js');
assert.equal(pkg.types, 'lib/index.d.ts');
assert.equal(pkg.repository.directory, 'ports/gsof-system-token/0.2.6');
assert.equal(pkg.dependencies['gsof-simple-file-async'], '^0.2.9');
assert.equal(pkg.dependencies.uuid, '^3.1.0');
assert.ok(!['preinstall', 'install', 'postinstall'].some((name) => pkg.scripts && pkg.scripts[name]));
checks.push('identity');

for (const rel of ['lib/index.js', 'lib/index.d.ts', 'lib/index.js.map', 'src/index.ts', 'README.md']) {
  assert.ok(fs.existsSync(path.join(pkgDir, rel)), 'missing ' + rel);
}
assert.equal(sha(path.join(pkgDir, 'lib/index.js')), 'ff842f0a3c9a877817a693f29860cb6d9f32dd1d8c197dade5617a3cc50f383f');
const req = require('node:module').createRequire(path.join(cwd, 'package.json'));
const fileLib = req('@ohos-ports-electron/gsof-system-token');
assert.equal(typeof fileLib.getSystemToken, 'function');
checks.push('files-and-exports');

const realPlatform = os.platform;
const realHome = os.homedir;
const realEnv = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE, SYSTEMTOKEN: process.env.SYSTEMTOKEN };
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ZERO_UUID = '00000000-0000-0000-0000-000000000000';
const ZERO_NUL_36 = '\u0000'.repeat(36);
const isUuidV4 = (value) => typeof value === 'string' && UUID_V4_RE.test(value) && value !== ZERO_UUID && value !== ZERO_NUL_36;

async function waitForFileContent(file, expected, timeoutMs = 2500) {
  const deadline = Date.now() + timeoutMs;
  let actual = null;
  while (Date.now() < deadline) {
    try { actual = fs.readFileSync(file, 'utf8'); } catch { actual = null; }
    if (actual === expected) return { ok: true, actual };
    await sleep(25);
  }
  return { ok: actual === expected, actual };
}

function writeText(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content, 'utf8');
}

function freshHome(tag) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'gsof-system-token-' + tag + '-'));
  return home;
}

async function withHome(home, extraEnv, fn) {
  const keys = new Set(['HOME', 'USERPROFILE', 'SYSTEMTOKEN', ...Object.keys(extraEnv || {})]);
  const saved = {};
  for (const key of keys) saved[key] = process.env[key];
  os.homedir = () => home;
  os.platform = () => 'openharmony';
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  delete process.env.SYSTEMTOKEN;
  for (const [key, value] of Object.entries(extraEnv || {})) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = String(value);
  }
  const entry = req.resolve('@ohos-ports-electron/gsof-system-token');
  delete require.cache[entry];
  const lib = req(entry);
  try {
    return await fn(lib);
  } finally {
    delete require.cache[entry];
    os.homedir = realHome;
    os.platform = realPlatform;
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  }
}

(async () => {
  // CASE-01: SYSTEMTOKEN precedence and no persistence
  {
    const home = freshHome('env');
    const seeded = '999e4567-e89b-12d3-a456-426614174999';
    writeText(path.join(home, '.token', 'token'), seeded);
    const sample = 'ohpt-env-token-0123456789-abcdefghijklmnopqrstuvwxyz';
    const value = await withHome(home, { SYSTEMTOKEN: sample }, (lib) => lib.getSystemToken());
    assert.equal(value, sample);
    assert.equal(fs.readFileSync(path.join(home, '.token', 'token'), 'utf8'), seeded);
    assert.equal(await withHome(home, { SYSTEMTOKEN: '' }, (lib) => lib.getSystemToken()), '');
    assert.ok(!fs.existsSync(path.join(home, '.token', 'customtoken')));
    checks.push('env-priority');
  }
  // CASE-02: persisted token is returned unchanged and truncated to 36 chars only
  {
    const home = freshHome('persist');
    const tokenFile = path.join(home, '.token', 'token');
    const valid = '123e4567-e89b-12d3-a456-426614174000';
    writeText(tokenFile, valid);
    await withHome(home, {}, async (lib) => {
      assert.equal(await lib.getSystemToken(), valid);
      assert.equal(fs.readFileSync(tokenFile, 'utf8'), valid);
      const long = '323e4567-e89b-12d3-a456-426614174222-EXTRA-TAIL-0123456789';
      writeText(tokenFile, long);
      assert.equal(await lib.getSystemToken(), long.slice(0, 36));
      assert.equal(fs.readFileSync(tokenFile, 'utf8'), long);
    });
    checks.push('persisted-token');
  }
  // CASE-03/04: OpenHarmony fallback generates, persists and reuses a UUID v4
  {
    const home = freshHome('fallback');
    const customFile = path.join(home, '.token', 'customtoken');
    const tokenFile = path.join(home, '.token', 'token');
    const first = await withHome(home, {}, (lib) => lib.getSystemToken());
    assert.ok(isUuidV4(first));
    assert.ok((await waitForFileContent(customFile, first)).ok);
    assert.ok((await waitForFileContent(tokenFile, first)).ok);
    assert.equal(await withHome(home, {}, (lib) => lib.getSystemToken()), first);
    // existing custom token reused
    writeText(customFile, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
    fs.rmSync(tokenFile, { force: true });
    assert.equal(await withHome(home, {}, (lib) => lib.getSystemToken()), 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee');
    assert.ok((await waitForFileContent(tokenFile, 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee')).ok);
    // all-NUL custom token replaced
    writeText(customFile, ZERO_NUL_36);
    fs.rmSync(tokenFile, { force: true });
    const replaced = await withHome(home, {}, (lib) => lib.getSystemToken());
    assert.ok(isUuidV4(replaced));
    assert.ok((await waitForFileContent(customFile, replaced)).ok);
    assert.ok((await waitForFileContent(tokenFile, replaced)).ok);
    checks.push('openharmony-fallback');
  }
  // CASE-05: in-process cache and env override
  {
    const home = freshHome('cache');
    const tokenFile = path.join(home, '.token', 'token');
    await withHome(home, {}, async (lib) => {
      const x = await lib.getSystemToken();
      assert.ok(isUuidV4(x));
      assert.ok((await waitForFileContent(tokenFile, x)).ok);
      writeText(tokenFile, 'bbbbbbbb-cccc-4ddd-8eee-ffffffffffff');
      assert.equal(await lib.getSystemToken(), x);
      process.env.SYSTEMTOKEN = 'env-priority-over-cache';
      assert.equal(await lib.getSystemToken(), 'env-priority-over-cache');
      delete process.env.SYSTEMTOKEN;
      assert.equal(await lib.getSystemToken(), x);
    });
    checks.push('cache-consistency');
  }
  // CASE-06: blocked ~/.token must not reject or corrupt the blocker
  {
    const home = freshHome('fault');
    const blocker = path.join(home, '.token');
    writeText(blocker, 'blocked');
    const value = await withHome(home, {}, (lib) => lib.getSystemToken());
    assert.ok(isUuidV4(value));
    assert.ok(fs.lstatSync(blocker).isFile());
    assert.equal(fs.readFileSync(blocker, 'utf8'), 'blocked');
    checks.push('fault-tolerance');
  }
  console.log(JSON.stringify({
    status: 'passed', node: process.version, checks,
    package: '@ohos-ports-electron/gsof-system-token', version: '0.2.6-electron-oh.0',
    candidateSha256: '00acbc41b8a90e2417e6d4995a91117507b57b130d81089f38ed64ed5c883b74'
  }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
