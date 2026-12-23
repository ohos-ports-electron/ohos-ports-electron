'use strict';
// Host-safe grunt-contrib-concat regression: uses the exact frozen candidate installed in this host
// project and asserts package identity plus a real `grunt concat` run through loadNpmTasks.
// This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');

const req = createRequire(path.join(process.cwd(), 'package.json'));
const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/grunt-contrib-concat/package.json'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
assert.equal(pkgJson.name, '@ohos-ports-electron/grunt-contrib-concat');
assert.equal(pkgJson.version, '2.1.0-electron-oh.0');
assert.equal(pkgJson.main, 'tasks/concat.js');
assert.equal(req.resolve('@ohos-ports-electron/grunt-contrib-concat'), path.join(pkgRoot, 'tasks', 'concat.js'));

const npmCli = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
const gruntCli = path.join(process.cwd(), 'node_modules', 'grunt-cli', 'bin', 'grunt');
if (!fs.existsSync(gruntCli)) {
  const install = spawnSync(process.execPath, [npmCli, 'install', '--no-audit', '--no-fund', '--no-save', 'grunt@1.5.3'], { encoding: 'utf8' });
  if (install.status !== 0) throw new Error('grunt install failed: ' + install.stdout + install.stderr);
}
const gruntVersion = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'node_modules', 'grunt', 'package.json'), 'utf8')).version;
const [gruntMajor, gruntMinor] = gruntVersion.split('.').map(Number);
assert.equal(gruntMajor, 1);
assert.ok(gruntMinor >= 4, `grunt ${gruntVersion} does not satisfy the peer range >=1.4.1`);

const tmp = fs.mkdtempSync(path.join(process.cwd(), 'grunt-concat-smoke-'));
fs.writeFileSync(path.join(tmp, 'a.txt'), 'A');
fs.writeFileSync(path.join(tmp, 'b.txt'), 'B');
fs.writeFileSync(path.join(tmp, 'Gruntfile.js'), [
  'module.exports = function (grunt) {',
  "  grunt.loadNpmTasks('@ohos-ports-electron/grunt-contrib-concat');",
  '  grunt.initConfig({',
  '    concat: {',
  '      dist: { src: ["a.txt", "b.txt"], dest: "out.txt", options: { banner: "// banner\\n", separator: "\\n" } },',
  '      mapped: { files: { "maps/x.js": ["a.txt"] }, options: { process: true } },',
  '    },',
  '  });',
  '};',
  '',
].join('\n'));
const run = spawnSync(process.execPath, [gruntCli, 'concat', '--no-color', '--gruntfile', path.join(tmp, 'Gruntfile.js'), '--base', tmp], { cwd: tmp, encoding: 'utf8' });
const eol = (text) => text.replace(/\r\n/g, '\n');
const out = run.status === 0 ? eol(fs.readFileSync(path.join(tmp, 'out.txt'), 'utf8')) : null;
const mapped = run.status === 0 ? fs.readFileSync(path.join(tmp, 'maps', 'x.js'), 'utf8') : null;
fs.rmSync(tmp, { recursive: true, force: true });
if (run.status !== 0) throw new Error('grunt concat failed: ' + run.stdout + run.stderr);
assert.equal(out, '// banner\nA\nB');
assert.equal(mapped, 'A');
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, grunt: gruntVersion, cases: ['identity', 'load-npm-tasks-scoped', 'concat-separator-banner', 'files-object-mapping'] }));
