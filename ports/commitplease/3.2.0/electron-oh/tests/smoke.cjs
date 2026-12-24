'use strict';
// Host-safe commitplease regression: uses the exact frozen candidate installed in this host project,
// drives the installed CLI (bin) and hooks through real git fixtures. This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const req = createRequire(path.join(process.cwd(), 'package.json'));
const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/commitplease/package.json'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
assert.equal(pkgJson.name, '@ohos-ports-electron/commitplease');
assert.equal(pkgJson.version, '3.2.0-electron-oh.0');
assert.equal(pkgJson.main, 'index.js');
assert.equal(pkgJson.bin.commitplease, 'commitplease.js');
const cli = path.join(pkgRoot, 'commitplease.js');
const env = { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' };
const run = (args, cwd, extra = {}) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8', env: { ...env, ...extra } });

const help = run([cli, '--help'], process.cwd());
assert.equal(help.status, 0);
assert.ok(help.stdout.includes('Usage: commitplease [committish]'));

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-smoke-'));
const project = path.join(tmp, 'project');
fs.mkdirSync(path.join(project, '.git', 'hooks'), { recursive: true });
fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0' }, null, 2) + '\n');
fs.cpSync(path.join(process.cwd(), 'node_modules'), path.join(project, 'node_modules'), { recursive: true });
const projectPkg = path.join(project, 'node_modules', '@ohos-ports-electron', 'commitplease');
const projectCli = path.join(projectPkg, 'commitplease.js');

const messageFile = path.join(project, '.git', 'COMMIT_EDITMSG');
const oldFile = path.join(project, '.git', 'COMMIT_EDITMSG_OLD');
fs.writeFileSync(messageFile, 'Add feature without colon');
const rejected = run([projectCli, '.git/COMMIT_EDITMSG'], project);
assert.equal(rejected.status, 1);
assert.ok(rejected.stderr.includes('Invalid commit message, please fix:'));
assert.ok(rejected.stderr.includes('Missing colon :'));
assert.equal(fs.readFileSync(oldFile, 'utf8'), 'Add feature without colon');

fs.writeFileSync(messageFile, 'Core: add parser\n\n# comment line\nlong body line that stays under the limit');
const accepted = run([projectCli, '.git/COMMIT_EDITMSG'], project);
assert.equal(accepted.status, 0, accepted.stderr);
assert.equal(accepted.stderr.trim(), '');

const install = run([path.join(projectPkg, 'install.js')], project);
assert.equal(install.status, 0, install.stdout + install.stderr);
const commitHook = path.join(project, '.git', 'hooks', 'commit-msg');
const prepareHook = path.join(project, '.git', 'hooks', 'prepare-commit-msg');
assert.ok(fs.existsSync(commitHook) && fs.existsSync(prepareHook));
assert.deepEqual(fs.readFileSync(commitHook), fs.readFileSync(path.join(projectPkg, 'commit-msg-hook.js')));

fs.writeFileSync(messageFile, 'No colon message');
const blocked = run([commitHook, '.git/COMMIT_EDITMSG'], project);
assert.equal(blocked.status, 1);
assert.ok(blocked.stderr.includes('Invalid commit message, please fix:'));

fs.writeFileSync(oldFile, 'Old rejected message');
fs.writeFileSync(messageFile, 'Core: new subject');
const prepare = run([prepareHook, '.git/COMMIT_EDITMSG'], project);
assert.equal(prepare.status, 0, prepare.stderr);
assert.ok(!fs.existsSync(oldFile));

const uninstall = run([path.join(projectPkg, 'uninstall.js')], projectPkg);
assert.equal(uninstall.status, 0, uninstall.stdout + uninstall.stderr);
assert.ok(uninstall.stdout.includes('Removing the following hook:'));
assert.ok(!fs.existsSync(commitHook));
assert.ok(!fs.existsSync(prepareHook));

try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* best effort cleanup */ }
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['identity', 'cli-help', 'single-file-reject-and-old-message', 'single-file-accept-comments', 'install-hooks', 'commit-msg-hook-blocks', 'prepare-commit-msg-hook-clears-old', 'uninstall-hooks'] }));
