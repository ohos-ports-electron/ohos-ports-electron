'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { Writable } = require('node:stream');

const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'qrcode');
const pkg = require(path.join(pkgRoot, 'package.json'));
const QRCode = require(pkgRoot);
const PNG = require(require.resolve('pngjs', { paths: [pkgRoot] })).PNG;
const toSJIS = require(path.join(pkgRoot, 'helper', 'to-sjis.js'));

const SIGNATURE = '89504e470d0a1a0a';
const IEND = '49454e44ae426082';
const DATA_URL = 'data:image/png;base64,';
const cases = [];

function check (name, fn) {
  fn();
  cases.push(name);
}

function readPng (buffer) {
  assert.equal(buffer.subarray(0, 8).toString('hex'), SIGNATURE);
  assert.equal(buffer.subarray(-8).toString('hex'), IEND);
  const image = PNG.sync.read(buffer);
  assert.equal(image.width, buffer.readUInt32BE(16));
  assert.equal(image.height, buffer.readUInt32BE(20));
  return image;
}

function samePixels (a, b) {
  assert.equal(a.width, b.width);
  assert.equal(a.height, b.height);
  assert.deepEqual(Buffer.from(a.data), Buffer.from(b.data));
}

function throwsWith (fn, needle) {
  assert.throws(fn, error => typeof error.message === 'string' && error.message.includes(needle));
}

function runCli (bin, args, input) {
  const options = input === undefined
    ? { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60000 }
    : { encoding: 'utf8', input, timeout: 60000 };
  const result = spawnSync(process.execPath, [bin].concat(args), options);
  assert.equal(result.error, undefined);
  return { status: result.status, stdout: result.stdout || '', stderr: result.stderr || '' };
}

async function main () {
  check('identity', () => {
    assert.equal(pkg.name, '@ohos-ports-electron/qrcode');
    assert.equal(pkg.version, '1.5.4-electron-oh.0');
    assert.equal(typeof QRCode.create, 'function');
  });

  check('create', () => {
    const symbol = QRCode.create('hello');
    assert.equal(symbol.version, 1);
    assert.equal(symbol.modules.size, 21);
    assert.ok(symbol.modules.data instanceof Uint8Array);
    assert.equal(symbol.modules.data.length, 441);
    assert.ok(symbol.modules.data.every(value => value === 0 || value === 1));
    assert.deepEqual(symbol.segments.map(segment => [segment.mode.id, segment.getLength()]), [['Byte', 5]]);
    assert.equal(symbol.errorCorrectionLevel.bit, 0);
    assert.ok(Number.isInteger(symbol.maskPattern) && symbol.maskPattern >= 0 && symbol.maskPattern <= 7);
  });

  check('segments, version, error correction, mask', () => {
    const mixed = QRCode.create('ABCDE12345678?A1A');
    assert.deepEqual(mixed.segments.map(segment => [segment.mode.id, segment.getLength()]), [['Alphanumeric', 5], ['Numeric', 8], ['Byte', 4]]);
    const manual = QRCode.create([{ data: 'ABCDEFG', mode: 'alphanumeric' }, { data: '0123456', mode: 'numeric' }]);
    assert.deepEqual(manual.segments.map(segment => [segment.mode.id, segment.getLength()]), [['Alphanumeric', 7], ['Numeric', 7]]);
    const bytes = QRCode.create([{ data: new Uint8ClampedArray([1, 2, 3, 4, 5]), mode: 'byte' }]);
    assert.deepEqual(bytes.segments.map(segment => [segment.mode.id, segment.getLength()]), [['Byte', 5]]);
    assert.equal(QRCode.create('sample text', { version: 2 }).modules.size, 25);
    const bits = {};
    for (const level of ['L', 'M', 'Q', 'H']) bits[level] = QRCode.create('x', { errorCorrectionLevel: level }).errorCorrectionLevel.bit;
    assert.deepEqual(bits, { L: 1, M: 0, Q: 3, H: 2 });
    assert.equal(QRCode.create('x', { maskPattern: 3 }).maskPattern, 3);
    assert.notDeepEqual(Buffer.from(QRCode.create('x', { maskPattern: 3 }).modules.data), Buffer.from(QRCode.create('x', { maskPattern: 0 }).modules.data));
  });

  const png = await QRCode.toBuffer('hello', { errorCorrectionLevel: 'L' });
  const decoded = readPng(png);
  check('toBuffer PNG', () => {
    assert.ok(Buffer.isBuffer(png));
    assert.deepEqual([decoded.width, decoded.height], [116, 116]);
    assert.deepEqual([png[24], png[25]], [8, 6]);
  });

  const geometry = {};
  for (const [name, options] of [['default', {}], ['margin0', { margin: 0 }], ['scale1margin1', { scale: 1, margin: 1 }], ['width200', { width: 200, margin: 0 }], ['width20', { width: 20 }]]) {
    const out = await QRCode.toBuffer('x', options);
    geometry[name] = [out.readUInt32BE(16), out.readUInt32BE(20)];
  }
  const darkImage = PNG.sync.read(await QRCode.toBuffer('x', { margin: 0, color: { dark: '#00F' } }));
  const lightImage = PNG.sync.read(await QRCode.toBuffer('x', { color: { light: '#FFFFFF00' } }));
  check('PNG geometry and colors', () => {
    assert.deepEqual(geometry, { default: [116, 116], margin0: [84, 84], scale1margin1: [23, 23], width200: [200, 200], width20: [116, 116] });
    assert.deepEqual(Array.from(darkImage.data.subarray(0, 4)), [0, 0, 255, 255]);
    assert.deepEqual(Array.from(lightImage.data.subarray(0, 4)), [255, 255, 255, 0]);
  });

  const svg = await QRCode.toString('hello', { type: 'svg' });
  const utf8 = await QRCode.toString('hello');
  const terminal = await QRCode.toString('hello', { type: 'terminal' });
  check('toString svg', () => {
    assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
    assert.ok(svg.includes('viewBox="0 0 29 29"'));
    assert.ok(svg.includes('shape-rendering="crispEdges"'));
    assert.ok(svg.endsWith('</svg>\n'));
  });
  check('toString utf8', () => {
    const lines = utf8.split('\n');
    assert.equal(lines.length, 15);
    assert.ok(lines.every(line => line.length === 29));
    assert.ok(!/[^\s\u2580\u2584\u2588]/.test(utf8));
  });
  check('toString terminal', () => {
    assert.equal(terminal.match(/\n/g).length, 23);
    assert.ok(terminal.includes('\x1b[47m') && terminal.includes('\x1b[40m'));
  });

  const url = await QRCode.toDataURL('hello', { errorCorrectionLevel: 'L', type: 'image/png' });
  const jpegFallback = await QRCode.toDataURL('x', { type: 'image/jpeg' });
  check('toDataURL', () => {
    assert.ok(url.startsWith(DATA_URL));
    const base64 = url.slice(DATA_URL.length);
    assert.equal(base64.length % 4, 0);
    samePixels(PNG.sync.read(Buffer.from(base64, 'base64')), decoded);
    assert.ok(jpegFallback.startsWith(DATA_URL));
  });

  const callback = await new Promise(resolve => QRCode.toBuffer('hello', { errorCorrectionLevel: 'L' }, (error, data) => resolve([error, data])));
  check('callback form', () => {
    assert.ok(callback[0] == null);
    assert.ok(Buffer.isBuffer(callback[1]));
    samePixels(PNG.sync.read(callback[1]), decoded);
  });

  const chunks = [];
  const sink = new Writable({ write (chunk, encoding, done) { chunks.push(chunk); done() } });
  const finished = new Promise((resolve, reject) => { sink.on('finish', resolve); sink.on('error', reject); });
  QRCode.toFileStream(sink, 'hello', { errorCorrectionLevel: 'L' });
  await finished;
  const streamed = readPng(Buffer.concat(chunks));
  const failing = new Writable({ write (chunk, encoding, done) { done(new Error('disk full')) } });
  const failure = await new Promise(resolve => {
    const timer = setTimeout(() => resolve('no error event within 3 seconds'), 3000);
    failing.on('error', error => { clearTimeout(timer); resolve(error.message); });
    QRCode.toFileStream(failing, 'hello');
  });
  check('toFileStream', () => {
    samePixels(streamed, decoded);
    assert.equal(failure, 'disk full');
  });

  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'qrcode-smoke-'));
  const pngPath = path.join(work, 'a.png');
  const svgPath = path.join(work, 'a.svg');
  const txtPath = path.join(work, 'a.txt');
  await QRCode.toFile(pngPath, 'hello', { errorCorrectionLevel: 'L' });
  await QRCode.toFile(svgPath, 'hello');
  await QRCode.toFile(txtPath, 'hello');
  const rejection = await QRCode.toFile(path.join(work, 'nodir', 'a.png'), 'hello').then(() => 'resolved', error => error.code || error.message);
  const svgFile = fs.readFileSync(svgPath, 'utf8');
  const txtFile = fs.readFileSync(txtPath, 'utf8');
  const filePng = readPng(fs.readFileSync(pngPath));
  fs.rmSync(work, { recursive: true, force: true });
  check('toFile', () => {
    samePixels(filePng, decoded);
    assert.ok(svgFile.startsWith('<?xml version="1.0" encoding="utf-8"?>'));
    assert.ok(svgFile.endsWith('</svg>\n'));
    assert.equal(txtFile, utf8);
    assert.notEqual(rejection, 'resolved');
  });

  const calls = { clearRect: 0, createImageData: [], putImageData: 0 };
  const canvas = {
    width: 0,
    height: 0,
    style: {},
    imageData: null,
    getContext (kind) {
      if (kind !== '2d') return null;
      return {
        clearRect () { calls.clearRect++ },
        createImageData (width, height) {
          calls.createImageData.push([width, height]);
          return { width, height, data: new Uint8ClampedArray(width * height * 4) };
        },
        putImageData (image) {
          calls.putImageData++;
          canvas.imageData = image;
        }
      };
    }
  };
  const returned = await QRCode.toCanvas(canvas, 'hello', { margin: 0, scale: 1 });
  const contractPng = readPng(await QRCode.toBuffer('hello', { margin: 0, scale: 1 }));
  const noCanvas = await QRCode.toCanvas('hello').then(() => 'resolved', error => error.message);
  check('toCanvas contract', () => {
    assert.equal(returned, canvas);
    assert.deepEqual([canvas.width, canvas.height], [21, 21]);
    assert.deepEqual([canvas.style.width, canvas.style.height], ['21px', '21px']);
    assert.ok(calls.clearRect >= 1);
    assert.deepEqual(calls.createImageData, [[21, 21]]);
    assert.equal(calls.putImageData, 1);
    samePixels({ width: canvas.imageData.width, height: canvas.imageData.height, data: canvas.imageData.data }, contractPng);
    assert.equal(noCanvas, 'You need to specify a canvas element');
  });

  check('error contract', () => {
    throwsWith(() => QRCode.create(), 'No input text');
    throwsWith(() => QRCode.create(''), 'No input text');
    throwsWith(() => QRCode.create(123), 'Invalid data');
    throwsWith(() => QRCode.create(Array(9000).join('a')), 'The amount of data is too big to be stored in a QR Code');
    throwsWith(() => QRCode.create([{ data: 'abcdef', mode: 'numeric' }]), 'cannot be encoded with mode');
    throwsWith(() => QRCode.create('x', { toSJISFunc: 'not-a-function' }), '"toSJISFunc" is not a valid function.');
    throwsWith(() => QRCode.toString(), 'String required as first argument');
    throwsWith(() => QRCode.toFile('some text', () => {}), 'Invalid argument');
    throwsWith(() => QRCode.toFileStream(new Writable({ write (chunk, encoding, done) { done() } })), 'Too few arguments provided');
  });

  check('kanji helper', () => {
    assert.equal(toSJIS('\u6f22'), 0x8abf);
    assert.equal(toSJIS('\u3042'), 0x82a0);
    assert.equal(toSJIS('A'), undefined);
    const kanji = QRCode.create('\u6f22\u5b57', { toSJISFunc: toSJIS });
    assert.deepEqual(kanji.segments.map(segment => [segment.mode.id, segment.getLength(), segment.getBitsLength()]), [['Kanji', 2, 26]]);
  });

  const bin = path.join(pkgRoot, 'bin', 'qrcode');
  const cliDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qrcode-smoke-cli-'));
  const cliPng = path.join(cliDir, 'out.png');
  const redPng = path.join(cliDir, 'red.png');
  const cliSvg = path.join(cliDir, 'out.svg');
  const pipedPng = path.join(cliDir, 'stdin.png');
  const version = runCli(bin, ['--version']);
  const printed = runCli(bin, ['hello']);
  const saved = runCli(bin, ['-o', cliPng, 'hello']);
  const red = runCli(bin, ['-d', 'F00', '-q', '0', '-s', '1', '-o', redPng, 'hello']);
  const svgRun = runCli(bin, ['-o', cliSvg, '-t', 'svg', 'hello']);
  const piped = runCli(bin, ['-o', pipedPng], 'from-stdin\n');
  const noArgs = runCli(bin, []);
  const conflict = runCli(bin, ['-w', '200', '-s', '4', 'hello']);
  const implies = runCli(bin, ['-t', 'png', 'hello']);
  const failed = runCli(bin, ['-o', path.join(cliDir, 'nodir', 'x.png'), 'hello']);
  const cliFiles = {
    png: fs.existsSync(cliPng) ? fs.readFileSync(cliPng) : null,
    red: fs.existsSync(redPng) ? fs.readFileSync(redPng) : null,
    svg: fs.existsSync(cliSvg) ? fs.readFileSync(cliSvg, 'utf8') : null,
    piped: fs.existsSync(pipedPng) ? fs.readFileSync(pipedPng) : null
  };
  fs.rmSync(cliDir, { recursive: true, force: true });
  const helloDefault = readPng(await QRCode.toBuffer('hello'));
  const withNewline = readPng(await QRCode.toBuffer('from-stdin\n'));
  const withoutNewline = readPng(await QRCode.toBuffer('from-stdin'));
  check('bin/qrcode CLI', () => {
    assert.equal(version.status, 0);
    assert.equal(version.stdout.trim(), pkg.version);
    assert.equal(printed.status, 0);
    assert.equal(printed.stdout.replace(/\n+$/, '').split('\n').length, 23);
    assert.ok(printed.stdout.includes('\x1b[47m') && printed.stdout.includes('\x1b[40m'));
    assert.equal(saved.status, 0);
    assert.ok(saved.stdout.includes('saved qrcode to: ' + cliPng));
    samePixels(readPng(cliFiles.png), helloDefault);
    assert.equal(red.status, 0);
    const redImage = readPng(cliFiles.red);
    assert.deepEqual([redImage.width, redImage.height], [21, 21]);
    let redHit = false;
    for (let i = 0; i < redImage.data.length; i += 4) {
      if (redImage.data[i] === 255 && redImage.data[i + 1] === 0 && redImage.data[i + 2] === 0 && redImage.data[i + 3] === 255) redHit = true;
    }
    assert.ok(redHit);
    assert.equal(svgRun.status, 0);
    assert.ok(cliFiles.svg.startsWith('<?xml version="1.0" encoding="utf-8"?>'));
    assert.equal(piped.status, 0);
    const pipedImage = readPng(cliFiles.piped);
    let matchesStdin = false;
    try { samePixels(pipedImage, withNewline); matchesStdin = true; } catch (error) { matchesStdin = false; }
    if (!matchesStdin) samePixels(pipedImage, withoutNewline);
    assert.equal(noArgs.status, 1);
    assert.equal((noArgs.stderr || noArgs.stdout).split('\n')[0], 'Usage: qrcode [options] <input string>');
    assert.equal(conflict.status, 1);
    assert.ok((conflict.stderr + conflict.stdout).includes('Arguments w and scale are mutually exclusive'));
    assert.equal(implies.status, 1);
    assert.ok((implies.stderr + implies.stdout).includes('Missing dependent arguments'));
    assert.equal(failed.status, 1);
    assert.ok((failed.stderr + failed.stdout).includes('Error:'));
  });

  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, version: pkg.version, cases }));
}

main().catch(error => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
