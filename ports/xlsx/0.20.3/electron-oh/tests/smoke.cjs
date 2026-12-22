'use strict';
// Host-safe SheetJS regression: installs the exact frozen candidate and asserts package
// identity, workbook round-trips, rendering, codepages, CFB and streaming. This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const req = createRequire(path.join(process.cwd(), 'package.json'));
const XLSX = req('@ohos-ports-electron/xlsx');
const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/xlsx/xlsx.js'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));

assert.equal(pkgJson.name, '@ohos-ports-electron/xlsx');
assert.equal(pkgJson.version, '0.20.3-electron-oh.0');
assert.equal(XLSX.version, '0.20.3');
assert.equal(typeof XLSX.read, 'function');
assert.equal(typeof XLSX.write, 'function');

const wb = XLSX.utils.book_new();
const ws1 = XLSX.utils.aoa_to_sheet([[1, 'a']]);
XLSX.utils.sheet_add_aoa(ws1, [[2, 'b']], { origin: 'A2' });
XLSX.utils.book_append_sheet(wb, ws1, 'One');
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['x']]), 'Two');
const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
assert.ok(Buffer.isBuffer(buf) && buf.length > 0);
assert.ok(buf.includes(Buffer.from('xl/workbook.xml')));
assert.ok(buf.includes(Buffer.from('xl/worksheets/sheet1.xml')));
const back = XLSX.read(buf, { type: 'buffer' });
assert.deepEqual(back.SheetNames, ['One', 'Two']);
assert.equal(back.Sheets.One.B2.v, 'b');
assert.ok(XLSX.writeXLSX(wb, { type: 'buffer' }).length > 0);
const biff = XLSX.write(wb, { bookType: 'biff8', type: 'buffer' });
const biffBack = XLSX.read(biff, { type: 'buffer' });
assert.equal(biffBack.Sheets.One.C3, undefined);
assert.equal(biffBack.Sheets.One.B2.v, 'b');

const csv = XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet([['c"d', 'a,b']]));
assert.ok(csv.includes('"c""d"') && csv.includes('"a,b"'));
const html = XLSX.utils.sheet_to_html(XLSX.utils.aoa_to_sheet([['<b>x</b>']]));
assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;') && !html.includes('<b>x</b>'));
const txt = Buffer.from(XLSX.utils.sheet_to_txt(XLSX.utils.aoa_to_sheet([['中文', 'b']])), 'binary');
assert.equal(txt[0], 0xff); assert.equal(txt[1], 0xfe);
assert.equal(txt.slice(2).toString('utf16le'), '中文\tb');
assert.equal(XLSX.SSF.format('0.0%', 0.256), '25.6%');
assert.equal(XLSX.SSF.is_date('yyyy-mm-dd'), true);
const cell = XLSX.utils.sheet_get_cell(ws1, 'B2');
XLSX.utils.cell_set_hyperlink(ws1.A1, 'https://example.com');
XLSX.utils.cell_add_comment(ws1.A1, 'note', 'u');
assert.equal(XLSX.utils.decode_cell('XFD1048576').r, 1048575);
assert.equal(XLSX.utils.encode_col(25), 'Z');
assert.throws(() => XLSX.utils.encode_col(-1), /invalid column -1/);

const metaBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'buffer' });
const metaBack = XLSX.read(metaBuf, { type: 'buffer' });
assert.equal(metaBack.Sheets.One.A1.l.Target, 'https://example.com');
assert.equal(metaBack.Sheets.One.A1.c[0].t, 'note');

const cp1252 = XLSX.read(Buffer.from([0x41, 0x2c, 0xe9, 0x0a]), { type: 'buffer', codepage: 1252 });
assert.equal(cp1252.Sheets[cp1252.SheetNames[0]].B1.v, 'é');
const cptable = req('@ohos-ports-electron/xlsx/dist/cpexcel.js');
assert.equal(cptable.utils.decode(936, [0xd6, 0xd0]), '中');
XLSX.set_cptable(cptable);
assert.equal(XLSX.read(Buffer.from([0x41, 0x2c, 0xd6, 0xd0, 0x0a]), { type: 'buffer', codepage: 936 }).Sheets.Sheet1.B1.v, '中');

const CFB = XLSX.CFB;
const cfb = CFB.utils.cfb_new();
CFB.utils.cfb_add(cfb, 'Workbook', Buffer.from('hello-cfb'));
CFB.utils.cfb_add(cfb, 'Extra', Buffer.from('extra'));
const serialized = CFB.write(cfb, { type: 'buffer' });
const reopened = CFB.read(serialized, { type: 'buffer' });
assert.equal(Buffer.from(CFB.find(reopened, 'Workbook').content).toString(), 'hello-cfb');
assert.ok(CFB.parse(serialized).FullPaths.length > 0);
assert.ok(XLSX.parse_xlscfb(CFB.read(biff, { type: 'buffer' })).SheetNames.includes('One'));

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xlsx-host-'));
try {
  XLSX.writeFile(wb, path.join(dir, 'roundtrip.xlsx'));
  const fileBack = XLSX.readFile(path.join(dir, 'roundtrip.xlsx'));
  assert.equal(fileBack.Sheets.One.B2.v, 'b');
  XLSX.set_fs(fs);
  assert.deepEqual(XLSX.readFileSync(path.join(dir, 'roundtrip.xlsx')).SheetNames, ['One', 'Two']);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

(async () => {
  const wsStream = XLSX.utils.aoa_to_sheet([['a', 'b'], [1, 2]]);
  const chunks = [];
  await new Promise((resolve, reject) => {
    XLSX.stream.to_csv(wsStream).on('data', (c) => chunks.push(Buffer.from(c))).on('end', resolve).on('error', reject);
  });
  const streamed = Buffer.concat(chunks).toString('utf8');
  assert.equal(streamed.charCodeAt(0), 0xfeff);
  assert.ok(streamed.includes('1,2'));
  const rows = [];
  await new Promise((resolve, reject) => {
    XLSX.stream.to_json(wsStream).on('data', (r) => rows.push(r)).on('end', resolve).on('error', reject);
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].a, 1);
  assert.equal(rows[0].b, 2);
  console.log(JSON.stringify({ status: 'passed', node: process.versions.node, package: '@ohos-ports-electron/xlsx', version: '0.20.3-electron-oh.0', cases: ['identity', 'workbook-roundtrip', 'biff8-csv-html-utf16-ssf', 'cell-metadata', 'codepage', 'cfb', 'file-io', 'streaming'] }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
