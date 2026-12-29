// Host smoke for @ohos-ports-electron/sentry-electron. Runs after the ordinary npm install of the frozen
// candidate tgz on a Node host WITHOUT Electron (CI compatibility matrix, Node 20.18.1+).
//
// What this covers honestly:
//   - package identity, file inventory and the eight build files that carry the audited OpenHarmony guards;
//   - the CommonJS entries that can be evaluated outside Electron through a minimal `electron` stand-in
//     (app, session, utilityProcess, commandLine, ...): /main, /renderer, /utility, /preload-namespaced,
//     and /preload with a `window` stand-in; the root entry's guidance error; the documented degradation
//     of /native (the optional peer @sentry/node-native is not shipped);
//   - the pure branches of the four guards under simulated platforms (openharmony, ohos, win32, linux)
//     through the exported integration surfaces: setPreload, electronContextIntegration.processEvent,
//     rendererEventLoopBlockIntegration.setup and childProcessIntegration.setup (utilityProcess.fork proxy).
// What it does NOT cover: real Electron APIs, IPC between processes, renderer windows, Electron net
// uploads and the offline queue; those are exercised on the device by the roster in demos/test-plan.json.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'sentry-electron');
const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
const read = (rel) => fs.readFileSync(path.join(pkgRoot, rel), 'utf8');
const cases = [];

async function check(name, fn) {
  await fn();
  cases.push(name);
}

// ---- minimal `electron` stand-in (only the surfaces the loaded modules touch at import or in the tested calls)
const calls = { appendSwitch: [], setPreloads: [], registerPreloadScript: [], captureMessage: [] };
let metrics = () => [];
const stubSession = () => ({ getPreloads: () => [], setPreloads(list) { calls.setPreloads.push(list); }, on() {} });
const electronStub = {
  app: {
    name: 'smoke', getPath: () => os_tmp(), getAppPath: () => process.cwd(), getName: () => 'smoke', getVersion: () => '0.0.0',
    isReady: () => true, isPackaged: false, on() {}, whenReady: () => Promise.resolve(),
    getAppMetrics: () => metrics(),
    commandLine: { appendSwitch(key, value) { calls.appendSwitch.push([key, value]); }, getSwitchValue: () => currentFeatures },
  },
  session: { defaultSession: { ...stubSession(), registerPreloadScript() {}, protocol: {} } },
  utilityProcess: { fork: (file, args, options) => Object.assign(new (require('node:events').EventEmitter)(), { file, args, options }) },
  ipcMain: { on() {}, handle() {}, removeHandler() {} },
  net: { request: () => ({ on() {}, end() {} }) },
  BrowserWindow: { getAllWindows: () => [] },
  screen: { getPrimaryDisplay: () => ({ size: { width: 1, height: 1 }, scaleFactor: 1 }), on() {} },
  desktopCapturer: { getSources: async () => [] },
  safeStorage: { isEncryptionAvailable: () => false },
  powerMonitor: { on() {} },
  protocol: { handle() {} },
  contextBridge: { exposeInMainWorld() {} },
  ipcRenderer: { send() {}, invoke: async () => {} },
  crashReporter: { start() {} },
};
function os_tmp() { return require('node:os').tmpdir(); }
let currentFeatures = '';
const stubFile = path.join(os_tmp(), `sentry-electron-smoke-electron-stub-${process.pid}.cjs`);
fs.writeFileSync(stubFile, 'module.exports = global.__sentrySmokeElectronStub;');
global.__sentrySmokeElectronStub = electronStub;
const originalResolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  return request === 'electron' ? stubFile : originalResolve.call(this, request, ...rest);
};

// ---- helpers: temporarily simulate a platform
const platformDescriptor = Object.getOwnPropertyDescriptor(process, 'platform');
function withPlatform(platform, fn) {
  Object.defineProperty(process, 'platform', { value: platform, configurable: true, writable: true });
  try {
    return fn();
  } finally {
    Object.defineProperty(process, 'platform', platformDescriptor);
  }
}

const GATE = /process\.platform === 'openharmony' \|\| process\.platform === 'ohos'/;
const PATCHED = {
  'main/integrations/electron-context.js': ['getAppMemory() {', 'Number(metric.memory?.workingSetSize) || 0'],
  'esm/main/integrations/electron-context.js': ['getAppMemory() {', 'Number(metric.memory?.workingSetSize) || 0'],
  'main/electron-normalize.js': ["if ((process.platform === 'openharmony' || process.platform === 'ohos') && typeof sesh.registerPreloadScript !== 'function') {", 'sesh.setPreloads([...existing, path]);'],
  'esm/main/electron-normalize.js': ["if ((process.platform === 'openharmony' || process.platform === 'ohos') && typeof sesh.registerPreloadScript !== 'function') {", 'sesh.setPreloads([...existing, path]);'],
  'main/integrations/renderer-anr.js': ["getSwitchValue('enable-features')", "[...features, feature].filter(Boolean).join(',')"],
  'esm/main/integrations/renderer-anr.js': ["getSwitchValue('enable-features')", "[...features, feature].filter(Boolean).join(',')"],
  'main/integrations/child-process.js': ['new Proxy(electron.utilityProcess.fork', "category: 'child-process'"],
  'esm/main/integrations/child-process.js': ['new Proxy(utilityProcess.fork', "category: 'child-process'"],
};

async function main() {
  await check('identity', () => {
    assert.equal(pkg.name, '@ohos-ports-electron/sentry-electron');
    assert.equal(pkg.version, '8.5.0-electron-oh.0');
    assert.equal(pkg.openharmony.upstream, '@sentry/electron@8.5.0');
    assert.deepEqual(pkg.dependencies, { '@sentry/browser': '11.16.0', '@sentry/conventions': '^0.34.0', '@sentry/core': '11.16.0', '@sentry/node': '11.16.0', '@sentry/server-utils': '11.16.0' });
    assert.deepEqual(pkg.peerDependencies, { '@sentry/node-native': '11.16.0' });
    assert.deepEqual(pkg.peerDependenciesMeta, { '@sentry/node-native': { optional: true } });
    assert.equal(pkg.exports['./main'].require.default, './main/index.js');
    assert.equal(pkg.exports['./native'].import.default, './esm/native/index.js');
  });

  await check('file inventory and audited guards (517 files, no native binary)', () => {
    let count = 0;
    const walk = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(full); }
        else { count += 1; assert.ok(!/\.(node|so|dylib|dll)$/.test(entry.name), `unexpected native file: ${full}`); }
      }
    };
    walk(pkgRoot);
    assert.equal(count, 517);
    for (const [rel, needles] of Object.entries(PATCHED)) {
      const text = read(rel);
      for (const needle of needles) assert.ok(text.includes(needle), `${rel} lacks ${needle}`);
      assert.ok(GATE.test(text), `${rel} lacks the widened OpenHarmony gate`);
    }
    // the version gate and the other main-process modules are upstream's
    assert.ok(read('main/sdk.js').includes("throw new Error('Sentry Electron SDK requires Electron 35 or higher');"));
    assert.ok(!GATE.test(read('main/sdk.js')) && !GATE.test(read('main/integrations/preload-injection.js')));
    assert.equal(require(path.join(pkgRoot, 'main', 'version.js')).SDK_VERSION, '8.5.0');
  });

  let MAIN;
  await check('entries outside Electron through the electron stand-in', () => {
    MAIN = require(path.join(pkgRoot, 'main', 'index.js'));
    assert.equal(typeof MAIN.init, 'function');
    assert.deepEqual(Object.keys(MAIN.IPCMode).filter((key) => isNaN(Number(key))).sort(), ['Both', 'Classic', 'Protocol']);
    assert.equal(typeof MAIN.childProcessIntegration, 'function');
    assert.equal(typeof MAIN.electronMinidumpIntegration, 'function');
    const renderer = require(path.join(pkgRoot, 'renderer', 'index.js'));
    assert.equal(typeof renderer.init, 'function');
    assert.equal(typeof renderer.eventLoopBlockIntegration, 'function');
    const utility = require(path.join(pkgRoot, 'utility', 'index.js'));
    assert.equal(typeof utility.init, 'function');
    assert.equal(typeof require(path.join(pkgRoot, 'preload', 'index.js')).hookupIpc, 'function');
    const savedWindow = globalThis.window;
    const windowStandIn = {};
    globalThis.window = windowStandIn;
    let exposed;
    electronStub.contextBridge.exposeInMainWorld = (key, value) => { exposed = { key, value }; };
    try {
      require(path.join(pkgRoot, 'preload', 'default.js'));
    } finally {
      if (savedWindow === undefined) delete globalThis.window; else globalThis.window = savedWindow;
      electronStub.contextBridge.exposeInMainWorld = () => {};
    }
    // the default preload wires the renderer-side IPC surface on load
    const surface = windowStandIn.__SENTRY_IPC__ && windowStandIn.__SENTRY_IPC__['sentry-ipc'];
    assert.ok(surface, 'default preload did not expose window.__SENTRY_IPC__["sentry-ipc"]');
    assert.deepEqual(Object.keys(surface).sort(), ['sendEnvelope', 'sendFeedback', 'sendMetric', 'sendRendererStart', 'sendScope', 'sendStatus', 'sendStructuredLog']);
    assert.ok(Object.values(surface).every((fn) => typeof fn === 'function'));
    assert.equal(exposed && exposed.key, '__SENTRY_IPC__');
    assert.throws(() => require(pkgRoot), /main and renderer processes/);
    // documented degradation: the only native component is the optional peer, which is not shipped
    let missing;
    try { require(path.join(pkgRoot, 'native', 'index.js')); } catch (error) { missing = error; }
    assert.ok(missing, '/native entry loaded although @sentry/node-native is absent');
    assert.equal(missing.code, 'MODULE_NOT_FOUND');
    assert.ok(/@sentry\/node-native/.test(missing.message), missing.message);
  });

  await check('setPreload guard: classic fallback on OpenHarmony, registerPreloadScript elsewhere', () => {
    const { setPreload } = require(path.join(pkgRoot, 'main', 'electron-normalize.js'));
    for (const platform of ['openharmony', 'ohos']) {
      calls.setPreloads.length = 0;
      let list = ['/existing.js'];
      const legacy = { getPreloads: () => list, setPreloads(next) { calls.setPreloads.push(next); list = next; } };
      withPlatform(platform, () => {
        setPreload(legacy, '/pkg/preload.js');
        setPreload(legacy, '/pkg/preload.js');
      });
      assert.deepEqual(calls.setPreloads, [['/existing.js', '/pkg/preload.js']]);
      calls.registerPreloadScript.length = 0;
      withPlatform(platform, () => setPreload({ registerPreloadScript(entry) { calls.registerPreloadScript.push(entry); } }, '/pkg/preload.js'));
      assert.deepEqual(calls.registerPreloadScript, [{ type: 'frame', filePath: '/pkg/preload.js' }]);
    }
    for (const platform of ['win32', 'darwin', 'linux']) {
      calls.registerPreloadScript.length = 0;
      calls.setPreloads.length = 0;
      withPlatform(platform, () => setPreload({ registerPreloadScript(entry) { calls.registerPreloadScript.push(entry); }, getPreloads: () => [], setPreloads() {} }, '/pkg/preload.js'));
      assert.deepEqual(calls.registerPreloadScript, [{ type: 'frame', filePath: '/pkg/preload.js' }]);
      assert.deepEqual(calls.setPreloads, []);
      // upstream behaviour kept: a session without registerPreloadScript is not patched on other platforms
      assert.throws(() => withPlatform(platform, () => setPreload({ getPreloads: () => [], setPreloads() {} }, '/pkg/preload.js')), TypeError);
    }
  });

  await check('getAppMemory guard: empty/partial app metrics on OpenHarmony, original expression elsewhere', () => {
    const { electronContextIntegration } = require(path.join(pkgRoot, 'main', 'integrations', 'electron-context.js'));
    const integration = electronContextIntegration();
    const run = (platform) => withPlatform(platform, () => integration.processEvent({ contexts: { runtime: { name: 'Node' }, app: { app_memory: 5 } } }, {}, { getOptions: () => ({ release: 'smoke@0.0.0', environment: 'test' }) }));
    for (const platform of ['openharmony', 'ohos']) {
      metrics = () => [];
      let event = run(platform);
      assert.equal(event.contexts.app.app_memory, 0);
      assert.equal(event.contexts.app.app_arch, process.arch);
      assert.equal(event.contexts.runtime.name, 'Electron');
      assert.equal(event.contexts.runtime.version, process.versions.electron);
      assert.equal(event.contexts.device.family, 'Desktop');
      assert.equal(event.contexts.chrome.version, process.versions.chrome);
      assert.equal(event.contexts.node.version, process.versions.node);
      assert.equal(event.release, 'smoke@0.0.0');
      assert.deepEqual(event.tags, { 'event.origin': 'electron', 'event.environment': 'javascript', 'event.process': 'browser' });
      metrics = () => ({});
      assert.equal(run(platform).contexts.app.app_memory, 0);
      metrics = () => [{ pid: 1, type: 'Browser', memory: {} }, { pid: 2, type: 'Tab', memory: { workingSetSize: 2 } }];
      assert.equal(run(platform).contexts.app.app_memory, 2048);
      metrics = () => { throw new Error('metrics unavailable'); };
      assert.equal(run(platform).contexts.app.app_memory, 0);
    }
    metrics = () => [{ pid: 1, memory: { workingSetSize: 2 } }];
    assert.equal(run('linux').contexts.app.app_memory, 2048);
    assert.equal(run('win32').contexts.app.app_memory, 2048);
    metrics = () => [{ pid: 1 }];
    assert.throws(() => run('linux'), TypeError);
    metrics = () => undefined;
    assert.throws(() => run('win32'), TypeError);
  });

  await check('renderer event-loop-block integration: enable-features merged on OpenHarmony, plain append elsewhere', () => {
    const { rendererEventLoopBlockIntegration } = require(path.join(pkgRoot, 'main', 'integrations', 'renderer-anr.js'));
    const feature = 'DocumentPolicyIncludeJSCallStacksInCrashReports';
    const setup = (platform) => withPlatform(platform, () => rendererEventLoopBlockIntegration().setup({ getOptions: () => ({}) }));
    for (const platform of ['openharmony', 'ohos']) {
      calls.appendSwitch.length = 0;
      currentFeatures = 'UseOzonePlatform';
      setup(platform);
      assert.deepEqual(calls.appendSwitch, [['enable-features', `UseOzonePlatform,${feature}`]]);
      calls.appendSwitch.length = 0;
      currentFeatures = `UseOzonePlatform,${feature}`;
      setup(platform);
      assert.deepEqual(calls.appendSwitch, []);
      calls.appendSwitch.length = 0;
      currentFeatures = '';
      setup(platform);
      assert.deepEqual(calls.appendSwitch, [['enable-features', feature]]);
    }
    for (const platform of ['win32', 'darwin', 'linux']) {
      calls.appendSwitch.length = 0;
      currentFeatures = 'UseOzonePlatform';
      setup(platform);
      assert.deepEqual(calls.appendSwitch, [['enable-features', feature]]);
    }
  });

  await check('child-process integration: utilityProcess.fork abnormal exit forwarded on OpenHarmony only', () => {
    const { childProcessIntegration } = require(path.join(pkgRoot, 'main', 'integrations', 'child-process.js'));
    const recorded = [];
    // the SDK hands captureMessage(message, captureContext, hint, scope) to the current client; hint.captureContext carries level/tags
    const client = {
      captureMessage(...args) { recorded.push(args); },
      getOptions: () => ({}),
      on() {},
    };
    const integration = childProcessIntegration({ events: ['abnormal-exit'], breadcrumbs: ['abnormal-exit'], logs: false });
    const crumbs = () => MAIN.getIsolationScope().getScopeData().breadcrumbs;
    const run = (platform, code) => withPlatform(platform, () => {
      const pristine = electronStub.utilityProcess.fork;
      integration.setup(client);
      const wrapped = electronStub.utilityProcess.fork;
      const child = wrapped('utility-child.cjs', ['crash'], { serviceName: 'smoke-utility' });
      MAIN.getCurrentScope().setClient(client);
      MAIN.getIsolationScope().clearBreadcrumbs();
      recorded.length = 0;
      child.emit('exit', code);
      MAIN.getCurrentScope().setClient(null);
      electronStub.utilityProcess.fork = pristine;
      return { wrapped: wrapped !== pristine, child };
    });
    for (const platform of ['openharmony', 'ohos']) {
      const { wrapped, child } = run(platform, 3);
      assert.ok(wrapped, `${platform}: utilityProcess.fork was not wrapped`);
      assert.deepEqual(child.args, ['crash']);
      assert.equal(recorded.length, 1, JSON.stringify(recorded));
      assert.equal(recorded[0][0], "'Utility' process exited with 'abnormal-exit'");
      assert.equal(recorded[0][2].captureContext.level, 'warning');
      assert.deepEqual(recorded[0][2].captureContext.tags, { 'event.process': 'Utility' });
      assert.ok(crumbs().some((crumb) => crumb.category === 'child-process' && crumb.data.exitCode === 3 && crumb.data.serviceName === 'smoke-utility'));
      const clean = run(platform, 0);
      assert.equal(recorded.length, 0, 'clean exit must not report');
      assert.equal(crumbs().length, 0);
    }
    for (const platform of ['win32', 'darwin', 'linux']) {
      const { wrapped } = run(platform, 3);
      assert.equal(wrapped, false, `${platform}: utilityProcess.fork must stay pristine`);
      assert.equal(recorded.length, 0);
    }
  });

  fs.unlinkSync(stubFile);
  Module._resolveFilename = originalResolve;
  delete global.__sentrySmokeElectronStub;
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, version: pkg.version, cases }));
}

main().catch((error) => {
  try { fs.unlinkSync(stubFile); } catch { /* ignore */ }
  console.error(error && error.stack || error);
  process.exit(1);
});
