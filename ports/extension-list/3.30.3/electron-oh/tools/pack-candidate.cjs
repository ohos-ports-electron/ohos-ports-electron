'use strict';
// Deterministic ustar/gzip builder for the scoped candidate tarball.
// Usage: node pack-candidate.cjs <package-dir> <out.tgz>
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');

const pkgDir = path.resolve(process.argv[2]);
const outTgz = path.resolve(process.argv[3]);

function walk(dir, base = '') {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules') continue;
    const rel = base ? base + '/' + e.name : e.name;
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(abs, rel));
    else if (e.isFile()) out.push({ rel, abs });
  }
  return out;
}

function tarHeader(name, size) {
  const b = Buffer.alloc(512, 0);
  const put = (s, off, len) => b.write(s, off, Math.min(len, Buffer.byteLength(s)), 'utf8');
  if (Buffer.byteLength(name) > 100) throw new Error('path too long for ustar: ' + name);
  put(name, 0, 100);
  put('0000644\0', 100, 8);
  put('0000000\0', 108, 8);
  put('0000000\0', 116, 8);
  put(size.toString(8).padStart(11, '0') + '\0', 124, 12);
  put('00000000000\0', 136, 12);
  put('        ', 148, 8);
  b.write('0', 156, 1, 'ascii');
  put('ustar\0', 257, 6);
  put('00', 263, 2);
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += b[i];
  put(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8);
  return b;
}

const files = walk(pkgDir).sort((a, b) => (a.rel < b.rel ? -1 : a.rel > b.rel ? 1 : 0));
const chunks = [];
const inventory = {};
for (const f of files) {
  const content = fs.readFileSync(f.abs);
  chunks.push(tarHeader('package/' + f.rel, content.length));
  const pad = (512 - (content.length % 512)) % 512;
  chunks.push(content);
  if (pad) chunks.push(Buffer.alloc(pad, 0));
  inventory[f.rel] = crypto.createHash('sha256').update(content).digest('hex');
}
chunks.push(Buffer.alloc(1024, 0));
const tarBuf = Buffer.concat(chunks);
const gz = zlib.gzipSync(tarBuf, { level: 9, mtime: 0 });
gz[9] = 0xff;
fs.writeFileSync(outTgz, gz);
const sha256 = crypto.createHash('sha256').update(gz).digest('hex');
const sha512 = crypto.createHash('sha512').update(gz).digest('base64');
console.log(JSON.stringify({
  file: outTgz,
  sha256,
  integrity: 'sha512-' + sha512,
  files: Object.keys(inventory).length,
  inventory
}, null, 2));
