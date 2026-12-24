'use strict';
// Host-safe grunt-git-authors regression: uses the exact frozen candidate installed in this host
// project (real git, temporary repository) and checks package identity, the public API and the
// Grunt task registration. This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

async function main() {
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/grunt-git-authors/package.json'));
  const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
  assert.equal(pkgJson.name, '@ohos-ports-electron/grunt-git-authors');
  assert.equal(pkgJson.version, '3.2.0-electron-oh.0');
  assert.equal(req.resolve('@ohos-ports-electron/grunt-git-authors'), path.join(pkgRoot, 'index.js'));
  assert.ok(fs.existsSync(path.join(pkgRoot, 'tasks', 'git-authors.js')));
  assert.ok(createRequire(path.join(pkgRoot, 'index.js')).resolve('spawnback'), 'spawnback resolves from the package');

  const lib = req('@ohos-ports-electron/grunt-git-authors');
  assert.equal(typeof lib.getAuthors, 'function');
  assert.equal(typeof lib.updateAuthors, 'function');
  assert.equal(typeof lib.updatePackageJson, 'function');

  const registered = [];
  req(path.join(pkgRoot, 'tasks', 'git-authors.js'))({ registerTask: (name) => registered.push(name) });
  assert.deepEqual(registered, ['authors', 'update-authors', 'update-contributors']);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'gga-smoke-'));
  const repo = path.join(tmp, 'repo');
  fs.mkdirSync(repo, { recursive: true });
  const git = (args, env = {}) => {
    const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...process.env, ...env } });
    if (result.status !== 0) throw new Error('git ' + args.join(' ') + ' failed: ' + result.stderr);
  };
  git(['init', '-q', '-b', 'main']);
  const commit = (name, email, date, file, text) => {
    fs.writeFileSync(path.join(repo, file), text);
    git(['add', '-A']);
    git(['commit', '-q', '--no-gpg-sign', '-m', `${name} ${date}`], {
      GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email, GIT_COMMITTER_DATE: date,
    });
  };
  commit('Alice', 'a@x.com', '2020-01-01T00:00:00Z', 'a.txt', 'a1');
  commit('Bob', 'b@x.com', '2020-02-01T00:00:00Z', 'b.txt', 'b1');
  commit('Carol', 'c@x.com', '2020-03-01T00:00:00Z', 'c.txt', 'c1');
  commit('Bob', 'b@x.com', '2020-04-01T00:00:00Z', 'b.txt', 'b2');
  commit('Bob', 'b@x.com', '2020-05-01T00:00:00Z', 'b.txt', 'b3');
  process.chdir(repo);
  const call = (fn) => new Promise((resolve, reject) => fn((error, ...rest) => (error ? reject(error) : resolve(rest))));

  const [byDate] = await call((cb) => lib.getAuthors({ dir: '.', order: 'date' }, cb));
  assert.deepEqual(byDate, ['Alice <a@x.com>', 'Bob <b@x.com>', 'Carol <c@x.com>']);
  const [byCount] = await call((cb) => lib.getAuthors({ dir: '.', order: 'count' }, cb));
  assert.deepEqual(byCount, ['Bob <b@x.com>', 'Carol <c@x.com>', 'Alice <a@x.com>']);
  const [withPrior] = await call((cb) => lib.getAuthors({ dir: '.', order: 'date', priorAuthors: ['Jane Smith <jane@x.com>'] }, cb));
  assert.deepEqual(withPrior, ['Jane Smith <jane@x.com>', 'Alice <a@x.com>', 'Bob <b@x.com>', 'Carol <c@x.com>']);

  const [authorsFile] = await call((cb) => lib.updateAuthors({ dir: '.' }, cb));
  assert.equal(authorsFile, path.join('.', 'AUTHORS.txt'));
  assert.equal(fs.readFileSync(path.join(repo, 'AUTHORS.txt'), 'utf8'), 'Authors ordered by first contribution\n\nAlice <a@x.com>\nBob <b@x.com>\nCarol <c@x.com>\n');

  fs.writeFileSync(path.join(repo, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0' }, null, 2) + '\n');
  await call((cb) => lib.updatePackageJson({ dir: '.' }, cb));
  const updated = fs.readFileSync(path.join(repo, 'package.json'), 'utf8');
  assert.equal(updated, JSON.stringify({ name: 'demo', version: '1.0.0', contributors: ['Alice <a@x.com>', 'Bob <b@x.com>', 'Carol <c@x.com>'] }, null, 2) + '\n');

  const empty = path.join(tmp, 'empty');
  fs.mkdirSync(empty, { recursive: true });
  process.chdir(empty);
  const missing = await new Promise((resolve) => lib.getAuthors({ dir: '.', order: 'date' }, (error) => resolve(error)));
  assert.ok(missing, 'missing git dir must call back with an error');
  assert.equal(missing.code, 128);

  try { process.chdir(os.tmpdir()); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 }); } catch { /* best effort cleanup */ }
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, git: spawnSync('git', ['--version'], { encoding: 'utf8' }).stdout.trim(), cases: ['identity', 'nested-spawnback', 'grunt-task-registration', 'get-authors-date', 'get-authors-count', 'prior-authors', 'update-authors', 'update-package-json', 'missing-dir-error-128'] }));
}

main().catch((error) => { console.error(error && error.stack || error); process.exit(1); });
