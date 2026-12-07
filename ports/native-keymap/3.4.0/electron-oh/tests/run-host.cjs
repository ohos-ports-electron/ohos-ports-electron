#!/usr/bin/env node
'use strict';
/* Host install + identity regression for @ohos-ports-electron/native-keymap.
 * Installs the exact frozen candidate tgz into a temp project (ignore-scripts: the install.cjs
 * delegates to node-gyp on non-ohos hosts, which needs the host C++/X11 toolchain and is the
 * device-verified upstream behaviour, not CI), then verifies the installed identity, the JS entry
 * carrying the dual-ABI loader, the files whitelist and the two native addon hashes.
 * usage: node run-host.cjs <candidate.tgz> <inputs.lock.json> */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const [tgz, lockPath] = process.argv.slice(2);
if (!tgz || !lockPath) throw Error('usage: node run-host.cjs <candidate.tgz> <inputs.lock.json>');
const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
const NAME = lock.candidate.name, VERSION = lock.candidate.version;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'native-keymap-host-'));
try {
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ private: true, name: 'native-keymap-host', version: '1.0.0', dependencies: { [NAME]: path.resolve(tgz) } }, null, 2));
  const inst = spawnSync(npm, ['install', '--no-audit', '--no-fund', '--ignore-scripts'], { cwd: dir, stdio: 'inherit', shell: process.platform === 'win32' });
  if (inst.status !== 0) throw Error('npm install failed');
  const pkg = path.join(dir, 'node_modules', ...NAME.split('/'));
  if (!fs.existsSync(path.join(pkg, 'package.json'))) throw Error('package not installed');
  const meta = JSON.parse(fs.readFileSync(path.join(pkg, 'package.json'), 'utf8'));
  if (meta.name !== NAME || meta.version !== VERSION) throw Error('wrong installed identity');
  const index = fs.readFileSync(path.join(pkg, 'index.js'), 'utf8');
  if (!/loadKeymapping/.test(index)) throw Error('JS entry does not carry the dual-ABI loader');
  const whitelist = ['index.js', 'index.d.ts', 'binding.gyp', 'build/Release/keymapping.node', 'electron-oh/keymapping.node', 'scripts/install.cjs', 'License.txt', 'SECURITY.md'];
  for (const f of whitelist) if (!fs.existsSync(path.join(pkg, f))) throw Error('missing installed file: ' + f);
  const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  for (const [abi, expected] of Object.entries(lock.nativeAbi)) {
    const rel = abi === 'node' ? 'build/Release/keymapping.node' : 'electron-oh/keymapping.node';
    const actual = sha(path.join(pkg, rel));
    if (actual !== expected) throw Error('installed native ABI mismatch ' + abi + ': ' + actual + ' != ' + expected);
  }
  console.log(JSON.stringify({ status: 'passed', package: NAME + '@' + VERSION, main: path.join(pkg, 'index.js'), nativeAbi: lock.nativeAbi }, null, 2));
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
