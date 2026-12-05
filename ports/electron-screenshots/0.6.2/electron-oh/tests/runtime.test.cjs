'use strict';
// Host-only contract tests with explicit mocks; never counted as device evidence.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const root = path.resolve(process.env.SOURCE_LIB_ROOT || path.join(__dirname, '../build/package/lib'));
function harness(options = {}) {
  const ipc = new EventEmitter();
  const display = { id: 7, bounds: { x: 0, y: 0, width: 100, height: 80 }, scaleFactor: 2 };
  const windows = [], views = [], writes = [], errors = [];
  let captures = 0, nativeLoads = 0, protocolCalls = 0; const nativePaths=[];
  class WC extends EventEmitter {
    sent = []; destroyed = false;
    async loadURL(url) { this.url = url; if (options.loadError) throw Error('load failed'); if (!options.noReady) queueMicrotask(() => ipc.emit('SCREENSHOTS:ready', { sender: this })); }
    send(channel, ...args) { this.sent.push([channel, ...args]); if (channel === 'SCREENSHOTS:reset' && !options.noReset) queueMicrotask(() => ipc.emit(channel, { sender: this })); }
    isDestroyed() { return this.destroyed; }
    close() { const finish=()=>{this.destroyed = true; this.emit('destroyed');}; options.asyncClose ? setTimeout(finish, 20) : finish(); }
  }
  class View { webContents = new WC(); constructor() { views.push(this); } setBounds() {} }
  class Win extends EventEmitter {
    destroyed = false; visible = false;
    constructor(opts) { super(); this.opts = opts; windows.push(this); }
    setBrowserView() {} removeBrowserView() {} setBounds() {} setAlwaysOnTop() {} blur() {} focus() {}
    setKiosk() {} blurWebView() {} unmaximize() {} setVisibleOnAllWorkspaces() {} setWindowButtonVisibility() {}
    show() { this.visible = true; this.emit('show'); } hide() { this.visible = false; }
    isDestroyed() { return this.destroyed; }
    destroy() { this.destroyed = true; this.emit('closed'); }
  }
  const image = { isEmpty: () => !!options.empty, getSize: () => options.size || { width: 200, height: 160 }, toDataURL: () => 'data:image/png;base64,REAL' };
  const electron = { BrowserView: View, BrowserWindow: Win, ipcMain: ipc,
    screen: { getCursorScreenPoint: () => ({ x: 20, y: 20 }), getDisplayNearestPoint: () => display, getAllDisplays: () => options.displays || [display] },
    desktopCapturer: { getSources: async () => { captures++; if (options.capture) return options.capture(); return [{ id: 'screen:7:0', display_id: '7', thumbnail: image }]; } },
    systemPreferences: { requestSystemPermission: async () => options.permission !== false },
    nativeImage: { createFromBitmap: () => image, createFromBuffer: b => b }, clipboard: { writeImage: () => { if (options.clipboardError) throw Error('ACL denied'); } },
    dialog: { showSaveDialog: async () => { if (options.dialogError) throw Error('picker failed'); if (options.pick) return options.pick(); return options.dialog || { canceled: false, filePath: 'file://docs/tmp/%E4%B8%AD%20%E6%96%87.png' }; } },
    protocol: { registerBufferProtocol: (_scheme, _handler, done) => { protocolCalls++; return !options.protocolError; } },
  };
  const modules = new Map();
  const fakeRequire = name => {
    if (name === 'electron') return electron;
    if (name === 'node:fs') return { existsSync: () => !options.missingAddon };
    if (name.endsWith('/screenshots_capture.node')) { nativePaths.push(name); return { capture: async id => {
      assert.equal(id, display.id); captures++;
      if (options.capture) await options.capture();
      const size=options.size || {width:200,height:160};
      return { ...size, pixels: Buffer.alloc(options.shortPixels ? 1 : size.width*size.height*4) };
    } }; }
    if (name === 'fs-extra') return { writeFile: async (p, b) => { if (options.writeError) throw Error('EACCES'); writes.push([p, b]); } };
    if (name === 'debug') return () => (...args) => errors.push(args);
    if (name === 'node-screenshots') { nativeLoads++; throw Error('no native backend'); }
    if (name.startsWith('./')) return load(path.resolve(root, name));
    return require(name);
  };
  fakeRequire.resolve = name => name;
  function load(file) {
    if (modules.has(file)) return modules.get(file).exports;
    const module = { exports: {} }; modules.set(file, module);
    vm.runInNewContext('(function(require,module,exports){' + fs.readFileSync(file, 'utf8') + '\n})', {
      __dirname: root, process: { platform: options.platform || 'openharmony' }, Buffer, URL, Response, Uint8Array, console, setTimeout, clearTimeout,
    }, { filename: file })(fakeRequire, module, module.exports);
    return module.exports;
  }
  const Screenshots = load(path.join(root, 'index.js')).default;
  return { Screenshots, ipc, electron, views, windows, writes, errors, nativePaths, captures: () => captures, nativeLoads: () => nativeLoads, protocolCalls: () => protocolCalls };
}
const settle = () => new Promise(r => setTimeout(r, 15));
const input = { bounds: { x: 0, y: 0, width: 2, height: 2 }, display: { id: 7 } };
test('OHOS uses system capture addon contract; duplicate starts share a capture; disposal releases only its own IPC', async () => {
  const h = harness(); const unrelated = () => {}; h.ipc.on('SCREENSHOTS:ok', unrelated);
  const a = new h.Screenshots(), b = new h.Screenshots(); let ac = 0, bc = 0;
  a.on('ok', e => { ac++; e.preventDefault(); }); b.on('ok', e => { bc++; e.preventDefault(); });
  await Promise.all([a.startCapture(), a.startCapture()]);
  assert.equal(h.captures(), 1); assert.equal(h.nativeLoads(), 0);
  h.ipc.emit('SCREENSHOTS:ok', { sender: a.$view.webContents }, Buffer.from('PNG'), input); await settle();
  assert.equal(ac, 1); assert.equal(bc, 0);
  await a.dispose(); await b.dispose();
  assert.deepEqual(h.ipc.listeners('SCREENSHOTS:ok'), [unrelated]);
  assert.equal(h.ipc.listenerCount('SCREENSHOTS:ready'), 0);
  assert.equal(h.ipc.listenerCount('SCREENSHOTS:reset'), 0);
  await assert.rejects(a.startCapture(), /disposed/);
});
test('capture cancellation prevents late overlay creation', async () => {
  let resolve; const h = harness({ capture: () => new Promise(r => { resolve = r; }) }); const s = new h.Screenshots();
  const pending = s.startCapture(); await settle(); await s.endCapture();
  resolve([{ id: 'screen:7:0', display_id: '7', thumbnail: { isEmpty: () => false, getSize: () => ({ width: 200, height: 160 }), toDataURL: () => 'data:image/png;base64,x' } }]);
  await pending; assert.equal(h.windows.length, 0); await s.dispose();
});
for (const [name, opts, pattern] of [
  ['permission denial', { capture: () => Promise.reject(Error('permission denied')) }, /permission denied/],
  ['permission refused', {permission:false}, /permission denied/],
  ['missing addon', {missingAddon:true}, /missing from/],
  ['truncated pixel buffer', {shortPixels:true}, /size mismatch/],
  ['capture timeout', { capture: () => new Promise(() => {}) }, /timed out/],
  ['empty image', { empty: true }, /empty image/],
  ['wrong dimensions', { size: { width: 53, height: 37 } }, /size mismatch/],
  ['wrong display in multi-monitor environment', { platform: 'linux', displays: [{}, {}], capture: async () => [{ id: 'screen:99:0', display_id: '99' }] }, /find screen source/],
  ['missing renderer ready', { noReady: true }, /timed out/],
  ['renderer load failure', { loadError: true }, /load failed/],
  ['protocol failure', { protocolError: true }, /protocol registration failed/],
]) test(name + ' rejects rather than passes or hangs', async () => {
  const h = harness(opts); const s = new h.Screenshots({ captureTimeoutMs: 30, rendererTimeoutMs: 30 });
  await assert.rejects(s.startCapture(), pattern); assert.equal(h.windows.length, 0); await s.dispose();
});
for (const [name, opts, expected] of [
  ['encoded URI', {}, true], ['cancel', { dialog: { canceled: true } }, false],
  ['filesystem failure', { writeError: true }, false], ['picker failure', { dialogError: true }, false],
  ['malformed URI', { dialog: { canceled: false, filePath: 'file://docs/tmp/%ZZ.png' } }, false],
  ['foreign authority', { dialog: { canceled: false, filePath: 'file://docs-evil/tmp/x.png' } }, false],
]) test('save ' + name + ' returns one truthful receipt', async () => {
  const h = harness(opts); const s = new h.Screenshots(); await s.startCapture(); const receipts = [];
  s.on('afterSave', (_e, b, d, ok) => receipts.push({ b, d, ok }));
  h.ipc.emit('SCREENSHOTS:save', { sender: s.$view.webContents }, Buffer.from('PNG'), input); await settle();
  assert.equal(receipts.length, 1); assert.equal(receipts[0].ok, expected);
  if (expected) assert.equal(h.writes[0][0], '/tmp/中 文.png'); else assert.equal(h.writes.length, 0);
  await s.dispose();
});
test('clipboard failure is observable while ok buffer survives and session ends', async () => {
  const h = harness({ clipboardError: true }); const s = new h.Screenshots(); await s.startCapture();
  let ok = 0, failed = 0; s.on('ok', () => ok++); s.on('clipboardError', () => failed++);
  h.ipc.emit('SCREENSHOTS:ok', { sender: s.$view.webContents }, Buffer.from('PNG'), input); await settle();
  assert.equal(ok, 1); assert.equal(failed, 1); assert.equal(s.$win, null); await s.dispose();
});
test('original desktop platform still tries native backend and falls back', async () => {
  // Dynamic import cannot be intercepted by this VM: a rejection still exercises the fallback.
  const h = harness({ platform: 'darwin' }); const s = new h.Screenshots(); await s.startCapture();
  assert.equal(h.captures(), 1); assert.match(s.$view.webContents.url, /^file:/); assert.equal(h.protocolCalls(), 0); await s.dispose();
});

test('closing the window during the picker yields a false receipt and does not write', async () => {
  let resolve;const h=harness({pick:()=>new Promise(r=>{resolve=r;})});const s=new h.Screenshots();await s.startCapture();
  const receipts=[];s.on('afterSave',(_e,_b,_d,ok)=>receipts.push(ok));
  h.ipc.emit('SCREENSHOTS:save',{sender:s.$view.webContents},Buffer.from('PNG'),input);await settle();
  await s.endCapture();resolve({canceled:false,filePath:'file://docs/tmp/x.png'});await settle();
  assert.deepEqual(receipts,[false]);assert.equal(h.writes.length,0);await s.dispose();
});
test('a reset timeout removes its temporary listener', async()=>{
  const h=harness({noReset:true});const s=new h.Screenshots();await s.startCapture();
  assert.equal(h.ipc.listenerCount('SCREENSHOTS:reset'),0);await s.dispose();
});

test('save picker keeps its parent alive and preserves the editor on cancel', async()=>{
  let resolve; const h=harness({pick:()=>new Promise(r=>{resolve=r;})}); const s=new h.Screenshots(); await s.startCapture();
  const win=s.$win; h.ipc.emit('SCREENSHOTS:save',{sender:s.$view.webContents},Buffer.from('PNG'),input); await settle();
  assert.equal(win.isDestroyed(),false); assert.equal(win.visible,true);
  resolve({canceled:true}); await settle(); assert.equal(s.$win,win); assert.equal(win.visible,true); await s.dispose();
});

test('dispose waits for asynchronous renderer destruction', async()=>{
 const h=harness({asyncClose:true});const s=new h.Screenshots();await s.startCapture();
 await s.dispose();assert.equal(s.$view.webContents.isDestroyed(),true);assert.equal(s.$view.webContents.listenerCount('destroyed'),0);
});

test('dispose synchronously drains in-flight reset listeners without removing another owner', async () => {
  const h=harness({noReset:true});const s=new h.Screenshots();await s.startCapture();
  const unrelated=()=>{};h.ipc.on('SCREENSHOTS:reset',unrelated);
  const pending=s.endCapture();assert.equal(h.ipc.listenerCount('SCREENSHOTS:reset'),2);
  await s.dispose();assert.deepEqual(h.ipc.listeners('SCREENSHOTS:reset'),[unrelated]);await pending;
});

for (const platform of ['ohos', 'openharmony']) {
  test(`${platform} uses the OHOS native backend and nontransparent overlay`, async () => {
    const h=harness({platform});const s=new h.Screenshots();await s.startCapture();
    assert.equal(h.nativeLoads(),0,'must not probe node-screenshots');
    assert.equal(h.windows[0].opts.transparent,false);
    assert.equal(h.windows[0].opts.kiosk,false);
    await s.dispose();
  });
}

test('OHOS loads the executable signed HAP native path before a resfile copy', async () => {
 const h=harness();const s=new h.Screenshots();await s.startCapture();
 assert(h.nativePaths[0].startsWith('/data/storage/el1/bundle/'));
 await s.dispose();
});
