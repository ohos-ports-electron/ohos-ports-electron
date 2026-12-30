'use strict';
// Host smoke for @ohos-ports-electron/remote. Runs after the ordinary npm install of the frozen
// candidate tgz on a Node host WITHOUT Electron (CI compatibility matrix, Node 20.18.1+).
//
// What this covers honestly:
//   - package identity, the 28-file inventory and that the 27 non-manifest files are byte-identical to the
//     published upstream @electron/remote@2.1.4 (SHA256 values taken from the locked baseline): a zero-patch
//     republish whose only changed file is package.json;
//   - the published main and renderer modules loaded in one process through a minimal `electron` stand-in
//     (ipcMain, ipcRenderer.sendSync/send/on, webContents.sendToFrame routed to each other in-process, app,
//     built-in module names, the v8_util and features bindings): initialize/isInitialized/enable and the
//     disabled-WebContents error (both Electron version branches the library selects at load time),
//     remote.require/getBuiltin/getGlobal/getCurrentWindow/getCurrentWebContents/process, member get/set/call,
//     remote constructors, value serialization (Buffer, TypedArray, Date, RegExp, NaN/Infinity, circular
//     references), renderer callbacks through the sendToFrame channel including the senderId tolerance the
//     reference adaptation verified on Electron-OH, createFunctionWithReturnValue, Promise round trips and
//     rejection ownership, the remote-* filter events, error propagation and the wrong-context listener warning;
//   - the browser-process guard of the root entry.
// What it does NOT cover: IPC between separate processes, real BrowserWindow renderers, the real Electron
// built-in modules and nativeImage; those are exercised on the device by the roster in demos/test-plan.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { EventEmitter } = require('node:events');

const TARGET = '@ohos-ports-electron/remote';
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'remote');
// resolved like any consumer whose package.json sits next to node_modules
const consumer = Module.createRequire(path.join(process.cwd(), 'smoke-consumer.cjs'));
const cases = [];

async function check(name, fn) {
  await fn();
  cases.push(name);
}

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// SHA256 of every published file of @electron/remote@2.1.4 except package.json (the only file the port rewrites)
const UPSTREAM = {
  'LICENSE': 'fc9ae4f3237a307eb111ef8f55bef41d90857e8d1500e592feb4e48639de7a82',
  'README.md': 'edae57b276469757906028c32d58ece5b6c4446bb0f88ea1a5d6f351ecac023b',
  'dist/src/common/get-electron-binding.d.ts': '21b0b17a56904738509a0101fd0dfe97e7bd1c986ba5c2e380d4d1bda5d45670',
  'dist/src/common/get-electron-binding.js': 'f857a19eec43c9f8d97736c86057064c5b71fc14f6e773d1d7b1c268598bd309',
  'dist/src/common/ipc-messages.d.ts': 'e278adbc682c37c88b489b3ad3eb8039ae1edf9b1553421adcd4520de5f28dae',
  'dist/src/common/ipc-messages.js': 'd43aa81f5bc89faa359e0f97c814ba25155591ff078fbb9bfd40f8c7c9683230',
  'dist/src/common/module-names.d.ts': '1181a797419b74fa34ac57b639b3fed6f175869db25b4d82383ac9b005d7f1b3',
  'dist/src/common/module-names.js': '0a8b49a95c3c616f46b4e723e07e60c25fb8f41844b0daaa3d239ee43d021a70',
  'dist/src/common/type-utils.d.ts': '81be03ae26ef56d671e2b8ef4d3cc613e42d6b8c5ca4febf8bad75db58815ef6',
  'dist/src/common/type-utils.js': '925ed9330d1d8cfa3584a890fe7cd322c2acc9741bdf7f5574f4a3dc5dfbd461',
  'dist/src/main/index.d.ts': 'e2980ec42765cf88150b6b965a0de3b91cb032a2d701eddaada62517d6998c44',
  'dist/src/main/index.js': 'ae4b7e86235189c9a7ee079f4a7bddf7baacbdcc7d213f853ac32bc7ddeafcde',
  'dist/src/main/objects-registry.d.ts': 'd7423bf64447903db2cae6abf096f8c53e87f00e00cfe34ff827767ba6f9006f',
  'dist/src/main/objects-registry.js': '0312d21bd8da83d0384deab4c87cf7d8f3bbfa8424cd65e07e259d3044afd8d9',
  'dist/src/main/server.d.ts': '6fa3b9be81041aa652f32234a91f1694c001617fa23abc7eda86551dc48fce1b',
  'dist/src/main/server.js': '9d8ba97944a83bac1bda58dd73cfdb5a51528551c03331def91000aef1534947',
  'dist/src/renderer/callbacks-registry.d.ts': 'a3ffe096d90143e8e23ef143414b49cc366127674b1a32a026b880933f727f99',
  'dist/src/renderer/callbacks-registry.js': '14db4469fabeed645433a21fabe124f07a7b46e115829b170e9bb16aa77d5992',
  'dist/src/renderer/index.d.ts': '801fa3473d8dc740c9efb8eeeef39b68f1fe570de3c598d79cf80bdf1758ff4d',
  'dist/src/renderer/index.js': '7e8239598f8c1767a50f39a56271ef003dd250adca7dccb78f09c3e99e6e44bc',
  'dist/src/renderer/remote.d.ts': 'a3c2494266d72afd71926c8906bceff4bb3780ca5eda182ca68ffe1ae20787ce',
  'dist/src/renderer/remote.js': '40f4313c3ee7eea64bbce9fb45400aa0aa1cf7f67ab805823c20bec0c587a082',
  'index.d.ts': '461c7274208b675846fcd7fdcbd12bb368f4d45c50f234b2dfa1a4f46c8c38c4',
  'main/index.d.ts': 'b71582d2fde1858a9a1ff246c147fbe46f4d52761c5f55888c69f88ed3e50832',
  'main/index.js': '289679196b4b9ea379488a1e810e108f697b7c7e4e4c3a303f403af35482eb87',
  'renderer/index.d.ts': '8065a4ec1e5431fe0ce933c1fd52632d57ad38be68f9d75f264bc9ab3022a3db',
  'renderer/index.js': '2d84fc7d883b14e0f88b9ab83ff28a162a8d10ccfa4f758f940184941d531b82',
};
// the library's literal user-facing messages (upstream text the port keeps)
const DISABLED_MESSAGE = '@electron/remote is disabled for this WebContents. Call require("@electron/remote/main").enable(webContents) to enable it.';
const BROWSER_GUARD_MESSAGE = '"@electron/remote" cannot be required in the browser process. Instead require("@electron/remote/main").';
const CONTEXT_ID = '1-1';
const FRAME_ID = 7;

// ---- minimal `electron` stand-in: the main-process module instance and the renderer-module instance talk in-process
const ipcMain = new EventEmitter(); // ipcMain.on(channel, handler)
const ipcRendererHandlers = new Map(); // ipcRenderer.on(channel, handler)
const sent = []; // ipcRenderer.send(channel, ...args)
let currentSender = null; // the WebContents a renderer-side sendSync is answered for
let senderIdMode = 'zero'; // senderId carried by sendToFrame deliveries: zero (upstream main process) | absent | foreign
let sendToFrameCalls = 0;
const ipcRenderer = {
  sendSync(channel, ...args) {
    const handler = ipcMain.listeners(channel)[0];
    assert.ok(handler, `no ipcMain handler for ${channel}`);
    const event = { sender: currentSender, returnValue: undefined, defaultPrevented: false, frameId: FRAME_ID };
    handler(event, ...args);
    assert.notEqual(event.returnValue, undefined, `no returnValue for ${channel}`);
    return event.returnValue;
  },
  send(channel, ...args) { sent.push([channel, ...args]); },
  on(channel, handler) {
    if (!ipcRendererHandlers.has(channel)) ipcRendererHandlers.set(channel, []);
    ipcRendererHandlers.get(channel).push(handler);
  },
};
const app = new EventEmitter();
const builtins = { app, ipcMain, ipcRenderer };
for (const name of ['autoUpdater', 'BaseWindow', 'BrowserView', 'BrowserWindow', 'clipboard', 'dialog', 'ImageView', 'nativeImage', 'shell', 'webContents']) {
  // named stand-ins: the library only reads require('electron')[moduleName]
  builtins[name] = { [name]: function () { throw new Error(`${name} is an Electron stand-in`); } }[name];
}
const electron = Object.assign(new EventEmitter(), builtins);

function makeWebContents(id) {
  const win = { id: `window-${id}`, isDestroyed: () => false };
  const contents = new EventEmitter();
  contents.id = id;
  contents.isDestroyed = () => false;
  contents.getLastWebPreferences = () => ({});
  contents.getOwnerBrowserWindow = () => win;
  win.webContents = contents;
  contents.sendToFrame = (frameId, channel, ...args) => {
    sendToFrameCalls += 1;
    assert.equal(frameId, FRAME_ID, 'sendToFrame frame id');
    const event = senderIdMode === 'absent' ? {} : { senderId: senderIdMode === 'foreign' ? 99 : 0 };
    for (const handler of ipcRendererHandlers.get(channel) || []) handler(event, ...args);
    return true;
  };
  return contents;
}

// deliver a main->renderer message to the renderer-module handlers; dispatch a renderer->main message to the main handlers
function deliver(channel, event, ...args) {
  for (const handler of ipcRendererHandlers.get(channel) || []) handler(event, ...args);
}
function dispatch(channel, sender, ...args) {
  const handler = ipcMain.listeners(channel)[0];
  assert.ok(handler, `no ipcMain handler for ${channel}`);
  const event = { sender, returnValue: undefined, defaultPrevented: false, frameId: FRAME_ID };
  handler(event, ...args);
  return event.returnValue;
}
function capture(method, fn) {
  const lines = [];
  const original = console[method];
  console[method] = (...args) => lines.push(args.map((item) => String(item)).join(' '));
  try {
    return { value: fn(), lines };
  } finally {
    console[method] = original;
  }
}
const pkgFiles = () => Object.keys(require.cache).filter((file) => file.toLowerCase().startsWith(pkgRoot.toLowerCase()));
const rendererFiles = () => pkgFiles().filter((file) => /[\\/]dist[\\/]src[\\/]renderer[\\/]|[\\/]renderer[\\/]index\.js$/.test(file));
const mainFiles = () => pkgFiles().filter((file) => /[\\/]dist[\\/]src[\\/]main[\\/]|[\\/]main[\\/]index\.js$/.test(file));
function fresh(files) {
  for (const file of files) delete require.cache[file];
}

const saved = { load: Module._load, binding: process._linkedBinding, type: process.type, contextId: process.contextId,
  versions: Object.getOwnPropertyDescriptor(process.versions, 'electron'), mainModule: process.mainModule };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const globals = ['__smokeApi', '__smokeAnswer', '__smokeEcho', '__smokeInvokeCallback', '__smokeCall', '__smokeTwice', '__smokeReject',
  '__smokeThrow', '__smokeProps', '__smokeCounter', '__smokeRegister', '__smokeFiltered'];

async function main() {
  const senderA = makeWebContents(1); // enabled by the main process
  const senderB = makeWebContents(2); // never enabled until the disabled-WebContents checks say so
  function Counter(start) { this.n = start; }
  Counter.prototype.inc = function () { this.n += 1; return this.n; };
  Object.defineProperty(Counter.prototype, 'value', { enumerable: false, configurable: true, get() { return this.n; } });
  const props = {};
  Object.defineProperty(props, 'bar', { enumerable: true, configurable: true,
    get() { throw new Error('getting error'); }, set() { throw new Error('setting error'); } });
  Object.assign(global, {
    __smokeApi: { label: 'main-api', counter: 0, add(a, b) { return a + b; }, getCounter() { return this.counter; } },
    __smokeAnswer: { answer: 42 },
    __smokeEcho: (value) => value,
    __smokeInvokeCallback(callback, payload, num) { const ret = callback(payload, num); return { retIsUndefined: ret === undefined }; },
    __smokeCall(fn) { return fn(); },
    __smokeTwice(promise) { return promise.then((value) => value * 2); },
    __smokeReject() { return Promise.reject(new Error('rejected')); },
    __smokeThrow() { throw new Error('error from main'); },
    __smokeProps: props,
    __smokeCounter: Counter,
    __smokeRegister(callback) { senderA.on('remote-handler', callback); return true; },
  });
  Module._load = function (request) {
    return request === 'electron' ? electron : saved.load.apply(this, arguments);
  };
  process._linkedBinding = (name) => {
    if (name === 'electron_common_v8_util') return { getHiddenValue: () => undefined };
    if (name === 'electron_common_features') return { isDesktopCapturerEnabled: () => false, isViewApiEnabled: () => true };
    throw new Error(`unexpected Electron binding ${name}`);
  };
  process.type = 'browser';
  process.contextId = CONTEXT_ID;
  process.versions.electron = '37.2.0'; // numeric major: the library's Electron >= 14 branch

  // ---- identity and zero-patch inventory
  await check('identity: @ohos-ports-electron/remote@2.1.4-electron-oh.0 republishes @electron/remote@2.1.4', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.name, TARGET);
    assert.equal(manifest.version, '2.1.4-electron-oh.0');
    assert.equal(manifest.main, 'renderer/index.js');
    assert.equal(manifest.types, 'index.d.ts');
    assert.deepEqual(manifest.peerDependencies, { electron: '>= 13.0.0' });
    assert.deepEqual(manifest.dependencies, undefined);
    assert.deepEqual(manifest.files, ['README.md', 'package.json', 'main', 'renderer', 'dist/src', 'index.d.ts']);
    assert.equal(manifest.openharmony.upstream, '@electron/remote@2.1.4');
    assert.equal(manifest.repository.directory, 'ports/remote/2.1.4');
  });
  await check('28-file inventory; the 27 non-manifest files are byte-identical to upstream 2.1.4', () => {
    assert.deepEqual(walk(pkgRoot).sort(), Object.keys(UPSTREAM).concat('package.json').sort());
    for (const [rel, digest] of Object.entries(UPSTREAM)) assert.equal(sha256(path.join(pkgRoot, rel)), digest, rel);
  });

  // ---- main process module (Electron >= 14 branch)
  await check('root entry refuses the browser process with the upstream message', () => {
    assert.throws(() => consumer(TARGET), (error) => error.message === BROWSER_GUARD_MESSAGE);
  });
  let remoteMain;
  await check('main: initialize / isInitialized / enable', () => {
    remoteMain = consumer(TARGET + '/main');
    assert.deepEqual(Object.keys(remoteMain).sort(), ['enable', 'initialize', 'isInitialized']);
    assert.equal(remoteMain.isInitialized(), false);
    remoteMain.initialize();
    assert.equal(remoteMain.isInitialized(), true);
    assert.throws(() => remoteMain.initialize(), (error) => error.message === '@electron/remote has already been initialized');
  });
  await check('main: the disabled-WebContents reply is the upstream exception', () => {
    const reply = dispatch('REMOTE_BROWSER_GET_GLOBAL', senderA);
    assert.equal(reply.type, 'exception');
    assert.equal(reply.value.type, 'error');
    assert.equal(reply.value.value.message, DISABLED_MESSAGE);
    assert.equal(dispatch('REMOTE_BROWSER_GET_GLOBAL', senderB).type, 'exception');
    assert.equal(remoteMain.enable(senderA), undefined);
    const enabled = dispatch('REMOTE_BROWSER_GET_GLOBAL', senderA, CONTEXT_ID, '__smokeAnswer');
    assert.equal(enabled.type, 'object'); // a plain main-process object is referenced, not copied
    assert.deepEqual(enabled.members.map((member) => member.name), ['answer']);
  });

  // ---- renderer module instance in the same process
  process.type = 'renderer';
  fresh(rendererFiles());
  const remote = consumer(TARGET);
  currentSender = senderA; // the enabled WebContents every renderer-side request below is answered for
  await check('renderer: exports, built-in names through the features binding', () => {
    for (const name of ['require', 'getBuiltin', 'getCurrentWindow', 'getCurrentWebContents', 'getGlobal', 'createFunctionWithReturnValue']) {
      assert.equal(typeof remote[name], 'function', name);
    }
    assert.equal(typeof remote.process, 'object');
    assert.equal(remote.process, remote.process);
    assert.equal(typeof remote.app, 'object');
    for (const name of ['BrowserWindow', 'clipboard', 'nativeImage', 'shell', 'ImageView']) assert.equal(typeof remote[name], 'function', name);
    assert.equal('desktopCapturer' in remote, false); // features.isDesktopCapturerEnabled() === false
  });
  await check('renderer: a WebContents the main process did not enable is refused', () => {
    currentSender = senderB;
    try {
      assert.throws(() => remote.getGlobal('__smokeAnswer'), (error) => error.message === DISABLED_MESSAGE);
    } finally {
      currentSender = senderA;
    }
  });
  await check('remote.require (both mainModule lookup paths) and remote member call', () => {
    const pathModule = remote.require('node:path');
    assert.equal(typeof pathModule.join, 'function');
    assert.equal(pathModule.join('a', 'b'), path.join('a', 'b'));
    const mainModule = process.mainModule;
    delete process.mainModule; // Electron >= 28 has no process.mainModule
    try {
      assert.equal(remote.require('node:path').basename('/a/b.txt'), 'b.txt');
    } finally {
      if (mainModule) process.mainModule = mainModule;
    }
  });
  await check('getGlobal: member read, write and method call', () => {
    const api = remote.getGlobal('__smokeApi');
    assert.equal(api.label, 'main-api');
    api.counter = 7;
    assert.equal(api.counter, 7);
    assert.equal(api.getCounter(), 7);
    assert.equal(api.add(2, 3), 5);
    assert.equal(typeof api.add, 'function');
    assert.equal(remote.getGlobal('__smokeAnswer').answer, 42);
    assert.equal(remote.getGlobal('__smokeMissing'), undefined);
  });
  await check('getBuiltin / getCurrentWindow / getCurrentWebContents identity', () => {
    assert.equal(typeof remote.getBuiltin('BrowserWindow'), 'function');
    assert.equal(remote.getBuiltin('BrowserWindow'), remote.BrowserWindow);
    assert.equal(remote.getCurrentWindow().webContents, remote.getCurrentWebContents());
    assert.equal(remote.getCurrentWindow(), remote.getCurrentWindow());
  });
  await check('value serialization: Date, RegExp, Buffer, TypedArray, NaN, Infinity, circular', () => {
    const echo = remote.getGlobal('__smokeEcho');
    const date = new Date('2020-01-02T03:04:05.000Z');
    assert.equal(echo(date).getTime(), date.getTime());
    assert.equal(echo(/ab+c/).source, 'ab+c');
    assert.equal(Buffer.isBuffer(echo(Buffer.from('remote-buf'))), true);
    assert.equal(echo(Buffer.from('remote-buf')).toString('utf8'), 'remote-buf');
    assert.deepEqual(Array.from(echo(new Uint8Array([1, 2, 3, 4]))), [1, 2, 3, 4]);
    assert.equal(Number.isNaN(echo(NaN)), true);
    assert.equal(echo(Infinity), Infinity);
    const circular = { name: 'cycle' };
    circular.self = circular;
    const echoed = echo(circular);
    assert.equal(echoed.name, 'cycle');
    assert.equal(echoed.self, null);
    assert.deepEqual(echo([1, { a: 2 }]), [1, { a: 2 }]);
  });
  await check('remote constructor and prototype accessors', () => {
    const counter = new (remote.getGlobal('__smokeCounter'))(5);
    assert.equal(counter.inc(), 6);
    assert.equal(counter.value, 6);
  });
  await check('renderer callbacks through sendToFrame: senderId 0 and absent are accepted, a foreign one is dropped', () => {
    const invoke = remote.getGlobal('__smokeInvokeCallback');
    const received = [];
    const callback = (payload, num) => { received.push([payload.tag, num]); };
    senderIdMode = 'zero';
    assert.deepEqual(invoke(callback, { tag: 'alpha' }, 42), { retIsUndefined: true });
    senderIdMode = 'absent'; // Electron-OH sends these messages without a numeric senderId (reference L064)
    assert.deepEqual(invoke(callback, { tag: 'beta' }, 1), { retIsUndefined: true });
    assert.deepEqual(received, [['alpha', 42], ['beta', 1]]);
    senderIdMode = 'foreign';
    const invoked = received.length;
    const captured = capture('error', () => invoke(callback, { tag: 'gamma' }, 0));
    assert.equal(received.length, invoked);
    assert.equal(captured.lines.length, 1);
    assert.equal(captured.lines[0], 'Message REMOTE_RENDERER_CALLBACK sent by unexpected WebContents (99)');
    senderIdMode = 'zero';
  });
  await check('createFunctionWithReturnValue does not use the renderer callback channel', () => {
    const before = sendToFrameCalls;
    const result = remote.getGlobal('__smokeCall')(remote.createFunctionWithReturnValue(Buffer.from('constant-value')));
    assert.equal(result instanceof Uint8Array, true);
    assert.equal(Buffer.from(result).toString('utf8'), 'constant-value');
    assert.equal(sendToFrameCalls, before);
  });
  await check('Promise round trip and renderer-owned rejection', async () => {
    const twice = remote.getGlobal('__smokeTwice');
    assert.equal(await twice(Promise.resolve(1234)), 2468);
    let rejection = null;
    const onUnhandled = (reason) => { rejection = reason; };
    process.on('unhandledRejection', onUnhandled);
    try {
      await assert.rejects(remote.getGlobal('__smokeReject')(), (error) => error.message === 'rejected');
      await assert.rejects(remote.getGlobal('__smokeReject')().then(() => { throw new Error('not rejected'); }, (error) => { throw error; }),
        (error) => error.message === 'rejected');
      await sleep(50);
      assert.equal(rejection, null);
    } finally {
      process.removeListener('unhandledRejection', onUnhandled);
    }
  });
  await check('remote-* filter events: custom return value and blocked access', () => {
    const onGlobal = (event, contents, globalName) => {
      if (globalName === '__smokeAnswer') { assert.equal(contents, senderA); event.returnValue = 'filtered-global'; }
    };
    const onRequire = (event) => { event.defaultPrevented = true; };
    app.on('remote-get-global', onGlobal);
    senderA.on('remote-require', onRequire);
    try {
      assert.equal(remote.getGlobal('__smokeAnswer'), 'filtered-global');
      assert.throws(() => remote.require('blocked-module'), (error) => error.message === "Blocked remote.require('blocked-module')");
    } finally {
      app.removeListener('remote-get-global', onGlobal);
      senderA.removeListener('remote-require', onRequire);
    }
    assert.equal(remote.getGlobal('__smokeAnswer').answer, 42);
    const onBuiltin = (event) => { event.defaultPrevented = true; };
    app.on('remote-get-builtin', onBuiltin);
    try {
      assert.throws(() => remote.getBuiltin('dialog'), (error) => error.message === "Blocked remote.getBuiltin('dialog')");
    } finally {
      app.removeListener('remote-get-builtin', onBuiltin);
    }
  });
  await check('errors from the main process are rethrown in the renderer', () => {
    assert.throws(() => remote.getGlobal('__smokeThrow')(), (error) => error.message.includes('Could not call remote function') && error.message.includes('error from main'));
    const proxy = remote.getGlobal('__smokeProps');
    assert.throws(() => void proxy.bar, (error) => error.message === 'getting error');
    assert.throws(() => { proxy.bar = 'test'; }, (error) => error.message === 'setting error');
  });
  await check('wrong context: the renderer reports it, the main process warns and removes stale listeners', () => {
    // a fresh renderer module instance so callback ids restart at 1
    fresh(rendererFiles());
    const remote2 = consumer(TARGET);
    assert.equal(remote2.getGlobal('__smokeRegister')(() => {}), true);
    assert.equal(senderA.listenerCount('remote-handler'), 1);
    deliver('REMOTE_RENDERER_CALLBACK', { senderId: 0 }, '9-9', 5); // meant for another context
    assert.deepEqual(sent[sent.length - 1], ['REMOTE_BROWSER_WRONG_CONTEXT_ERROR', CONTEXT_ID, '9-9', 5]);
    const warnings = capture('warn', () => dispatch('REMOTE_BROWSER_WRONG_CONTEXT_ERROR', senderA, CONTEXT_ID, CONTEXT_ID, 1));
    assert.equal(warnings.lines.length, 1);
    assert.match(warnings.lines[0], /^Attempting to call a function in a renderer window that has been closed or released\.\nFunction provided here: /);
    assert.match(warnings.lines[0], /\nRemote event names: remote-handler$/);
    assert.equal(senderA.listenerCount('remote-handler'), 0);
    deliver('REMOTE_RENDERER_RELEASE_CALLBACK', { senderId: 0 }, CONTEXT_ID, 1); // callback released in the main process
    assert.equal(senderA.listenerCount('render-view-deleted'), 1); // registered with the first remote object
    assert.equal(dispatch('REMOTE_BROWSER_CONTEXT_RELEASE', senderA, CONTEXT_ID), null);
    // the delete listener removes itself when the renderer process host goes away
    senderA.emit('render-view-deleted', {}, '1');
    assert.equal(senderA.listenerCount('render-view-deleted'), 0);
    assert.equal(dispatch('REMOTE_BROWSER_DEREFERENCE', senderA, CONTEXT_ID, 999999), undefined);
  });

  // ---- the Electron < 14 / unparseable branch (Electron-OH reports "v34.8.6-release", Number("v34") is NaN)
  await check('main: the load-time branch for an unparseable Electron version consults getLastWebPreferences', () => {
    fresh(mainFiles());
    ipcMain.removeAllListeners();
    process.versions.electron = 'v34.8.6-release';
    const remoteMain34 = consumer(TARGET + '/main');
    assert.equal(remoteMain34.isInitialized(), false);
    remoteMain34.initialize();
    assert.equal(dispatch('REMOTE_BROWSER_GET_GLOBAL', senderA).type, 'exception');
    remoteMain34.enable(senderA);
    const reply = dispatch('REMOTE_BROWSER_GET_GLOBAL', senderA, CONTEXT_ID, '__smokeAnswer');
    assert.equal(reply.type, 'object');
    assert.deepEqual(reply.members.map((member) => member.name), ['answer']);
  });
}

main().then(() => {
  for (const name of globals) delete global[name];
  for (const file of pkgFiles()) delete require.cache[file];
  Module._load = saved.load;
  process._linkedBinding = saved.binding;
  process.type = saved.type;
  if (saved.contextId === undefined) delete process.contextId; else process.contextId = saved.contextId;
  if (saved.versions) Object.defineProperty(process.versions, 'electron', saved.versions); else delete process.versions.electron;
  console.log(JSON.stringify({ package: TARGET, version: '2.1.4-electron-oh.0', status: 'passed', cases: cases.length, names: cases }));
}, (error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
