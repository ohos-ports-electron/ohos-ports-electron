'use strict';
const assert = require('node:assert/strict');
const sm = require(require('node:path').join(process.cwd(), 'node_modules', '@ohos-ports-electron', 'sm-crypto'));

assert.equal(sm.sm3('abc'), '66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0');
const key16 = '0123456789abcdeffedcba9876543210';
const blockBytes = Array.from(Buffer.from(key16, 'hex'));
assert.equal(sm.sm4.encrypt(blockBytes, key16, { padding: 'none' }), '681edf34d206965e86b3e94f536e4246');
assert.deepEqual(sm.sm4.decrypt('681edf34d206965e86b3e94f536e4246', key16, { padding: 'none', output: 'array' }), blockBytes);
const pair = sm.sm2.generateKeyPairHex();
assert.equal(pair.privateKey.length, 64);
assert.equal(pair.publicKey.length, 130);
assert.equal(sm.sm2.verifyPublicKey(pair.publicKey), true);
const message = 'transfer 100 to alice';
const signature = sm.sm2.doSignature(message, pair.privateKey);
assert.equal(signature.length, 128);
assert.equal(sm.sm2.doVerifySignature(message, signature, pair.publicKey), true);
assert.equal(sm.sm2.doVerifySignature(message + '!', signature, pair.publicKey), false);
console.log(JSON.stringify({ status: 'passed', node: process.versions.node, cases: ['sm3-kat', 'sm4-kat', 'sm2-keypair', 'sm2-sign-verify'] }));
