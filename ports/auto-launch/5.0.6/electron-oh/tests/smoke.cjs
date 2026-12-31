'use strict';
// Host smoke for @ohos-ports-electron/auto-launch. Runs after the ordinary npm install of the
// frozen candidate tgz on a Node host (CI compatibility matrix, Node 20.18.1+).
//
// What this covers: package identity, the 8-file inventory (the six non-patched files are
// byte-identical to upstream auto-launch@5.0.6, dist/index.js carries the OpenHarmony patch and
// package.json is the rewritten metadata), runtime dependency resolution, and the nine host
// scenarios mirrored from the device suite in demos/test-plan.json (constructor normalization,
// auto path detection, platform dispatch, enable/query/disable lifecycle, hidden launch, enable
// failure propagation, disable failure propagation, isEnabled fallback and OpenHarmony dispatch),
// plus the OpenHarmony OHPT_APP_PATH auto-path fallback.
// What it does NOT cover: the OpenHarmony device runtimes themselves or any OS-level login-item /
// reboot autostart behaviour (the library only manages file-based desktop entries on OpenHarmony);
// those are summarized in electron-oh/release-evidence.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const TARGET = '@ohos-ports-electron/auto-launch';
const VERSION = '5.0.6-electron-oh.0';
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'auto-launch');
const consumer = Module.createRequire(path.join(process.cwd(), 'smoke-consumer.cjs'));
const cases = [];

// SHA256 of every published file of the frozen candidate (dist/index.js is the patched build;
// package.json is rewritten metadata; the other six files are upstream 5.0.6 bytes).
const INVENTORY = {
  'dist/AutoLaunchLinux.js': '1309704c4d07c9785def0c1f874ccadfe23b77552c4ce1862fe5ae159a145c43',
  'dist/AutoLaunchMac.js': '3b220003e14aca63cf6f720f8e646b32b8dea6fc6ffce719d37e35d0ecdfdf53',
  'dist/AutoLaunchWindows.js': '73617c01348c10dd894a59c6b3301d60e6ccec4bc9d21a8602324a09562c1545',
  'dist/fileBasedUtilities.js': 'a649ef6c2787fc2eb03e29e9ba6f7c6f245a2b15bdc8699df8ed555dd0cab8be',
  'dist/index.js': '3c472464fb5c86ca06cafe6e619c25aefb60461b55b5b7d952f51b07b1b8d648',
  'LICENSE.md': 'ec7cf95931ad67fb5647400a85d3cd819b0ae1fc72735660794b369436ef64eb',
  'README.md': '5a3d4b1f82dc2472fd57d76ed2ac7789e661a32b46deb79af4fe1737b6be657c',
  'package.json': '3d999baa1e185325c0d0ad9cf53a7dcbd4d143fc4ba4fa55ef522922cb2362cc',
};

const EXPECTED_LINES = [
  '[Desktop Entry]',
  'Type=Application',
  'Version=1.0',
  'Name=My App',
  'Comment=My Appstartup script',
  'Exec=/opt/demo/My App',
  'StartupNotify=false',
  'Terminal=false',
];

const ORIGINAL_PLATFORM = process.platform;
const ORIGINAL_VERSIONS = process.versions;
const ORIGINAL_HOME = process.env.HOME;
const ORIGINAL_USERPROFILE = process.env.USERPROFILE;
const ORIGINAL_OHPT_APP_PATH = process.env.OHPT_APP_PATH;
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'auto-launch-smoke-'));

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function freshDir(label) {
  const dir = path.join(ROOT, label);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function useHome(homeDir) {
  process.env.HOME = homeDir;
  process.env.USERPROFILE = homeDir;
  return homeDir;
}
function restoreHome() {
  if (ORIGINAL_HOME === undefined) delete process.env.HOME;
  else process.env.HOME = ORIGINAL_HOME;
  if (ORIGINAL_USERPROFILE === undefined) delete process.env.USERPROFILE;
  else process.env.USERPROFILE = ORIGINAL_USERPROFILE;
  if (ORIGINAL_OHPT_APP_PATH === undefined) delete process.env.OHPT_APP_PATH;
  else process.env.OHPT_APP_PATH = ORIGINAL_OHPT_APP_PATH;
}
function setPlatform(value) {
  Object.defineProperty(process, 'platform', { value, configurable: true, writable: true });
}
function restorePlatform() {
  Object.defineProperty(process, 'platform', { value: ORIGINAL_PLATFORM, configurable: true, writable: true });
}
function setVersions(overrides) {
  const base = Object.assign({}, ORIGINAL_VERSIONS);
  for (const key of ['nw', 'node-webkit', 'electron']) delete base[key];
  Object.assign(base, overrides || {});
  Object.defineProperty(process, 'versions', { value: base, configurable: true, writable: true });
}
function restoreVersions() {
  Object.defineProperty(process, 'versions', { value: ORIGINAL_VERSIONS, configurable: true, writable: true });
}
function purgeCache() {
  const own = /[\\/]node_modules[\\/]@ohos-ports-electron[\\/]auto-launch[\\/]/;
  const reloadable = /[\\/]node_modules[\\/](untildify|path-is-absolute|mkdirp|winreg|applescript)[\\/]/;
  for (const key of Object.keys(require.cache)) {
    if (own.test(key) || reloadable.test(key)) delete require.cache[key];
  }
}
function loadAutoLaunch() {
  purgeCache();
  return consumer(TARGET);
}
function filePlatform() {
  if (ORIGINAL_PLATFORM === 'openharmony') return 'openharmony';
  if (/linux|freebsd/.test(ORIGINAL_PLATFORM)) return ORIGINAL_PLATFORM;
  return 'linux';
}
function entryPath(homeDir, appName) {
  return path.join(homeDir, '.config', 'autostart', appName + '.desktop');
}
function readLines(file) {
  return fs.readFileSync(file, 'utf8').split('\n').map((line) => line.replace(/\r$/, ''));
}
async function check(name, fn) {
  await fn();
  cases.push(name);
}
async function captureRejection(fn) {
  try {
    await fn();
    return null;
  } catch (error) {
    return error;
  }
}

async function main() {
  await check('identity: @ohos-ports-electron/auto-launch@5.0.6-electron-oh.0 republishes auto-launch@5.0.6 with the OpenHarmony dispatch patch', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.name, TARGET);
    assert.equal(manifest.version, VERSION);
    assert.equal(manifest.license, 'MIT');
    assert.equal(manifest.main, 'dist/index.js');
    assert.deepEqual(manifest.engines, { node: '>=4.0.0' });
    assert.deepEqual(manifest.repository, {
      type: 'git',
      url: 'git+https://github.com/ohos-ports-electron/ohos-ports-electron.git',
      directory: 'ports/auto-launch/5.0.6',
    });
    assert.deepEqual(manifest.dependencies, {
      applescript: '^1.0.0',
      mkdirp: '^0.5.1',
      'path-is-absolute': '^1.0.0',
      untildify: '^3.0.2',
      winreg: '1.2.4',
    });
    const AutoLaunch = consumer(TARGET);
    assert.equal(typeof AutoLaunch, 'function');
    assert.equal(typeof AutoLaunch.prototype.enable, 'function');
    assert.equal(typeof AutoLaunch.prototype.disable, 'function');
    assert.equal(typeof AutoLaunch.prototype.isEnabled, 'function');
  });

  await check('8-file inventory matches the frozen candidate; non-patched files are upstream 5.0.6 bytes', () => {
    assert.deepEqual(walk(pkgRoot).sort(), Object.keys(INVENTORY).sort());
    for (const [rel, digest] of Object.entries(INVENTORY)) assert.equal(sha256(path.join(pkgRoot, rel)), digest, rel);
  });

  await check('runtime dependencies resolve under the declared ranges (applescript/mkdirp/path-is-absolute/untildify/winreg, minimist under mkdirp)', () => {
    const expected = {
      applescript: /^1\./,
      mkdirp: /^0\.5\./,
      'path-is-absolute': /^1\./,
      untildify: /^3\./,
      winreg: /^1\.2\.4$/,
    };
    for (const [name, pattern] of Object.entries(expected)) {
      const resolved = consumer.resolve(`${name}/package.json`, { paths: [pkgRoot] });
      const version = JSON.parse(fs.readFileSync(resolved, 'utf8')).version;
      assert.match(version, pattern, name);
    }
    const mkdirpDir = path.dirname(consumer.resolve('mkdirp/package.json', { paths: [pkgRoot] }));
    const minimist = JSON.parse(fs.readFileSync(consumer.resolve('minimist/package.json', { paths: [mkdirpDir] }), 'utf8'));
    assert.equal(typeof minimist.version, 'string');
    assert.ok(minimist.version.length > 0);
  });

  await check('CASE-01 constructor option normalization: explicit absolute path, appName derivation, isHidden default/true, mac default, constructor errors', () => {
    setPlatform('win32');
    try {
      const AutoLaunch = loadAutoLaunch();
      const base = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/My App' });
      assert.equal(base.opts.appPath, '/opt/demo/My App');
      assert.equal(base.opts.appName, 'My App');
      assert.equal(base.opts.isHiddenOnLaunch, false);
      assert.deepEqual(base.opts.mac, {});

      const hidden = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/My App/', isHidden: true });
      assert.equal(hidden.opts.isHiddenOnLaunch, true);
      assert.equal(hidden.opts.appPath, '/opt/demo/My App');
      assert.equal(hidden.opts.appName, 'My App');

      const winPath = new AutoLaunch({ name: 'Demo', path: 'C:\\Apps\\Demo.exe' });
      assert.equal(winPath.opts.appName, 'Demo');
      assert.equal(winPath.opts.appPath, 'C:\\Apps\\Demo.exe');

      assert.throws(() => new AutoLaunch({ path: '/opt/demo/My App' }), { message: 'You must specify a name' });
      assert.throws(() => new AutoLaunch({ name: 'node-auto-launch test', path: 'relative/app' }), { message: 'path must be absolute' });
    } finally {
      restorePlatform();
      restoreVersions();
    }
  });

  await check('CASE-02 path auto-detection for NW.js/Electron markers, missing-path error and explicit path precedence', () => {
    setPlatform(filePlatform());
    try {
      for (const marker of ['electron', 'nw', 'node-webkit']) {
        setVersions({ [marker]: '1.0.0' });
        const AutoLaunch = loadAutoLaunch();
        const opts = new AutoLaunch({ name: 'node-auto-launch test' }).opts;
        assert.equal(opts.appPath, process.execPath, marker);
        assert.equal(typeof opts.appName, 'string', marker);
        assert.ok(opts.appName.length > 0, marker);
      }
      setVersions({});
      const AutoLaunch = loadAutoLaunch();
      assert.throws(() => new AutoLaunch({ name: 'node-auto-launch test' }), (error) => /^You must give a path/.test(error.message));
      setVersions({ electron: '1.0.0' });
      const explicit = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/explicit' });
      assert.equal(explicit.opts.appPath, '/opt/demo/explicit');
    } finally {
      restoreVersions();
      restorePlatform();
    }
  });

  await check('CASE-03 platform dispatch: unknown aix throws Unsupported platform; linux/freebsd route to file-based backend and remove entries', async () => {
    try {
      setPlatform('aix');
      const Unknown = loadAutoLaunch();
      assert.throws(() => new Unknown({ name: 'node-auto-launch test', path: '/opt/demo/My App' }), { message: 'Unsupported platform' });

      setPlatform('linux');
      const linuxHome = useHome(freshDir('case-03-linux-home'));
      const Linux = loadAutoLaunch();
      const linuxApp = new Linux({ name: 'node-auto-launch test', path: '/opt/demo/Linux App' });
      await linuxApp.enable();
      const linuxEntry = entryPath(linuxHome, 'Linux App');
      assert.equal(fs.existsSync(linuxEntry), true, linuxEntry);
      assert.ok(fs.readFileSync(linuxEntry, 'utf8').includes('Exec=/opt/demo/Linux App'));
      await linuxApp.disable();
      assert.equal(fs.existsSync(linuxEntry), false, linuxEntry);

      setPlatform('freebsd');
      const bsdHome = useHome(freshDir('case-03-freebsd-home'));
      const Freebsd = loadAutoLaunch();
      const bsdApp = new Freebsd({ name: 'node-auto-launch test', path: '/opt/demo/Freebsd App' });
      await bsdApp.enable();
      const bsdEntry = entryPath(bsdHome, 'Freebsd App');
      assert.equal(fs.existsSync(bsdEntry), true, bsdEntry);
      await bsdApp.disable();
      assert.equal(fs.existsSync(bsdEntry), false, bsdEntry);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-04 enable/query/disable lifecycle: 8-line desktop entry, idempotent enable, removal the second disable resolves', async () => {
    setPlatform(filePlatform());
    try {
      const home = useHome(freshDir('case-04-home'));
      const AutoLaunch = loadAutoLaunch();
      const app = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/My App' });
      const entry = entryPath(home, 'My App');

      assert.equal(await app.isEnabled(), false);
      await app.enable();
      assert.equal(fs.existsSync(entry), true, entry);
      assert.deepEqual(readLines(entry), EXPECTED_LINES);
      assert.equal(await app.isEnabled(), true);
      await app.enable();
      assert.equal(fs.existsSync(entry), true, entry);
      assert.deepEqual(readLines(entry), EXPECTED_LINES);
      await app.disable();
      assert.equal(fs.existsSync(entry), false, entry);
      assert.equal(await app.isEnabled(), false);
      const second = await captureRejection(() => app.disable());
      assert.equal(second, null);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-05 hidden launch registration: isHidden=true adds --hidden, default omits --hidden and Name', async () => {
    setPlatform(filePlatform());
    try {
      const hiddenHome = useHome(freshDir('case-05-hidden-home'));
      const Hidden = loadAutoLaunch();
      const hiddenApp = new Hidden({ name: 'node-auto-launch test', path: '/opt/demo/Hidden App', isHidden: true });
      await hiddenApp.enable();
      const hiddenEntry = entryPath(hiddenHome, 'Hidden App');
      assert.equal(fs.existsSync(hiddenEntry), true, hiddenEntry);
      const hiddenLines = readLines(hiddenEntry);
      assert.ok(hiddenLines.includes('Exec=/opt/demo/Hidden App --hidden'));
      assert.ok(hiddenLines.includes('Name=Hidden App'));
      await hiddenApp.disable();

      const visibleHome = useHome(freshDir('case-05-visible-home'));
      const Visible = loadAutoLaunch();
      const visibleApp = new Visible({ name: 'node-auto-launch test', path: '/opt/demo/Visible App' });
      await visibleApp.enable();
      const visibleEntry = entryPath(visibleHome, 'Visible App');
      assert.equal(fs.existsSync(visibleEntry), true, visibleEntry);
      const visibleLines = readLines(visibleEntry);
      assert.ok(visibleLines.includes('Exec=/opt/demo/Visible App'));
      assert.equal(visibleLines.some((line) => line.includes('--hidden')), false);
      await visibleApp.disable();
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-06 enable failure propagation: HOME blocked by a file rejects with a filesystem error code', async () => {
    setPlatform(filePlatform());
    try {
      const base = freshDir('case-06-base');
      const blockedHome = path.join(base, 'blocked-home');
      fs.writeFileSync(blockedHome, 'not a directory', 'utf8');
      useHome(blockedHome);
      const AutoLaunch = loadAutoLaunch();
      const app = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/My App' });
      const rejected = await captureRejection(() => app.enable());
      assert.ok(rejected, 'enable() must reject');
      assert.ok(rejected instanceof Error);
      assert.equal(typeof rejected.code, 'string');
      assert.ok(rejected.code.length > 0);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-07 disable failure propagation: same-named directory at entry path rejects and stays in place', async () => {
    setPlatform(filePlatform());
    try {
      const home = useHome(freshDir('case-07-home'));
      const AutoLaunch = loadAutoLaunch();
      const app = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/My App' });
      const entry = entryPath(home, 'My App');
      fs.mkdirSync(entry, { recursive: true });
      const rejected = await captureRejection(() => app.disable());
      assert.ok(rejected, 'disable() must reject');
      assert.ok(rejected instanceof Error);
      assert.equal(typeof rejected.code, 'string');
      assert.ok(rejected.code.length > 0);
      assert.equal(fs.existsSync(entry), true, entry);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-08 isEnabled fallback: false for missing entry and inaccessible entry path, true for existing entry', async () => {
    setPlatform(filePlatform());
    try {
      const home = useHome(freshDir('case-08-home'));
      const AutoLaunch = loadAutoLaunch();
      const app = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/My App' });
      const first = await captureRejection(() => app.isEnabled());
      assert.equal(first, null);
      assert.equal(await app.isEnabled(), false);

      const entry = entryPath(home, 'My App');
      fs.mkdirSync(path.dirname(entry), { recursive: true });
      fs.writeFileSync(entry, '[Desktop Entry]\n', 'utf8');
      assert.equal(await app.isEnabled(), true);

      const base = freshDir('case-08-blocked-base');
      const blockedHome = path.join(base, 'blocked-home');
      fs.writeFileSync(blockedHome, 'not a directory', 'utf8');
      useHome(blockedHome);
      const Blocked = loadAutoLaunch();
      const blockedApp = new Blocked({ name: 'node-auto-launch test', path: '/opt/demo/My App' });
      const blockedError = await captureRejection(() => blockedApp.isEnabled());
      assert.equal(blockedError, null);
      assert.equal(await blockedApp.isEnabled(), false);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-09 OpenHarmony platform dispatch: constructor succeeds, desktop entry enable/query/disable lifecycle under openharmony', async () => {
    setPlatform('openharmony');
    try {
      const home = useHome(freshDir('case-09-home'));
      const AutoLaunch = loadAutoLaunch();
      let app = null;
      let constructError = null;
      try {
        app = new AutoLaunch({ name: 'node-auto-launch test', path: '/opt/demo/Harmony App' });
      } catch (error) {
        constructError = error;
      }
      assert.equal(constructError, null, constructError && constructError.message);
      assert.equal(app.opts.appName, 'Harmony App');
      assert.equal(app.opts.appPath, '/opt/demo/Harmony App');
      const entry = entryPath(home, 'Harmony App');
      await app.enable();
      assert.equal(fs.existsSync(entry), true, entry);
      assert.ok(fs.readFileSync(entry, 'utf8').includes('Exec=/opt/demo/Harmony App'));
      assert.equal(await app.isEnabled(), true);
      await app.disable();
      assert.equal(fs.existsSync(entry), false, entry);
      assert.equal(await app.isEnabled(), false);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });

  await check('CASE-10 OpenHarmony OHPT_APP_PATH auto-path fallback applies only on openharmony and only when set', () => {
    try {
      setPlatform('openharmony');
      setVersions({ electron: '1.0.0' });
      process.env.OHPT_APP_PATH = '/opt/demo/Electron App';
      const OnHarmony = loadAutoLaunch();
      const overridden = new OnHarmony({ name: 'electron app' }).opts;
      assert.equal(overridden.appPath, '/opt/demo/Electron App');
      assert.equal(overridden.appName, 'Electron App');

      delete process.env.OHPT_APP_PATH;
      const WithoutEnv = loadAutoLaunch();
      assert.equal(new WithoutEnv({ name: 'electron app' }).opts.appPath, process.execPath);

      setPlatform('linux');
      process.env.OHPT_APP_PATH = '/opt/demo/Electron App';
      const OnLinux = loadAutoLaunch();
      assert.equal(new OnLinux({ name: 'electron app' }).opts.appPath, process.execPath);
    } finally {
      restorePlatform();
      restoreVersions();
      restoreHome();
    }
  });
}

function cleanup() {
  try { fs.rmSync(ROOT, { recursive: true, force: true }); } catch (error) { /* best effort */ }
}

main().then(() => {
  cleanup();
  console.log(JSON.stringify({ package: TARGET, version: VERSION, status: 'passed', cases: cases.length, names: cases }));
}, (error) => {
  cleanup();
  console.error(error && error.stack || error);
  process.exit(1);
});
