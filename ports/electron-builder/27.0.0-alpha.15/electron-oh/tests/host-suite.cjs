'use strict';
// Host regression for the frozen @ohos-ports-electron/electron-builder tarball (node suite.cjs <config.json>).
// Runs after a normal `npm install` of the tarball on a development host. It is not a HarmonyOS device run:
// the HarmonyOS process.platform value is simulated in a child process with a preload module.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const config = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const NAME = config.packageName;
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'electron-builder-host-suite-'));
const results = [];
function check(list, cp, ok, actual, expected) {
  if (!Number.isInteger(cp) || cp < 0 || list.some((v) => v.cp === cp) || typeof ok !== 'boolean') throw new Error('invalid or duplicate check point');
  list.push({ cp, ok, actual: String(actual).slice(0, 160), expected });
}
function pkgRoot() {
  let dir = path.dirname(require.resolve(NAME));
  while (!fs.existsSync(path.join(dir, 'package.json')) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return dir;
}
function depRoot(spec) {
  const main = require.resolve(spec, { paths: [pkgRoot()] });
  let dir = path.dirname(main);
  while (!fs.existsSync(path.join(dir, 'package.json')) && path.dirname(dir) !== dir) dir = path.dirname(dir);
  return dir;
}
const imp = (p) => import(pathToFileURL(p).href);
const depEntry = (spec) => pathToFileURL(require.resolve(spec, { paths: [pkgRoot()] })).href;
const CLI_JS = path.join(pkgRoot(), 'cli.js');
const wide = path.join(work, 'wide-terminal.cjs');
fs.writeFileSync(wide, "Object.defineProperty(process.stdout, 'columns', { value: 240, configurable: true });\n");
function runCli(cwd, args, opts = {}) {
  const env = { ...process.env, NO_UPDATE_NOTIFIER: '1', CI: '1', ELECTRON_BUILDER_CACHE: path.join(cwd, 'cache'), ...(opts.env || {}) };
  const argv = opts.preload ? ['--import', pathToFileURL(opts.preload).href, CLI_JS, ...args] : ['--import', pathToFileURL(wide).href, CLI_JS, ...args];
  const res = spawnSync(process.execPath, argv, { cwd, encoding: 'utf8', env, input: opts.input, timeout: 300000 });
  return { status: res.status, output: String((res.stdout || '') + (res.stderr || '')).replace(/\u001b\[[0-9;]*m/g, '') };
}
function writeTestApp(dir) {
  const app = path.join(dir, 'app');
  fs.mkdirSync(path.join(app, 'node_modules'), { recursive: true });
  const fed = path.join(dir, 'fake-electron-dist');
  fs.mkdirSync(fed, { recursive: true });
  fs.writeFileSync(path.join(fed, 'version'), '34.0.0');
  fs.writeFileSync(path.join(fed, 'electron'), '#!/bin/sh\nexit 0\n');
  fs.writeFileSync(path.join(app, 'package.json'), JSON.stringify({
    name: 'ohpt-host-app', version: '1.0.0', description: 'host regression fixture', author: 'ohpt', main: 'main.js', license: 'MIT',
    build: {
      appId: 'com.ohpt.hostapp', productName: 'OhptHostApp', electronVersion: '34.0.0', electronDist: fed,
      directories: { output: 'out' }, fileOptions: { files: ['main.js', 'index.html', 'data/**'] }, asar: { unpack: ['data/**'] },
    },
  }));
  fs.writeFileSync(path.join(app, 'main.js'), 'console.log("ohpt-host-app");\n');
  fs.writeFileSync(path.join(app, 'index.html'), '<html><body>ohpt</body></html>\n');
  fs.mkdirSync(path.join(app, 'data'), { recursive: true });
  fs.writeFileSync(path.join(app, 'data', 'payload.bin'), Buffer.from([1, 2, 3, 4, 5, 6]));
  return { app, fed };
}
const unpackedDir = (cwd, platform) => path.join(cwd, 'out', `${platform}${process.arch === 'x64' ? '' : '-' + process.arch}-unpacked`);
const ASAR_ENTRIES = ['/main.js', '/index.html', '/data/payload.bin', '/package.json'];

async function identity(c) {
  const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot(), 'package.json'), 'utf8'));
  check(c, 0, pkg.name === config.packageName, pkg.name, config.packageName);
  check(c, 1, pkg.version === config.packageVersion, pkg.version, config.packageVersion);
  check(c, 2, pkg.engines && pkg.engines.node === '>=22.12.0', pkg.engines && pkg.engines.node, '>=22.12.0');
  check(c, 3, fs.existsSync(path.join(pkgRoot(), 'LICENSE')), 'LICENSE', 'present');
  check(c, 4, fs.existsSync(path.join(pkgRoot(), 'README.md')), 'README.md', 'present');
  check(c, 5, !Object.keys(pkg.scripts || {}).some((k) => ['preinstall', 'install', 'postinstall'].includes(k)), 'lifecycle scripts', 'none');
  check(c, 6, typeof process.versions.node === 'string' && Number(process.versions.node.split('.')[0]) >= 22, process.versions.node, '>=22');
}
async function apiExports(c) {
  const m = await imp(path.join(pkgRoot(), 'dist/index.js'));
  for (const [i, name] of ['build', 'createTargets', 'Platform', 'Arch', 'DIR_TARGET', 'DEFAULT_TARGET', 'Packager'].entries()) {
    check(c, i, typeof m[name] !== 'undefined', typeof m[name], 'defined');
  }
}
async function platformMapping(c) {
  const m = await imp(path.join(pkgRoot(), 'dist/index.js'));
  check(c, 0, m.Platform.fromString('openharmony').name === 'linux', m.Platform.fromString('openharmony').name, 'linux');
  check(c, 1, m.Platform.fromString('ohos').name === 'linux', m.Platform.fromString('ohos').name, 'linux');
  check(c, 2, m.Platform.fromString('linux').name === 'linux', m.Platform.fromString('linux').name, 'linux');
  check(c, 3, m.Platform.fromString('win32').name === 'windows', m.Platform.fromString('win32').name, 'windows');
  check(c, 4, m.Platform.LINUX.name === 'linux', m.Platform.LINUX.name, 'linux');
  let threw = false;
  try { m.Platform.fromString('definitely-not-a-platform'); } catch (e) { threw = /Unknown platform/i.test(String(e)); }
  check(c, 5, threw === true, threw, 'true');
}
async function configSchema(c) {
  const cfgMod = await imp(path.join(pkgRoot(), 'node_modules/app-builder-lib/dist/util/config/config.js'));
  const dir = path.join(work, 'cfg');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
  let threw = false, msg = '';
  try { await cfgMod.validateConfiguration({ appId: 'com.x', directories: { output: 'out' }, unknownPropertyXyz: 1 }, { isEnabled: false, add() {} }); } catch (e) { threw = true; msg = String(e.message || e); }
  check(c, 0, threw === true && /unknownPropertyXyz/.test(msg), msg.slice(0, 120), 'unknownPropertyXyz rejected');
  let missing = false, mm = '';
  try { await cfgMod.getConfig(dir, 'does-not-exist.json', null); } catch (e) { missing = true; mm = String(e.message || e); }
  check(c, 1, missing === true && /ENOENT/.test(mm) && /does-not-exist\.json/.test(mm), mm.slice(0, 120), 'ENOENT does-not-exist.json');
}
async function asar(c) {
  const asar = await import(depEntry('@electron/asar'));
  const dir = path.join(work, 'asar');
  const src = path.join(dir, 'src');
  fs.mkdirSync(path.join(src, 'data'), { recursive: true });
  fs.writeFileSync(path.join(src, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0' }));
  fs.writeFileSync(path.join(src, 'main.js'), 'console.log(1);\n');
  fs.writeFileSync(path.join(src, 'index.html'), '<html></html>\n');
  fs.writeFileSync(path.join(src, 'data', 'payload.bin'), Buffer.from([9, 9, 9, 9, 9, 9]));
  const asarFile = path.join(dir, 'app.asar');
  await asar.createPackage(src, asarFile);
  const listed = asar.listPackage(asarFile).map((e) => String(e).replace(/\\/g, '/'));
  for (const [i, entry] of ASAR_ENTRIES.entries()) check(c, i, listed.includes(entry), JSON.stringify(listed), entry);
  check(c, ASAR_ENTRIES.length, Buffer.compare(asar.extractFile(asarFile, 'data/payload.bin'), Buffer.from([9, 9, 9, 9, 9, 9])) === 0, 'extract', 'byte-identical');
}
async function updateKey(c) {
  const cku = await imp(path.join(pkgRoot(), 'dist/cli/create-update-key.js'));
  const keyFile = path.join(work, 'k.pem');
  const r = await cku.createUpdateKey(keyFile);
  check(c, 0, /^-----BEGIN PRIVATE KEY-----/.test(fs.readFileSync(keyFile, 'utf8')), 'key file', 'BEGIN PRIVATE KEY');
  check(c, 1, /^-----BEGIN PUBLIC KEY-----/.test(r.publicKeyPem), 'public key', 'BEGIN PUBLIC KEY');
  check(c, 2, /^[0-9a-f]{64}$/.test(r.keyId), r.keyId, '64 hex');
  let refused = false;
  try { await cku.createUpdateKey(keyFile); } catch (e) { refused = /Refusing to overwrite/.test(String(e.message || e)); }
  check(c, 3, refused === true, 'second createUpdateKey', 'Refusing to overwrite');
}
async function migrate(c) {
  const mig = await imp(path.join(pkgRoot(), 'dist/cli/migrate-schema.js'));
  const { migrated } = mig.migrateConfig(JSON.parse(JSON.stringify({ electronCompile: true, files: ['**/*'], asar: true })));
  check(c, 0, !('electronCompile' in migrated), JSON.stringify(Object.keys(migrated)), 'no electronCompile');
  check(c, 1, migrated.fileOptions && Array.isArray(migrated.fileOptions.files), JSON.stringify(migrated.fileOptions || null), 'fileOptions.files');
}
async function cliHelpVersion(c) {
  const cwd = path.join(work, 'help');
  fs.mkdirSync(cwd, { recursive: true });
  const ver = runCli(cwd, ['--version']);
  check(c, 0, ver.status === 0 && ver.output.trim() === config.packageVersion, `${ver.status} "${ver.output.trim()}"`, config.packageVersion);
  const help = runCli(cwd, ['--help']);
  check(c, 1, help.status === 0 && ['build', 'install-app-deps', 'publish'].every((cmd) => help.output.includes(cmd)), help.status, '0 with commands listed');
  for (const [i, cmd] of ['build', 'install-app-deps', 'publish', 'clear-cache', 'create-update-key', 'sign-update-manifest', 'migrate-schema', 'verify'].entries()) {
    check(c, 2 + i, runCli(cwd, [cmd, '--help']).status === 0, cmd, '0');
  }
  check(c, 10, runCli(cwd, ['frobnicate']).status !== 0, 'unknown command', '!=0');
}
async function cliBuildDir(c) {
  const cwd = path.join(work, 'build-dir');
  fs.mkdirSync(cwd, { recursive: true });
  const { app } = writeTestApp(cwd);
  const res = runCli(app, ['build', '--linux', '--dir']);
  check(c, 0, res.status === 0, `${res.status} ${res.output.slice(-160)}`, '0');
  const appOut = unpackedDir(app, 'linux');
  check(c, 1, fs.existsSync(path.join(appOut, 'resources', 'app.asar')), 'resources/app.asar', 'exists');
  check(c, 2, fs.existsSync(path.join(appOut, 'resources', 'app.asar.unpacked', 'data', 'payload.bin')), 'unpacked payload', 'exists');
  check(c, 3, fs.existsSync(path.join(appOut, 'version')), 'version file', 'exists');
  const asar = await import(depEntry('@electron/asar'));
  const listed = asar.listPackage(path.join(appOut, 'resources', 'app.asar')).map((e) => String(e).replace(/\\/g, '/'));
  for (const [i, entry] of ASAR_ENTRIES.entries()) check(c, 4 + i, listed.includes(entry), JSON.stringify(listed), entry);
}
async function cliDefaultPlatform(c) {
  // Simulated HarmonyOS platform value in the CLI process: the default build path must resolve as linux (B-01).
  const cwd = path.join(work, 'default-platform');
  fs.mkdirSync(cwd, { recursive: true });
  const { app } = writeTestApp(cwd);
  for (const [i, platform] of ['openharmony', 'ohos'].entries()) {
    const preload = path.join(cwd, `platform-${platform}.cjs`);
    fs.writeFileSync(preload, `Object.defineProperty(process, 'platform', { value: ${JSON.stringify(platform)} });\n`);
    const res = runCli(app, ['build', '--dir'], { preload, env: { ELECTRON_BUILDER_CACHE: path.join(cwd, `cache-${platform}`) } });
    check(c, i * 3, res.status === 0, `${res.status} ${res.output.slice(-160)}`, '0');
    check(c, i * 3 + 1, !res.output.includes('Unknown platform'), 'output', 'no Unknown platform');
    check(c, i * 3 + 2, fs.existsSync(path.join(unpackedDir(app, 'linux'), 'resources', 'app.asar')), 'linux unpacked asar', 'exists');
  }
}
async function cliInvalidConfig(c) {
  const cwd = path.join(work, 'invalid');
  fs.mkdirSync(path.join(cwd, 'node_modules'), { recursive: true });
  fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify({ name: 'x', version: '1.0.0', main: 'main.js' }));
  fs.writeFileSync(path.join(cwd, 'main.js'), 'console.log(1);\n');
  fs.writeFileSync(path.join(cwd, 'electron-builder.json'), JSON.stringify({ unknownPropertyXyz: 1, fileOptions: { files: ['**/*'] } }));
  const bad = runCli(cwd, ['build', '--linux', '--dir']);
  check(c, 0, bad.status !== 0 && /unknownPropertyXyz/.test(bad.output), bad.output.slice(-160), '!=0 naming unknownPropertyXyz');
  const missing = runCli(cwd, ['build', '--linux', '--dir', '--config', 'does-not-exist.json']);
  check(c, 1, missing.status !== 0 && /ENOENT/.test(missing.output), missing.output.slice(-160), '!=0 ENOENT');
}
async function cliClearCache(c) {
  const cwd = path.join(work, 'clear-cache');
  fs.mkdirSync(cwd, { recursive: true });
  const isWin = process.platform === 'win32';
  const rootVar = isWin ? 'LOCALAPPDATA' : 'XDG_CACHE_HOME';
  const base = path.join(cwd, 'local');
  const cacheDir = isWin ? path.join(base, 'electron-builder', 'Cache') : path.join(base, 'electron-builder');
  const env = { [rootVar]: base };
  const missing = runCli(cwd, ['clear-cache'], { env });
  check(c, 0, missing.status === 0 && missing.output.includes('nothing to clear'), missing.output.slice(-80), 'nothing to clear');
  fs.mkdirSync(path.join(cacheDir, 'sub'), { recursive: true });
  fs.writeFileSync(path.join(cacheDir, 'sub', 'marker.txt'), 'x');
  const no = runCli(cwd, ['clear-cache'], { env, input: 'n\n' });
  check(c, 1, no.status === 0 && no.output.includes('aborted') && fs.existsSync(path.join(cacheDir, 'sub', 'marker.txt')), no.output.slice(-80), 'aborted, cache kept');
  const yes = runCli(cwd, ['clear-cache'], { env, input: 'y\n' });
  check(c, 2, yes.status === 0 && yes.output.includes('cache cleared') && !fs.existsSync(cacheDir), yes.output.slice(-80), 'cache cleared');
}
async function cliSignManifest(c) {
  const cwd = path.join(work, 'sign');
  fs.mkdirSync(cwd, { recursive: true });
  const keyFile = path.join(cwd, 'key.pem');
  const gen = runCli(cwd, ['create-update-key', '--out', keyFile]);
  const pub = /-----BEGIN PUBLIC KEY-----[\s\S]*?-----END PUBLIC KEY-----/.exec(gen.output);
  check(c, 0, gen.status === 0 && !!pub, gen.status, '0 with public key');
  const crypto = require('node:crypto');
  const sha512 = crypto.createHash('sha512').update(Buffer.from('0123456789')).digest('base64');
  const manifest = path.join(cwd, 'latest.yml');
  fs.writeFileSync(manifest, ['version: 1.0.0', 'files:', '  - url: test-app-1.0.0.exe', `    sha512: ${sha512}`, '    size: 10', 'path: test-app-1.0.0.exe', `sha512: ${sha512}`, 'releaseDate: "2026-12-02T00:00:00.000Z"', ''].join('\n'));
  const signed = runCli(cwd, ['sign-update-manifest', 'latest.yml'], { env: { ELECTRON_BUILDER_UPDATE_SIGN_KEY_FILE: keyFile } });
  const text = fs.readFileSync(manifest, 'utf8');
  check(c, 1, signed.status === 0 && /signatures:/.test(text) && /keyId:/.test(text), signed.output.slice(-120), 'signed');
  const cfg = path.join(cwd, 'verify-config.json');
  fs.writeFileSync(cfg, JSON.stringify({ updateManifest: { publicKey: pub ? pub[0] : '' } }));
  const verified = runCli(cwd, ['sign-update-manifest', 'latest.yml', '--verify', '-c', cfg]);
  check(c, 2, verified.status === 0 && /verified/.test(verified.output), verified.output.slice(-120), 'verified');
  fs.writeFileSync(manifest, text.replace('version: 1.0.0', 'version: 9.9.9'));
  check(c, 3, runCli(cwd, ['sign-update-manifest', 'latest.yml', '--verify', '-c', cfg]).status !== 0, 'tampered manifest', '!=0');
}
async function cliMigrate(c) {
  const cwd = path.join(work, 'migrate');
  fs.mkdirSync(cwd, { recursive: true });
  fs.writeFileSync(path.join(cwd, 'electron-builder.json'), JSON.stringify({ electronCompile: true, files: ['**/*'], asar: true }));
  const migrated = runCli(cwd, ['migrate-schema']);
  const obj = JSON.parse(fs.readFileSync(path.join(cwd, 'electron-builder.json'), 'utf8'));
  check(c, 0, migrated.status === 0 && !('electronCompile' in obj) && Array.isArray(obj.fileOptions.files), migrated.output.slice(-120), 'migrated');
  check(c, 1, /wrote migrated config/.test(migrated.output), migrated.output.slice(-120), 'wrote migrated config');
  const again = runCli(cwd, ['migrate-schema']);
  check(c, 2, again.status === 0 && /already up to date/.test(again.output), again.output.slice(-120), 'already up to date');
}

const CASES = {
  'package identity': identity, 'API exports': apiExports, 'platform mapping (B-01)': platformMapping,
  'configuration schema': configSchema, 'ASAR pack/list/extract': asar, 'update key generation': updateKey,
  'schema migration API': migrate, 'CLI help and version': cliHelpVersion, 'CLI build --dir': cliBuildDir,
  'CLI default platform (simulated openharmony/ohos)': cliDefaultPlatform, 'CLI invalid configuration': cliInvalidConfig,
  'CLI clear-cache': cliClearCache, 'CLI sign/verify update manifest': cliSignManifest, 'CLI migrate-schema': cliMigrate,
};

(async () => {
  let failed = 0;
  for (const [name, fn] of Object.entries(CASES)) {
    const checks = [];
    let error = '';
    try { await fn(checks); } catch (e) { error = String(e.stack || e).split('\n').slice(0, 3).join(' | '); }
    const bad = checks.filter((x) => !x.ok);
    const pass = error || bad.length ? 'fail' : 'pass';
    if (pass === 'fail') failed++;
    console.log(`HOSTCASE result=${pass} id=${name} checks=${checks.length} failed=${bad.length}${error ? ' error=' + error : ''}`);
    for (const x of bad) console.log(`  check cp=${x.cp} actual=${x.actual} expected=${x.expected}`);
    results.push({ name, status: pass, checks });
  }
  const summary = { packageName: NAME, packageVersion: config.packageVersion, packageSha256: config.packageSha256, node: process.versions.node, platform: process.platform, arch: process.arch, total: results.length, failed, results };
  fs.writeFileSync(path.join(work, 'results.json'), JSON.stringify(summary, null, 2));
  console.log(`HOSTCASE summary total=${results.length} pass=${results.length - failed} fail=${failed}`);
  fs.rmSync(work, { recursive: true, force: true });
  process.exitCode = failed ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
