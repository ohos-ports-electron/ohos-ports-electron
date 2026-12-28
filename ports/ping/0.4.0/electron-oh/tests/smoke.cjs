'use strict';
// Host smoke for @ohos-ports-electron/ping. Runs after an ordinary npm install
// of the frozen candidate tgz. This is host compatibility evidence, not a
// HarmonyOS device run.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const { EventEmitter } = require('node:events');
const os = require('node:os');
const cp = require('node:child_process');

const cwd = process.cwd();
const pkgDir = path.join(cwd, 'node_modules', '@ohos-ports-electron', 'ping');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgDir, 'package.json'), 'utf8'));
const sha = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const req = createRequire(path.join(cwd, 'package.json'));

const REPLY = [
  'PING 127.0.0.1 (127.0.0.1) 56(84) bytes of data.',
  '64 bytes from 127.0.0.1: icmp_seq=1 ttl=64 time=0.050 ms',
  '',
  '--- 127.0.0.1 ping statistics ---',
  '1 packets transmitted, 1 received, 0% packet loss, time 0ms',
  'rtt min/avg/max/mdev = 0.050/0.050/0.050/0.000 ms',
  '',
].join('\n');

const originalPlatform = os.platform;
const originalSpawn = cp.spawn;
let captured = [];

function fakeChild(mode, output) {
  const child = new EventEmitter();
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  process.nextTick(() => {
    if (mode === 'error') {
      child.emit('error', new Error('spawn ping ENOENT'));
      return;
    }
    if (output) child.stdout.emit('data', output);
    child.emit('close', 0, null);
  });
  return child;
}

async function probeOn(platform, opts = {}) {
  os.platform = () => platform;
  captured = [];
  cp.spawn = (command, args, options) => {
    captured.push({ command, args: args.slice(), options });
    return opts.error ? fakeChild('error') : fakeChild('ok', opts.output === undefined ? REPLY : opts.output);
  };
  delete require.cache[req.resolve('@ohos-ports-electron/ping')];
  const ping = req('@ohos-ports-electron/ping');
  try {
    return { ok: true, value: await ping.promise.probe('127.0.0.1', opts.config) };
  } catch (error) {
    return { ok: false, error };
  }
}

async function main() {
  assert.equal(pkg.name, '@ohos-ports-electron/ping');
  assert.equal(pkg.version, '0.4.0-electron-oh.0');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.main, 'index.js');
  assert.match(pkg.repository.url, /ohos-ports-electron\/ohos-ports-electron/);
  assert.equal(pkg.dependencies.q, '1.x');
  assert.equal(pkg.dependencies.underscore, '^1.12.0');
  assert.ok(!['preinstall', 'install', 'postinstall'].some((name) => pkg.scripts && pkg.scripts[name]));

  for (const rel of ['index.js', 'lib/ping-promise.js', 'lib/builder/factory.js', 'lib/parser/factory.js', 'README.md', 'LICENSE']) {
    assert.ok(fs.existsSync(path.join(pkgDir, rel)), 'missing ' + rel);
  }
  const factoryText = fs.readFileSync(path.join(pkgDir, 'lib/builder/factory.js'), 'utf8');
  assert.match(factoryText, /'openharmony'/);
  assert.match(factoryText, /'ohos'/);

  const factory = require(path.join(pkgDir, 'lib/builder/factory.js'));
  const parserFactory = require(path.join(pkgDir, 'lib/parser/factory.js'));
  assert.equal(factory.isLinux('openharmony'), true);
  assert.equal(factory.isLinux('ohos'), true);
  assert.equal(factory.isLinux('linux'), true);
  assert.equal(factory.isLinux('win32'), false);
  assert.equal(factory.getExecutablePath('ohos', false), 'ping');
  assert.equal(factory.getExecutablePath('openharmony', true), 'ping6');
  assert.ok(factory.createBuilder('ohos'));
  assert.ok(parserFactory.createParser('ohos'));

  const ping = req('@ohos-ports-electron/ping');
  assert.equal(typeof ping.promise.probe, 'function');
  assert.equal(typeof ping.sys.probe, 'function');

  for (const platform of ['ohos', 'openharmony']) {
    const result = await probeOn(platform);
    assert.equal(result.ok, true, platform + ' probe should resolve');
    assert.equal(result.value.alive, true);
    assert.equal(result.value.host, '127.0.0.1');
    assert.equal(result.value.numeric_host, '127.0.0.1');
    assert.ok(Array.isArray(result.value.times) && result.value.times.length === 1);
    assert.equal(captured.length, 1);
    assert.equal(captured[0].command, 'ping');
    assert.deepEqual(captured[0].args, ['-n', '-W', '2', '-c', '1', '-s', '56', '127.0.0.1']);
    assert.equal(captured[0].options.shell, false);
    assert.equal(captured[0].options.env.LANG, 'C');
  }

  const missing = await probeOn('ohos', { error: true });
  assert.equal(missing.ok, false);
  assert.match(String(missing.error.message), /ping\.probe:/);
  assert.match(String(missing.error.message), /Check the path or permissions/);

  const unsupported = await probeOn('plan9');
  assert.equal(unsupported.ok, false);
  assert.match(String(unsupported.error.message), /is not support/);

  os.platform = originalPlatform;
  cp.spawn = originalSpawn;
  console.log('Host smoke passed: identity, openharmony/ohos Linux routing, argument mapping, error contract.');
}

main().catch((error) => {
  os.platform = originalPlatform;
  cp.spawn = originalSpawn;
  console.error(error && error.stack ? error.stack : error);
  process.exitCode = 1;
});