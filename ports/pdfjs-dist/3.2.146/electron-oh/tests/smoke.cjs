'use strict';
const assert = require('node:assert/strict');
const pdfjs = require('@ohos-ports-electron/pdfjs-dist/build/pdf.js');

assert.equal(pdfjs.version, '3.2.146');
assert.equal(typeof pdfjs.getDocument, 'function');
assert.equal(typeof pdfjs.getDocument({ data: new Uint8Array([1, 2, 3]) }).promise.then, 'function');
assert.ok('showText' in pdfjs.OPS);
assert.ok('paintImageXObject' in pdfjs.OPS);
assert.deepEqual(pdfjs.Util.transform([1, 0, 0, 1, 10, 20], [2, 0, 0, 2, 0, 0]), [2, 0, 0, 2, 10, 20]);
assert.deepEqual(pdfjs.Util.normalizeRect([10, 20, 0, 0]), [0, 0, 10, 20]);
assert.equal(pdfjs.isPdfFile('a.PDF'), true);
assert.equal(pdfjs.isPdfFile('a.txt'), false);
assert.equal(pdfjs.createValidAbsoluteUrl('javascript:alert(1)'), null);
assert.ok(pdfjs.createValidAbsoluteUrl('https://a/b'));
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['version', 'ops', 'util-transform', 'util-normalizeRect', 'isPdfFile', 'createValidAbsoluteUrl'] }));
