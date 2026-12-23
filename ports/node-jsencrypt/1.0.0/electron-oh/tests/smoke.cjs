'use strict';
// Host-safe node-jsencrypt regression: uses the exact frozen candidate installed in this host
// project and asserts package identity plus real RSA key generation and PKCS#1 v1.5 round trips.
// This is NOT device evidence.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

const req = createRequire(path.join(process.cwd(), 'package.json'));
const pkgRoot = path.dirname(req.resolve('@ohos-ports-electron/node-jsencrypt/package.json'));
const pkgJson = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
assert.equal(pkgJson.name, '@ohos-ports-electron/node-jsencrypt');
assert.equal(pkgJson.version, '1.0.0-electron-oh.0');
assert.equal(pkgJson.main, 'index.js');
assert.equal(req.resolve('@ohos-ports-electron/node-jsencrypt'), path.join(pkgRoot, 'index.js'));
for (const name of Object.keys(inventoryFiles())) {
  assert.equal(sha256(path.join(pkgRoot, name)), inventoryFiles()[name], `installed file ${name} differs from the frozen candidate`);
}

const JSEncrypt = req('@ohos-ports-electron/node-jsencrypt');

const enc = new JSEncrypt({ default_key_size: 1024 });
const key = enc.getKey();
assert.ok(key && key.n && key.e && key.d, 'generated key pair exposes n/e/d');
assert.ok(key.n.bitLength() === 1023 || key.n.bitLength() === 1024, `modulus ${key.n.bitLength()} bits`);
const eValue = (k) => (typeof k.e === 'number' ? k.e : k.e && typeof k.e.intValue === 'function' ? k.e.intValue() : Number(k.e));
assert.equal(eValue(key), 65537);

const message = 'hello world';
const cipher = enc.encrypt(message);
assert.equal(typeof cipher, 'string');
assert.equal(Buffer.from(cipher, 'base64').length, 128);
assert.equal(enc.decrypt(cipher), message);

const privPem = enc.getPrivateKey();
const pubPem = enc.getPublicKey();
assert.ok(privPem.startsWith('-----BEGIN RSA PRIVATE KEY-----'));
assert.ok(pubPem.startsWith('-----BEGIN PUBLIC KEY-----'));

const receiver = new JSEncrypt();
receiver.setPrivateKey(privPem);
const sender = new JSEncrypt();
sender.setPublicKey(pubPem);
assert.equal(receiver.decrypt(sender.encrypt('port smoke 测试')), 'port smoke 测试');

const outsider = new JSEncrypt({ default_key_size: 1024 });
outsider.getKey();
assert.notEqual(outsider.decrypt(cipher), message);

function sha256(file) {
  return require('node:crypto').createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}
function inventoryFiles() {
  const inventory = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package-inventory.json'), 'utf8'));
  return Object.fromEntries(Object.entries(inventory).filter(([name]) => name !== 'package.json' && name !== '.npmignore'));
}
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['identity', 'installed-files-match-inventory', 'keypair-1024-e65537', 'pkcs1-round-trip', 'pem-import-export', 'wrong-key-rejected'] }));
