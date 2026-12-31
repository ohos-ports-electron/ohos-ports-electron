'use strict';
// Host smoke for @ohos-ports-electron/base64-img. Runs after the ordinary npm install of the
// frozen candidate tgz on a Node host (CI compatibility matrix, Node 20.18.1+).
//
// What this covers: package identity, the 7-file inventory (zero functional patch: base64-img.js,
// Gruntfile.js, test/index.js, test/img/demo.png, test/img/car.svg and README.md are upstream
// base64-img@1.0.4 bytes; package.json is rewritten metadata), runtime dependency resolution, and
// the nine host scenarios mirrored from the device suite in demos/test-plan.json: PNG to data URI
// sync/async (CASE-01), extension-to-MIME mapping (CASE-02), missing file ENOENT (CASE-03),
// PNG/SVG data URI roundtrip to file (CASE-04), nested directory creation and MIME-to-extension
// mapping (CASE-05), invalid data URI rejection (CASE-06), destination path blocked by a regular
// file (CASE-07), requestBase64 against a controlled 127.0.0.1 HTTP server (CASE-08) and
// connection-refused error propagation (CASE-09).
// What it does NOT cover: the OpenHarmony device runtimes themselves; those runs are summarized in
// electron-oh/release-evidence.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');

const TARGET = '@ohos-ports-electron/base64-img';
const VERSION = '1.0.4-electron-oh.0';
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'base64-img');
const consumer = Module.createRequire(path.join(process.cwd(), 'smoke-consumer.cjs'));
const base64Img = consumer(TARGET);
const cases = [];

// SHA256 of every published file of the frozen candidate.
const INVENTORY = {
  'base64-img.js': '1a680fdb1dac208847078939f798021961519459f3269606f55c773920815dcc',
  'Gruntfile.js': 'edca45423dc0836e37ac836e12b2cc8c63ee62398bca1f6bfc5908a9869f6dfb',
  'test/index.js': '4162dbb9e1aafe1117ba231fdce773f88d3f481554a719cca9410a0e7fb43b71',
  'package.json': 'ce85c35bc5c89199176bac93a6aa78b044f94ea9775f1902ff304bbc1eff1687',
  'README.md': '879dd45f8c3919a493c45a272986c89aeea25536c32777f9008340ff63ef4fd8',
  'test/img/demo.png': '5337489f1993da5724be4c11666c0af1c344b974b3dd23dd9643627b19976d68',
  'test/img/car.svg': '505e1bd412cb39c77df715187ce62865aa79428b83a75d7a09cee8c21358c142',
};

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'base64-img-smoke-'));
const DEMO = path.join(pkgRoot, 'test', 'img', 'demo.png');
const SVG = path.join(pkgRoot, 'test', 'img', 'car.svg');
const DEMO_BYTES = fs.readFileSync(DEMO);
const SVG_BYTES = fs.readFileSync(SVG);
const DEMO_URI = 'data:image/png;base64,' + DEMO_BYTES.toString('base64');
const SVG_URI = 'data:image/svg+xml;base64,' + SVG_BYTES.toString('base64');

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
function check(name, fn) {
  fn();
  cases.push(name);
}
async function checkAsync(name, fn) {
  await fn();
  cases.push(name);
}
function callBase64(file) {
  return new Promise((resolve, reject) => {
    base64Img.base64(file, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
  });
}
function callImg(data, dest, name) {
  return new Promise((resolve, reject) => {
    base64Img.img(data, dest, name, (err, filepath) => {
      if (err) reject(err);
      else resolve(filepath);
    });
  });
}
function callImgExpectError(data, dest, name) {
  return new Promise((resolve) => {
    base64Img.img(data, dest, name, (err, filepath) => resolve({ err, filepath }));
  });
}
function callRequest(url) {
  return new Promise((resolve) => {
    base64Img.requestBase64(url, (err, res, data) => resolve({ err, res, data }));
  });
}
function closeServer(server) {
  return new Promise((resolve) => server.close(() => resolve()));
}

async function main() {
  check('identity: @ohos-ports-electron/base64-img@1.0.4-electron-oh.0 republishes base64-img@1.0.4', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
    assert.equal(manifest.name, TARGET);
    assert.equal(manifest.version, VERSION);
    assert.equal(manifest.license, 'ISC');
    assert.equal(manifest.main, 'base64-img.js');
    assert.equal(manifest.author, 'douzi <liaowei08@gmail.com>');
    assert.deepEqual(manifest.dependencies, { 'ajax-request': '^1.2.0', 'file-system': '^2.1.0' });
    assert.deepEqual(manifest.repository, {
      type: 'git',
      url: 'git+https://github.com/ohos-ports-electron/ohos-ports-electron.git',
      directory: 'ports/base64-img/1.0.4',
    });
    for (const name of ['base64', 'base64Sync', 'requestBase64', 'img', 'imgSync']) {
      assert.equal(typeof base64Img[name], 'function', name);
    }
    assert.equal(base64Img.base64Sync(DEMO), DEMO_URI);
  });

  check('7-file inventory matches the frozen candidate; non-manifest files are upstream 1.0.4 bytes', () => {
    assert.deepEqual(walk(pkgRoot).sort(), Object.keys(INVENTORY).sort());
    for (const [rel, digest] of Object.entries(INVENTORY)) assert.equal(sha256(path.join(pkgRoot, rel)), digest, rel);
  });

  check('runtime dependencies resolve under the declared ranges (ajax-request, file-system, file-match, utils-extend)', () => {
    const expected = {
      'ajax-request': '1.2.3',
      'file-system': '2.2.2',
      'file-match': '1.0.2',
      'utils-extend': '1.0.8',
    };
    for (const [name, version] of Object.entries(expected)) {
      const resolved = consumer.resolve(`${name}/package.json`, { paths: [pkgRoot] });
      const manifest = JSON.parse(fs.readFileSync(resolved, 'utf8'));
      assert.equal(manifest.version, version, name);
    }
  });

  await checkAsync('CASE-01 PNG to data URI via base64Sync and base64 async; payload decodes to exact bytes', async () => {
    const syncData = base64Img.base64Sync(DEMO);
    assert.equal(syncData, DEMO_URI);
    assert.deepEqual(Buffer.from(syncData.split(',')[1], 'base64'), DEMO_BYTES);
    const asyncData = await callBase64(DEMO);
    assert.equal(asyncData, DEMO_URI);
    assert.deepEqual(Buffer.from(asyncData.split(',')[1], 'base64'), DEMO_BYTES);
  });

  await checkAsync('CASE-02 extension-to-MIME mapping for no extension/default png, .png, .jpg and .svg in sync and async calls', async () => {
    const dir = freshDir('case-02');
    const bytes = Buffer.from([137, 80, 78, 71, 1, 2, 3, 4, 250, 0, 10]);
    const noExt = path.join(dir, 'noext');
    const png = path.join(dir, 'image.png');
    const jpg = path.join(dir, 'image.jpg');
    const svg = path.join(dir, 'image.svg');
    for (const file of [noExt, png, jpg, svg]) fs.writeFileSync(file, bytes);
    assert.equal(base64Img.base64Sync(noExt), 'data:image/png;base64,' + bytes.toString('base64'));
    assert.equal(base64Img.base64Sync(png), 'data:image/png;base64,' + bytes.toString('base64'));
    assert.equal(base64Img.base64Sync(jpg), 'data:image/jpg;base64,' + bytes.toString('base64'));
    assert.equal(base64Img.base64Sync(svg), 'data:image/svg+xml;base64,' + bytes.toString('base64'));
    assert.equal(await callBase64(noExt), 'data:image/png;base64,' + bytes.toString('base64'));
    assert.equal(await callBase64(png), 'data:image/png;base64,' + bytes.toString('base64'));
    assert.equal(await callBase64(jpg), 'data:image/jpg;base64,' + bytes.toString('base64'));
    assert.equal(await callBase64(svg), 'data:image/svg+xml;base64,' + bytes.toString('base64'));
    assert.equal(base64Img.base64Sync(path.join(pkgRoot, 'test', 'img', 'car.svg')), SVG_URI);
  });

  await checkAsync('CASE-03 missing file returns ENOENT through async callback and throws ENOENT in base64Sync', async () => {
    const missing = path.join(ROOT, 'missing', 'absent.png');
    assert.throws(() => base64Img.base64Sync(missing), (error) => error && error.code === 'ENOENT');
    const result = await new Promise((resolve) => {
      base64Img.base64(missing, (err, data) => resolve({ err, data }));
    });
    assert.ok(result.err, 'async callback must receive an error');
    assert.equal(result.err.code, 'ENOENT');
    assert.equal(result.data, undefined);
  });

  await checkAsync('CASE-04 PNG/SVG data URI roundtrip via img/imgSync writes identical bytes and re-encodes to the same URI', async () => {
    const dir = freshDir('case-04');
    const pngSyncPath = base64Img.imgSync(DEMO_URI, dir, 'sync-png');
    assert.equal(pngSyncPath, path.join(dir, 'sync-png.png'));
    assert.deepEqual(fs.readFileSync(pngSyncPath), DEMO_BYTES);
    assert.equal(base64Img.base64Sync(pngSyncPath), DEMO_URI);

    const pngAsyncPath = await callImg(DEMO_URI, dir, 'async-png');
    assert.equal(pngAsyncPath, path.join(dir, 'async-png.png'));
    assert.deepEqual(fs.readFileSync(pngAsyncPath), DEMO_BYTES);

    const svgSyncPath = base64Img.imgSync(SVG_URI, dir, 'sync-svg');
    assert.equal(svgSyncPath, path.join(dir, 'sync-svg.svg'));
    assert.deepEqual(fs.readFileSync(svgSyncPath), SVG_BYTES);
    assert.equal(base64Img.base64Sync(svgSyncPath), SVG_URI);

    const svgAsyncPath = await callImg(SVG_URI, dir, 'async-svg');
    assert.equal(svgAsyncPath, path.join(dir, 'async-svg.svg'));
    assert.deepEqual(fs.readFileSync(svgAsyncPath), SVG_BYTES);
  });

  await checkAsync('CASE-05 nested directory creation with MIME mapping jpeg->jpg and svg+xml->svg in sync and async writes', async () => {
    const base = freshDir('case-05');
    const nestedSync = path.join(base, 'deep', 'sync', 'out');
    const jpegURI = DEMO_URI.replace('image/png', 'image/jpeg');
    const jpgPath = base64Img.imgSync(jpegURI, nestedSync, 'photo');
    assert.equal(jpgPath, path.join(nestedSync, 'photo.jpg'));
    assert.ok(fs.statSync(nestedSync).isDirectory());
    assert.deepEqual(fs.readFileSync(jpgPath), DEMO_BYTES);

    const nestedAsync = path.join(base, 'deep', 'async', 'out');
    const svgPath = await callImg(SVG_URI, nestedAsync, 'vector');
    assert.equal(svgPath, path.join(nestedAsync, 'vector.svg'));
    assert.deepEqual(fs.readFileSync(svgPath), SVG_BYTES);

    const nestedDefault = path.join(base, 'deep', 'default', 'out');
    const pngPath = await callImg(DEMO_URI, nestedDefault, 'plain');
    assert.equal(pngPath, path.join(nestedDefault, 'plain.png'));
    assert.deepEqual(fs.readFileSync(pngPath), DEMO_BYTES);
  });

  await checkAsync('CASE-06 invalid data URI rejection: img/imgSync throw image base64 data error, callback not invoked, no output', async () => {
    const dir = freshDir('case-06');
    for (const bad of ['data:', 'data:image/png;base64,']) {
      assert.throws(() => base64Img.imgSync(bad, dir, 'bad-sync'), { message: 'image base64 data error' });
      let called = false;
      assert.throws(() => {
        base64Img.img(bad, dir, 'bad-async', () => { called = true; });
      }, { message: 'image base64 data error' });
      assert.equal(called, false, 'callback must not be invoked for invalid data');
    }
    assert.deepEqual(fs.readdirSync(dir), []);
  });

  await checkAsync('CASE-07 destination path blocked by a regular file fails with ENOENT/ENOTDIR for async img and imgSync without corrupting the file', async () => {
    const dir = freshDir('case-07');
    const blocked = path.join(dir, 'blocked');
    fs.writeFileSync(blocked, 'do-not-touch', 'utf8');
    assert.throws(() => base64Img.imgSync(DEMO_URI, blocked, 'x'), (error) => ['ENOENT', 'ENOTDIR'].includes(error && error.code));
    assert.equal(fs.readFileSync(blocked, 'utf8'), 'do-not-touch');
    const asyncResult = await callImgExpectError(DEMO_URI, blocked, 'x');
    assert.ok(asyncResult.err, 'async img must fail when destination parent is a file');
    assert.ok(['ENOENT', 'ENOTDIR'].includes(asyncResult.err.code), String(asyncResult.err.code));
    assert.equal(fs.readFileSync(blocked, 'utf8'), 'do-not-touch');
    assert.ok(fs.statSync(blocked).isFile());
  });

  await checkAsync('CASE-08 requestBase64 fetches PNG/SVG from a controlled 127.0.0.1 HTTP server and returns Content-Type data URIs', async () => {
    const server = http.createServer((req, res) => {
      if (req.url === '/demo.png') {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': DEMO_BYTES.length });
        res.end(DEMO_BYTES);
      } else if (req.url === '/car.svg') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Content-Length': SVG_BYTES.length });
        res.end(SVG_BYTES);
      } else {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('not found');
      }
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    try {
      const png = await callRequest(`http://127.0.0.1:${port}/demo.png`);
      assert.equal(png.err, null);
      assert.equal(png.res.statusCode, 200);
      assert.equal(png.data, DEMO_URI);
      assert.deepEqual(Buffer.from(png.data.split(',')[1], 'base64'), DEMO_BYTES);
      const svg = await callRequest(`http://127.0.0.1:${port}/car.svg`);
      assert.equal(svg.err, null);
      assert.equal(svg.res.statusCode, 200);
      assert.equal(svg.data, SVG_URI);
      assert.deepEqual(Buffer.from(svg.data.split(',')[1], 'base64'), SVG_BYTES);
    } finally {
      await closeServer(server);
    }
  });

  await checkAsync('CASE-09 requestBase64 to a refused local port returns ECONNREFUSED with undefined res/data and keeps the process alive', async () => {
    const probe = http.createServer();
    await new Promise((resolve) => probe.listen(0, '127.0.0.1', resolve));
    const port = probe.address().port;
    await closeServer(probe);
    const result = await callRequest(`http://127.0.0.1:${port}/demo.png`);
    assert.ok(result.err, 'request must fail');
    assert.equal(result.err.code, 'ECONNREFUSED');
    assert.equal(result.res, undefined);
    assert.equal(result.data, undefined);
    assert.equal(base64Img.base64Sync(DEMO), DEMO_URI);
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
