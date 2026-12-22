'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { createRequire } = require('node:module');
const req = createRequire(path.join(process.cwd(), 'package.json'));
const pdfjs = req('@ohos-ports-electron/pdfjs-dist/build/pdf.js');

assert.equal(pdfjs.version, '3.2.146');
assert.equal(typeof pdfjs.getDocument, 'function');
assert.ok('showText' in pdfjs.OPS);
assert.ok('paintImageXObject' in pdfjs.OPS);
assert.deepEqual(pdfjs.Util.transform([1, 0, 0, 1, 10, 20], [2, 0, 0, 2, 0, 0]), [2, 0, 0, 2, 10, 20]);
assert.deepEqual(pdfjs.Util.normalizeRect([10, 20, 0, 0]), [0, 0, 10, 20]);
assert.equal(pdfjs.isPdfFile('a.PDF'), true);
assert.equal(pdfjs.isPdfFile('a.txt'), false);
assert.equal(pdfjs.createValidAbsoluteUrl('javascript:alert(1)'), null);
assert.ok(pdfjs.createValidAbsoluteUrl('https://a/b'));
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['version', 'ops', 'util-transform', 'util-normalizeRect', 'isPdfFile', 'createValidAbsoluteUrl'] }));
