'use strict';
// Host smoke for @ohos-ports-electron/formdata-node. Runs after the ordinary npm install of the
// frozen candidate tgz on a Node host (CI compatibility matrix, Node 20.18.1+).
//
// What this covers: package identity, the 45-file inventory and that the 44 non-manifest files are
// byte-identical to upstream formdata-node@4.4.1 (SHA256 values from the locked baseline: a
// zero-patch republish whose only changed file is package.json); the ten host scenarios mirrored
// from the device suite in demos/test-plan.json (FormData field management, Blob/File wrapping,
// instanceof/toStringTag/entries deprecation, invalid arity errors, Blob parts/slice/stream,
// Blob duck-typing and foreign parts, File metadata, fileFromPath reads, NotReadableError/ENOENT,
// and the public exports/browser conditional entry).
// What it does NOT cover: the OpenHarmony device runtimes themselves; those are exercised by the
// ten-case roster in demos/test-plan.json and summarized in electron-oh/release-evidence.json.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const util = require('node:util');
const Module = require('node:module');

const TARGET = '@ohos-ports-electron/formdata-node';
const VERSION = '4.4.1-electron-oh.0';
const pkgRoot = path.join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'formdata-node');
const consumer = Module.createRequire(path.join(process.cwd(), 'smoke-consumer.cjs'));
const cases = [];
const NOT_READABLE_MESSAGE = 'The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.';

// SHA256 of every published file of formdata-node@4.4.1 except package.json (the only file the port rewrites)
const UPSTREAM = {
  "@type/Blob.d.ts": "42ddc7d5077e39288cd1850263ead454a3b8af2f716b5f798660d4cf3348cd7c",
  "@type/BlobPart.d.ts": "709d1638cf2f44ea4a7988ab8962de461667d4f7fe9689fe89f9c0f24df986ca",
  "@type/File.d.ts": "4fd60071011b79c50976fec2e9492836aa3fd26294a6e2169167c7b9ddf52882",
  "@type/FormData.d.ts": "a833f763d520687cf4f53bc198a30bb1dc9470ed4f9127286a0dbddde13bfdb7",
  "@type/blobHelpers.d.ts": "3fed3ce5570df5edf3a3989c9b2b07a79daad1c21fa42621a3c71b7e6c7e990f",
  "@type/browser.d.ts": "855c09daee5ef45130b09dd6c23ce802452b98f588cf0c86e95de9245a193ca9",
  "@type/deprecateConstructorEntries.d.ts": "45b082bd69098ae8916203ff7b4d5f0fcd36fde4dd5237b3883d22a738c113ee",
  "@type/fileFromPath.d.ts": "30954b261f45a1d6d669c710507df4180f2b136a58eeb7808ead09365d0f6347",
  "@type/index.d.ts": "74e0c92fe3666f51df4b88b84e9da31cc458a0ceb15e5fe386a79a38309e00e7",
  "@type/isBlob.d.ts": "036a9630f189fe62a73146e9634ae5d8fc610c94b01f7998b12c139b214408b0",
  "@type/isFile.d.ts": "fedf7a846cb3a4b1941793554cd3e34d577b69f0d9c6ff333f8513b851a61bfd",
  "@type/isFunction.d.ts": "ba0c828048680995ac67e43556f34dd5d73fe1b5c7d5f5de554e2e309436a0d3",
  "@type/isPlainObject.d.ts": "4ea8710377682c2b9d236c60aa202356335a56653d02b4946343d7906e534129",
  "lib/cjs/Blob.js": "5011e5ac60b278ce86893fde84b02e61de5b7f1234e8b956971ac3b469d2ed8f",
  "lib/cjs/BlobPart.js": "d43aa81f5bc89faa359e0f97c814ba25155591ff078fbb9bfd40f8c7c9683230",
  "lib/cjs/File.js": "8ff132e175aaac407678df5a23c37563662b997f5b75709c3973bdfd12371315",
  "lib/cjs/FormData.js": "d12b9bc2400b4fe973faf9585d290e92959685f2bb6f99becc6c75a4f723e8de",
  "lib/cjs/blobHelpers.js": "53b614c19b5b0e822573ff6a74967d8bc18d7e5bb6fafcab4f6b26a1bfbace13",
  "lib/cjs/browser.js": "6912a799e435abfe77bfc2cba6b1ac75ba453e6e302978d8b1c8cc626deaf851",
  "lib/cjs/deprecateConstructorEntries.js": "2f68bb827fb8c2edc32774ca022d8b1f30817c12341d0b4a21945c8f0255b3f4",
  "lib/cjs/fileFromPath.js": "d2b418c08b99e4299a7032e26d3af3801801a8c40d049e1d2e901df187ba0df8",
  "lib/cjs/index.js": "19dc86a3812343596df209ba3205d2be08826708eb8ac3e61821bf1d1f23d9f8",
  "lib/cjs/isBlob.js": "6b5092cbf3b7ace8ba5317fbc8ae691aa99cad135165421051752e01920a5dc4",
  "lib/cjs/isFile.js": "82d2af6a560d89500cbec68c8b11ef7e4c5b7235f3538498f1edc913f9add729",
  "lib/cjs/isFunction.js": "c2bf53383b4c7780d1e85fc33fb7318e1380c7ea864d1e4c874442b86ff3f814",
  "lib/cjs/isPlainObject.js": "8470a174f8300fdb05cb0ddb1b9f44ff7d5e2d472618c8a711044aca2aa034ef",
  "lib/cjs/package.json": "8005a3491db7d92f36ac66369861589f9c47123d3a7c71e643fc2c06168cd45a",
  "lib/esm/Blob.js": "1362a6902d5997ab916c9eeea3feb01bec03ac3d9a53ef553b57ac14804683bc",
  "lib/esm/BlobPart.js": "8e609bb71c20b858c77f0e9f90bb1319db8477b13f9f965f1a1e18524bf50881",
  "lib/esm/File.js": "845c0addd94de902a570eb412961809493f51406702984a32cdec8bf9597ba49",
  "lib/esm/FormData.js": "eb0f894760abdac43abeafa4ee149326b67caf47a25a1b032d4089a585bac484",
  "lib/esm/blobHelpers.js": "44bd83ee14e6209e0550a89617e74c2ae107483b5e3e0ed5b3ed4bda96bc4bb0",
  "lib/esm/browser.js": "ce6818a0ec9797b250d8dff886b2b2ce7df70f0fb21e4adf4d433e781d0eb72b",
  "lib/esm/deprecateConstructorEntries.js": "dfdf4b31f9c2cf61c66ee8d6f826e4f2f3e34d7eb79ea76e68ab0f1ba9efa600",
  "lib/esm/fileFromPath.js": "56eab382a4a124789083ba785daeddc335f4f59a95993966f872c85c4a0360a2",
  "lib/esm/index.js": "17be9ff2e80d925506e11d6f2123997c8c465b56577b117b92d0e2a748b30ff4",
  "lib/esm/isBlob.js": "f819ae835f49b05345cb434d34b36566e012a2ca61908ef694491f8758d1341e",
  "lib/esm/isFile.js": "a618ccaa81faa8bd5bc578b4ce9b0e009617de46955ddb78cd8abc4198380990",
  "lib/esm/isFunction.js": "a842cea97399ffaa8e4dccb8de8cd6e108c41ba1c4b7e78ed78f09495bdd3019",
  "lib/esm/isPlainObject.js": "3213533060e9823ec48f8f75197281689f4ea69a5ac14f65e8a1557282c6bf6c",
  "lib/esm/package.json": "3ca9d4afd21425087cf31893b8f9f63c81b0b8408db5e343ca76e5f8aa26ab9a",
  "lib/node-domexception.d.ts": "e9061c6dab2496439cae191b6e337824532e39a18c2c3878428e6f6809ae1e83",
  "license": "a1038921b5ad60cbad32c40b3fb1281b4715fa65961f4025cc6a1e72cde5f303",
  "readme.md": "1d3a1bcdf72788d0715eef5118977d38c5d697ed7c3b09d6d476b49d02293ac4",
};

function walk(dir, base = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function captureError(fn) {
  try {
    fn();
    return null;
  } catch (error) {
    return error;
  }
}
async function captureRejection(fn) {
  try {
    await fn();
    return null;
  } catch (error) {
    return error;
  }
}
async function check(name, fn) {
  await fn();
  cases.push(name);
}

async function main() {
  const index = consumer(TARGET);
  const subpath = consumer(`${TARGET}/file-from-path`);
  const { FormData, Blob, File, fileFromPath, fileFromPathSync, isFile } = { ...index, ...subpath };
  const pkgPath = consumer.resolve(`${TARGET}/package.json`);
  const pkgDir = path.dirname(pkgPath);
  const manifest = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  await check('identity: @ohos-ports-electron/formdata-node@4.4.1-electron-oh.0 republishes formdata-node@4.4.1', () => {
    assert.equal(manifest.name, TARGET);
    assert.equal(manifest.version, VERSION);
    assert.equal(manifest.license, 'MIT');
    assert.equal(manifest.main, './lib/cjs/index.js');
    assert.equal(manifest.module, './lib/esm/browser.js');
    assert.equal(manifest.browser, './lib/cjs/browser.js');
    assert.equal(manifest.types, './@type/index.d.ts');
    assert.deepEqual(manifest.dependencies, { 'node-domexception': '1.0.0', 'web-streams-polyfill': '4.0.0-beta.3' });
    assert.equal(manifest.repository.url, 'git+https://github.com/ohos-ports-electron/ohos-ports-electron.git');
    assert.equal(manifest.repository.directory, 'ports/formdata-node/4.4.1');
    assert.deepEqual(manifest.engines, { node: '>= 12.20' });
    assert.deepEqual(Object.keys(index).sort(), ['Blob', 'File', 'FormData']);
    assert.deepEqual(Object.keys(subpath).sort(), ['fileFromPath', 'fileFromPathSync', 'isFile']);
  });

  await check('45-file inventory; the 44 non-manifest files are byte-identical to upstream 4.4.1', () => {
    assert.deepEqual(walk(pkgRoot).sort(), Object.keys(UPSTREAM).concat('package.json').sort());
    for (const [rel, digest] of Object.entries(UPSTREAM)) assert.equal(sha256(path.join(pkgRoot, rel)), digest, rel);
    assert.equal(sha256(path.join(pkgRoot, 'package.json')), '56ff12005d05542e3f0a001a7c6fa7974d2466fc9ff1edb43eb0e494c16ac8d5');
  });

  await check('runtime dependencies node-domexception and web-streams-polyfill resolve nested under the package', () => {
    const domexceptionPkg = JSON.parse(fs.readFileSync(consumer.resolve('node-domexception/package.json', { paths: [pkgRoot] }), 'utf8'));
    assert.equal(domexceptionPkg.version, '1.0.0');
    const streamsPkg = JSON.parse(fs.readFileSync(consumer.resolve('web-streams-polyfill/package.json', { paths: [pkgRoot] }), 'utf8'));
    assert.equal(streamsPkg.version, '4.0.0-beta.3');
  });

  await check('CASE-01 FormData field management: append/get/getAll/has/set/delete, copy isolation, iteration order and forEach', () => {
    const form = new FormData();
    form.append('a', '1');
    form.append('a', '2');
    form.append(42, 'num');
    assert.equal(form.get('a'), '1');
    assert.deepEqual(form.getAll('a'), ['1', '2']);
    assert.equal(form.get('42'), 'num');
    assert.equal(form.has('a'), true);
    form.set('a', '3');
    assert.deepEqual(form.getAll('a'), ['3']);
    assert.equal(form.delete('a'), undefined);
    assert.equal(form.has('a'), false);
    assert.deepEqual(form.getAll('a'), []);
    const iterForm = new FormData();
    iterForm.set('a', '1');
    iterForm.append('a', '2');
    iterForm.set('b', '3');
    assert.deepEqual(Array.from(iterForm.keys()), ['a', 'b']);
    assert.deepEqual(Array.from(iterForm.entries()), [['a', '1'], ['a', '2'], ['b', '3']]);
    assert.deepEqual(Array.from(iterForm.values()), ['1', '2', '3']);
    assert.deepEqual([...iterForm], Array.from(iterForm.entries()));
    const seen = [];
    const thisArg = { marker: 'ctx' };
    iterForm.forEach(function callback(value, key, iteratedForm) {
      assert.equal(this, thisArg);
      assert.equal(iteratedForm, iterForm);
      seen.push([key, value]);
    }, thisArg);
    assert.deepEqual(seen, [['a', '1'], ['a', '2'], ['b', '3']]);
    let calls = 0;
    new FormData().forEach(() => { calls += 1; });
    assert.equal(calls, 0);
  });

  await check('CASE-02 FormData Blob/File values: wrapping, default/renamed fileName and File identity', async () => {
    const form = new FormData();
    const blob = new Blob(['Some content'], { type: 'text/plain' });
    form.set('blob', blob);
    const wrapped = form.get('blob');
    assert.ok(wrapped instanceof File);
    assert.equal(wrapped[Symbol.toStringTag], 'File');
    assert.equal(Object.prototype.toString.call(wrapped), '[object File]');
    assert.equal(wrapped.name, 'blob');
    assert.equal(wrapped.type, 'text/plain');
    assert.equal(await wrapped.text(), 'Some content');
    const file = new File(['Some content'], 'file.txt', { type: 'text/markdown', lastModified: 1234567890 });
    form.set('file', file);
    assert.equal(form.get('file'), file);
    form.set('renamed', file, 'renamed-file.txt');
    const renamed = form.get('renamed');
    assert.ok(renamed !== file && renamed instanceof File);
    assert.equal(renamed.name, 'renamed-file.txt');
    assert.equal(renamed.type, 'text/markdown');
    assert.equal(renamed.lastModified, 1234567890);
    assert.equal(await renamed.text(), 'Some content');
    form.append('namedblob', new Blob(['Some content'], { type: 'text/plain' }), 'some-file.txt');
    assert.equal(form.get('namedblob').name, 'some-file.txt');
    assert.equal(form.get('namedblob').type, 'text/plain');
    form.set('nullname', file, null);
    assert.ok(form.get('nullname') !== file);
    assert.equal(form.get('nullname').name, 'null');
    assert.equal(await form.get('nullname').text(), 'Some content');
  });

  await check('CASE-03 FormData instanceof duck typing, toStringTag/util.inspect and constructor entries deprecation', async () => {
    assert.equal(new FormData() instanceof FormData, true);
    class MyFormData {
      append() {} set() {} get() {} getAll() {} has() {} delete() {} entries() {} values() {} keys() {} forEach() {} [Symbol.iterator]() {}
      get [Symbol.toStringTag]() { return 'FormData'; }
    }
    class MissingDeleteFormData {
      append() {} set() {} get() {} getAll() {} has() {} entries() {} values() {} keys() {} forEach() {} [Symbol.iterator]() {}
      get [Symbol.toStringTag]() { return 'FormData'; }
    }
    class WrongTagFormData extends MyFormData { get [Symbol.toStringTag]() { return 'Other'; } }
    assert.equal(new MyFormData() instanceof FormData, true);
    assert.equal(new MissingDeleteFormData() instanceof FormData, false);
    assert.equal(new WrongTagFormData() instanceof FormData, false);
    assert.equal({} instanceof FormData, false);
    assert.equal(null instanceof FormData, false);
    assert.equal(undefined instanceof FormData, false);
    const inspected = new FormData();
    assert.equal(inspected[Symbol.toStringTag], 'FormData');
    assert.equal(Object.prototype.toString.call(inspected), '[object FormData]');
    assert.equal(util.inspect(inspected), 'FormData');
    const warnings = [];
    const onWarning = (warning) => warnings.push(warning);
    process.on('warning', onWarning);
    try {
      const file = new File(['data'], 'f.txt');
      const entries = [
        { name: 'field', value: 'v' },
        { name: 'file', value: file },
        { name: 'multi', value: '1' },
        { name: 'multi', value: '2' },
        { name: 'renamed', value: file, fileName: 'renamed.txt' },
      ];
      const fromConstructor = new FormData(entries);
      const manual = new FormData();
      for (const entry of entries) manual.append(entry.name, entry.value, entry.fileName);
      assert.equal(fromConstructor.get('field'), 'v');
      assert.equal(fromConstructor.get('file'), file);
      assert.deepEqual(fromConstructor.getAll('multi'), ['1', '2']);
      assert.equal(fromConstructor.get('renamed').name, 'renamed.txt');
      assert.deepEqual(Array.from(fromConstructor.entries()), Array.from(manual.entries()));
      await new Promise((resolve) => setTimeout(resolve, 60));
      assert.ok(warnings.some((warning) => warning.name === 'DeprecationWarning'
        && String(warning.message).includes('Constructor "entries" argument is not spec-compliant')));
    } finally {
      process.removeListener('warning', onWarning);
    }
  });

  await check('CASE-04 invalid append/set arity and non-Blob fileName contract errors; falsy fileName stored as string', () => {
    const form = new FormData();
    form.set('keep', 'v');
    assert.throws(() => form.append(), { name: 'TypeError', message: "Failed to execute 'append' on 'FormData': 2 arguments required, but only 0 present." });
    assert.throws(() => form.append('onlyName'), { name: 'TypeError', message: "Failed to execute 'append' on 'FormData': 2 arguments required, but only 1 present." });
    assert.equal(form.has('onlyName'), false);
    assert.throws(() => form.set(), { name: 'TypeError', message: "Failed to execute 'set' on 'FormData': 2 arguments required, but only 0 present." });
    assert.throws(() => form.set('onlyName'), { name: 'TypeError', message: "Failed to execute 'set' on 'FormData': 2 arguments required, but only 1 present." });
    assert.throws(() => form.append('f', 'plain', 'name.txt'), { name: 'TypeError', message: "Failed to execute 'append' on 'FormData': parameter 2 is not of type 'Blob'." });
    assert.equal(form.has('f'), false);
    assert.throws(() => form.set('f', 42, 'name.txt'), { name: 'TypeError', message: "Failed to execute 'set' on 'FormData': parameter 2 is not of type 'Blob'." });
    assert.equal(form.has('f'), false);
    form.append('f', 'plain', '');
    form.append('f2', 'plain', null);
    form.append('f3', 'plain', 0);
    assert.equal(form.get('f'), 'plain');
    assert.equal(form.get('f2'), 'plain');
    assert.equal(form.get('f3'), 'plain');
    assert.equal(form.get('keep'), 'v');
  });

  await check('CASE-05 Blob parts/type/slice/arrayBuffer and ReadableStream 64KiB chunking', async () => {
    const empty = new Blob();
    assert.ok(empty instanceof Blob);
    assert.equal(empty.size, 0);
    assert.equal(empty.type, '');
    assert.equal(await empty.text(), '');
    assert.equal((await empty.arrayBuffer()).byteLength, 0);
    const textBlob = new Blob(['one', 'two', 'three']);
    assert.equal(textBlob.size, 11);
    assert.equal(await textBlob.text(), 'onetwothree');
    const encoder = new TextEncoder();
    const mixed = new Blob(['a', encoder.encode('b'), encoder.encode('c').buffer, Buffer.from('d'), new Blob(['e'])]);
    assert.equal(mixed.size, 5);
    assert.equal(await mixed.text(), 'abcde');
    assert.equal(new Blob(['x'], { type: 'text/markdown' }).type, 'text/markdown');
    assert.equal(new Blob(['x'], { type: '\u001Ftext/plain' }).type, '');
    assert.equal(new Blob(['x'], { type: '中文/类型' }).type, '');
    assert.throws(() => new Blob(null), { name: 'TypeError', message: "Failed to construct 'Blob': The provided value cannot be converted to a sequence." });
    assert.throws(() => new Blob({}), { name: 'TypeError', message: "Failed to construct 'Blob': The object must have a callable @@iterator property." });
    assert.throws(() => new Blob([], 123), { name: 'TypeError', message: "Failed to construct 'Blob': parameter 2 cannot convert to dictionary." });
    const license = new Blob(['The MIT License']);
    assert.equal(await license.slice(0, 3).text(), 'The');
    assert.equal(await license.slice(4, 15).text(), 'MIT License');
    assert.equal(await license.slice(-7).text(), 'License');
    assert.equal(await license.slice(0, -8).text(), 'The MIT');
    assert.equal(await license.slice(-3).text(), 'nse');
    assert.equal(await license.slice(100).text(), '');
    const typedSlice = new Blob(['abc'], { type: 'text/html' }).slice(0, 1, 'text/plain');
    assert.equal(typedSlice.type, 'text/plain');
    assert.equal(await typedSlice.text(), 'a');
    assert.equal(license.slice(0, 3).type, '');
    const bytesBlob = new Blob([encoder.encode('abc'), encoder.encode('def')]);
    const merged = await bytesBlob.arrayBuffer();
    assert.ok(merged instanceof ArrayBuffer);
    assert.ok(Buffer.from(merged).equals(Buffer.from('abcdef')));
    const backing = new Uint8Array([0, 97, 98, 99, 0]);
    const viewBlob = new Blob([backing.subarray(1, 4)]);
    assert.equal(viewBlob.size, 3);
    assert.equal(await viewBlob.text(), 'abc');
    const streamSource = Buffer.from('Some content');
    const stream = new Blob([streamSource]).stream();
    assert.equal(typeof stream.getReader, 'function');
    const collected = [];
    for await (const chunk of stream) collected.push(Buffer.from(chunk));
    assert.ok(Buffer.concat(collected).equals(streamSource));
    const doneReader = new Blob([streamSource]).stream().getReader();
    let lastRead = null;
    for (;;) {
      lastRead = await doneReader.read();
      if (lastRead.done) break;
    }
    assert.equal(lastRead.done, true);
    assert.equal(lastRead.value, undefined);
    const bigSource = new Uint8Array(150000);
    for (let i = 0; i < bigSource.length; i += 1) bigSource[i] = i % 251;
    const bigReader = new Blob([bigSource]).stream().getReader();
    const bigChunks = [];
    for (;;) {
      const read = await bigReader.read();
      if (read.done) break;
      bigChunks.push(read.value);
    }
    assert.equal(bigChunks.length, 3);
    assert.equal(bigChunks[0].length, 65536);
    assert.equal(bigChunks[1].length, 65536);
    assert.equal(bigChunks[2].length, 150000 - 131072);
    assert.ok(Buffer.concat(bigChunks.map((chunk) => Buffer.from(chunk))).equals(Buffer.from(bigSource)));
    const cancelStream = new Blob(['Some content']).stream();
    await cancelStream.cancel();
    const cancelled = await cancelStream.getReader().read();
    assert.equal(cancelled.done, true);
    assert.equal(cancelled.value, undefined);
  });

  await check('CASE-06 Blob/File shape duck-typing, enumerable prototype members and foreign Blob parts', async () => {
    assert.equal(new Blob() instanceof Blob, true);
    assert.equal(new File(['x'], 'f.txt') instanceof Blob, true);
    assert.equal(new Blob() instanceof File, false);
    const streamLike = { [Symbol.toStringTag]: 'Blob', stream() {} };
    assert.equal(streamLike instanceof Blob, true);
    assert.equal(streamLike instanceof File, false);
    const bufferLike = { [Symbol.toStringTag]: 'Blob', arrayBuffer() {} };
    assert.equal(bufferLike instanceof Blob, true);
    const fileLike = { name: 'x.txt', [Symbol.toStringTag]: 'File', stream() {} };
    assert.equal(fileLike instanceof Blob, true);
    assert.equal(fileLike instanceof File, true);
    assert.equal({ [Symbol.toStringTag]: 'Object', stream() {} } instanceof Blob, false);
    assert.equal({ size: 1 } instanceof Blob, false);
    assert.equal(null instanceof Blob, false);
    assert.equal(undefined instanceof Blob, false);
    const expectedKeys = ['type', 'size', 'slice', 'stream', 'text', 'arrayBuffer'];
    for (const key of expectedKeys) {
      assert.ok(Object.keys(Blob.prototype).includes(key), key);
      const descriptor = Object.getOwnPropertyDescriptor(Blob.prototype, key);
      assert.equal(descriptor && descriptor.enumerable, true);
    }
    function createForeignBlob(content) {
      const sliceCalls = [];
      function wrap(buffer) {
        return {
          [Symbol.toStringTag]: 'Blob',
          size: buffer.byteLength,
          slice(start, end) {
            sliceCalls.push([start, end]);
            return wrap(buffer.subarray(start, end));
          },
          async arrayBuffer() { return buffer.slice().buffer; },
        };
      }
      return { foreign: wrap(content), sliceCalls };
    }
    const smallContent = new Uint8Array(Buffer.from('foreign blob content'));
    const small = createForeignBlob(smallContent);
    assert.equal(small.foreign instanceof Blob, true);
    const smallWrapped = new Blob([small.foreign]);
    assert.equal(smallWrapped.size, smallContent.byteLength);
    assert.equal(await smallWrapped.text(), 'foreign blob content');
    const bigContent = new Uint8Array(150000);
    for (let i = 0; i < bigContent.length; i += 1) bigContent[i] = (i * 7) % 251;
    const big = createForeignBlob(bigContent);
    const bigWrapped = new Blob([big.foreign]);
    assert.equal(bigWrapped.size, bigContent.byteLength);
    const bigBuffer = new Uint8Array(await bigWrapped.arrayBuffer());
    assert.ok(bigBuffer.every((value, i) => value === bigContent[i]));
    assert.deepEqual(big.sliceCalls, [[0, 65536], [65536, 131072], [131072, 150000]]);
  });

  await check('CASE-07 File metadata, inherited Blob reads and constructor/instanceof rules', async () => {
    const before = Date.now();
    const file = new File(['Some content'], 'file.txt');
    const after = Date.now();
    assert.equal(file.name, 'file.txt');
    assert.equal(new File(['Some content'], 42).name, '42');
    assert.equal(file.size, 12);
    assert.equal(file.type, '');
    assert.equal(new File(['x'], 'typed.txt', { type: 'text/plain' }).type, 'text/plain');
    assert.equal(typeof file.lastModified, 'number');
    assert.ok(file.lastModified >= before && file.lastModified <= after);
    assert.equal(file.webkitRelativePath, '');
    assert.equal(Object.prototype.toString.call(file), '[object File]');
    assert.equal(file[Symbol.toStringTag], 'File');
    assert.equal(await file.text(), 'Some content');
    const licenseFile = new File(['The MIT License'], 'license.txt');
    assert.equal(await licenseFile.text(), 'The MIT License');
    const fileBuffer = await licenseFile.arrayBuffer();
    assert.ok(fileBuffer instanceof ArrayBuffer);
    assert.ok(Buffer.from(fileBuffer).equals(Buffer.from('The MIT License')));
    const sliced = licenseFile.slice(0, 3);
    assert.equal(sliced[Symbol.toStringTag], 'Blob');
    assert.equal(sliced instanceof File, false);
    assert.equal(sliced instanceof Blob, true);
    assert.equal(sliced.name, undefined);
    assert.equal(await sliced.text(), 'The');
    const streamChunks = [];
    for await (const chunk of licenseFile.stream()) streamChunks.push(Buffer.from(chunk));
    assert.ok(Buffer.concat(streamChunks).equals(Buffer.from('The MIT License')));
    assert.equal(new File(['x'], 'f.txt', { lastModified: 3000 }).lastModified, 3000);
    const date = new Date(1700000000000);
    assert.equal(new File(['x'], 'f.txt', { lastModified: date }).lastModified, Number(date));
    assert.equal(new File(['x'], 'f.txt', { lastModified: true }).lastModified, 1);
    assert.equal(new File(['x'], 'f.txt', { lastModified: null }).lastModified, 0);
    for (const bad of [NaN, 'Not a Number', [], {}]) {
      assert.equal(new File(['x'], 'f.txt', { lastModified: bad }).lastModified, 0);
    }
    assert.throws(() => new File(), { name: 'TypeError', message: "Failed to construct 'File': 2 arguments required, but only 0 present." });
    assert.throws(() => new File(['Some content']), { name: 'TypeError', message: "Failed to construct 'File': 2 arguments required, but only 1 present." });
    assert.equal(new File(['x'], 'f.txt') instanceof File, true);
    assert.equal(new Blob(['x']) instanceof File, false);
    assert.equal({ name: '', [Symbol.toStringTag]: 'File', stream() {} } instanceof File, true);
    assert.equal({ name: 42, [Symbol.toStringTag]: 'File', stream() {} } instanceof File, false);
    assert.equal({ name: 'x.txt', [Symbol.toStringTag]: 'File' } instanceof File, false);
  });

  await check('CASE-08 fileFromPath/fileFromPathSync metadata, reads, slices, streams, FormData storage and isFile', async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'formdata-node-smoke-'));
    try {
      const fixture = path.join(workDir, 'license.txt');
      fs.writeFileSync(fixture, 'The MIT License');
      const stats = await fs.promises.stat(fixture);
      const file = await fileFromPath(fixture);
      assert.ok(file instanceof File);
      assert.equal(file.name, 'license.txt');
      assert.equal(file.size, stats.size);
      assert.equal(file.lastModified, stats.mtimeMs);
      assert.equal(file.type, '');
      assert.equal((await fileFromPath(fixture, 'some-file.txt')).name, 'some-file.txt');
      const typedFile = await fileFromPath(fixture, { type: 'text/plain' });
      assert.equal(typedFile.name, 'license.txt');
      assert.equal(typedFile.type, 'text/plain');
      assert.equal(typedFile.lastModified, stats.mtimeMs);
      assert.equal((await fileFromPath(fixture, { type: 'text/plain', lastModified: 123 })).lastModified, stats.mtimeMs);
      const syncFile = fileFromPathSync(fixture);
      assert.ok(syncFile instanceof File);
      assert.equal(syncFile.name, 'license.txt');
      assert.equal(syncFile.size, stats.size);
      assert.equal(syncFile.lastModified, stats.mtimeMs);
      assert.equal(syncFile.type, '');
      assert.equal(fileFromPathSync(fixture, 'some-file.txt').name, 'some-file.txt');
      assert.equal(fileFromPathSync(fixture, { type: 'text/plain' }).type, 'text/plain');
      const expectedText = await fs.promises.readFile(fixture, 'utf-8');
      const expectedBuffer = await fs.promises.readFile(fixture);
      assert.equal(await file.text(), expectedText);
      assert.equal(await syncFile.text(), expectedText);
      assert.ok(Buffer.from(await file.arrayBuffer()).equals(expectedBuffer));
      assert.ok(Buffer.from(await syncFile.arrayBuffer()).equals(expectedBuffer));
      const emptyPath = path.join(workDir, 'empty.txt');
      await fs.promises.writeFile(emptyPath, '');
      const emptyFile = await fileFromPath(emptyPath);
      assert.equal(emptyFile.size, 0);
      assert.equal(await emptyFile.text(), '');
      assert.equal((await emptyFile.arrayBuffer()).byteLength, 0);
      assert.equal(await file.slice(0, 15).text(), 'The MIT License');
      assert.equal(await file.slice(4, 15).text(), 'MIT License');
      assert.equal((await file.slice(0, 0)).size, 0);
      assert.equal(await file.slice(0, 0).text(), '');
      assert.equal(await syncFile.slice(0, 15).text(), 'The MIT License');
      const streamChunks = [];
      for await (const chunk of syncFile.stream()) streamChunks.push(Buffer.from(chunk));
      assert.ok(Buffer.concat(streamChunks).equals(expectedBuffer));
      const form = new FormData();
      const diskFile = fileFromPathSync(fixture);
      form.set('file', diskFile);
      assert.equal(form.get('file'), diskFile);
      const entries = Array.from(form.entries());
      assert.equal(entries.length, 1);
      assert.equal(entries[0][0], 'file');
      assert.equal(entries[0][1], diskFile);
      assert.equal(entries[0][1].name, 'license.txt');
      assert.equal(entries[0][1].size, stats.size);
      form.set('renamed', diskFile, 'renamed.txt');
      const renamed = form.get('renamed');
      assert.ok(renamed !== diskFile);
      assert.equal(renamed.name, 'renamed.txt');
      assert.equal(await renamed.text(), expectedText);
      const asyncFile = await fileFromPath(fixture);
      form.append('async', asyncFile);
      assert.equal(form.get('async'), asyncFile);
      form.set('asyncRenamed', asyncFile, 'renamed-async.txt');
      assert.equal(form.get('asyncRenamed').name, 'renamed-async.txt');
      assert.equal(await form.get('asyncRenamed').text(), expectedText);
      assert.equal(isFile(new File(['x'], 'f.txt')), true);
      assert.equal(isFile(diskFile), true);
      assert.equal(isFile(asyncFile), true);
      assert.equal(isFile(new Blob(['x'])), false);
      assert.equal(isFile({}), false);
      assert.equal(isFile('x'), false);
      assert.equal(isFile(null), false);
      assert.equal(isFile({ name: '', [Symbol.toStringTag]: 'File', stream() {} }), true);
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });

  await check('CASE-09 modified disk File rejects with DOMException NotReadableError; missing path propagates ENOENT', async () => {
    const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'formdata-node-smoke-'));
    try {
      const workingFile = path.join(workDir, 'modified.txt');
      fs.writeFileSync(workingFile, 'The MIT License');
      const originalStat = await fs.promises.stat(workingFile);
      const syncFile = fileFromPathSync(workingFile);
      const asyncFile = await fileFromPath(workingFile);
      const future = new Date(Date.now() + 60000);
      await fs.promises.utimes(workingFile, future, future);
      const modifiedStat = await fs.promises.stat(workingFile);
      assert.ok(modifiedStat.mtimeMs > originalStat.mtimeMs);
      function checkNotReadable(label, error) {
        assert.ok(error, label);
        assert.equal(error.name, 'NotReadableError', label);
        assert.equal(error.message, NOT_READABLE_MESSAGE, label);
        assert.ok(error instanceof Error, label);
        if (typeof globalThis.DOMException === 'function') {
          assert.ok(error instanceof globalThis.DOMException, label);
        } else {
          assert.equal(error.constructor && error.constructor.name, 'DOMException', label);
        }
      }
      checkNotReadable('syncFile.text()', await captureRejection(() => syncFile.text()));
      checkNotReadable('syncFile.arrayBuffer()', await captureRejection(() => syncFile.arrayBuffer()));
      checkNotReadable('asyncFile.text()', await captureRejection(() => asyncFile.text()));
      const missingPath = path.join(workDir, 'missing-file.txt');
      const missingAsyncError = await captureRejection(() => fileFromPath(missingPath));
      assert.equal(missingAsyncError && missingAsyncError.code, 'ENOENT');
      const missingSyncError = captureError(() => fileFromPathSync(missingPath));
      assert.ok(missingSyncError);
      assert.equal(missingSyncError.code, 'ENOENT');
    } finally {
      fs.rmSync(workDir, { recursive: true, force: true });
    }
  });

  await check('CASE-10 exports map, package.json identity and browser conditional entry re-exporting host globals', () => {
    assert.equal(typeof index.FormData, 'function');
    assert.equal(typeof index.Blob, 'function');
    assert.equal(typeof index.File, 'function');
    assert.equal(typeof subpath.fileFromPath, 'function');
    assert.equal(typeof subpath.fileFromPathSync, 'function');
    assert.equal(typeof subpath.isFile, 'function');
    assert.equal(manifest.name, '@ohos-ports-electron/formdata-node');
    assert.equal(manifest.version, '4.4.1-electron-oh.0');
    assert.equal(manifest.exports['.'].node.require, './lib/cjs/index.js');
    assert.equal(manifest.exports['.'].node.import, './lib/esm/index.js');
    assert.equal(manifest.exports['.'].browser.require, './lib/cjs/browser.js');
    assert.equal(manifest.exports['.'].browser.import, './lib/esm/browser.js');
    assert.equal(manifest.browser, './lib/cjs/browser.js');
    assert.equal(manifest.exports['./file-from-path'].require, './lib/cjs/fileFromPath.js');
    assert.equal(manifest.exports['./file-from-path'].import, './lib/esm/fileFromPath.js');
    assert.notEqual(index.FormData, globalThis.FormData);
    assert.notEqual(index.Blob, globalThis.Blob);
    assert.notEqual(index.File, globalThis.File);
    const form = new index.FormData();
    assert.equal(form[Symbol.toStringTag], 'FormData');
    assert.equal(typeof form.append, 'function');
    const browserEntryPath = path.resolve(pkgDir, manifest.exports['.'].browser.require);
    assert.equal(fs.existsSync(browserEntryPath), true);
    const browserEntry = require(browserEntryPath);
    assert.equal(browserEntry.FormData, globalThis.FormData);
    assert.equal(browserEntry.Blob, globalThis.Blob);
    assert.equal(browserEntry.File, globalThis.File);
    assert.notEqual(browserEntry.FormData, index.FormData);
    const saved = {};
    for (const name of ['FormData', 'Blob', 'File']) saved[name] = Object.getOwnPropertyDescriptor(globalThis, name);
    const deleted = {};
    const types = {};
    try {
      for (const name of ['FormData', 'Blob', 'File']) {
        try { delete globalThis[name]; } catch (error) { /* keep descriptor */ }
        deleted[name] = typeof globalThis[name];
      }
      delete require.cache[require.resolve(browserEntryPath)];
      const isolatedEntry = require(browserEntryPath);
      types.FormData = typeof isolatedEntry.FormData;
      types.Blob = typeof isolatedEntry.Blob;
      types.File = typeof isolatedEntry.File;
    } finally {
      delete require.cache[require.resolve(browserEntryPath)];
      for (const name of ['FormData', 'Blob', 'File']) {
        if (saved[name]) Object.defineProperty(globalThis, name, saved[name]);
      }
    }
    assert.deepEqual(types, { FormData: 'undefined', Blob: 'undefined', File: 'undefined' });
    assert.deepEqual(deleted, { FormData: 'undefined', Blob: 'undefined', File: 'undefined' });
  });
}

main().then(() => {
  console.log(JSON.stringify({ package: TARGET, version: VERSION, status: 'passed', cases: cases.length, names: cases }));
}, (error) => {
  console.error(error && error.stack || error);
  process.exit(1);
});
