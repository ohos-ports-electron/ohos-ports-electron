'use strict';
// Stage-3 library example suite for jsonwebtoken@9.0.2 (02-baseline CASE-01..CASE-06).
// Runs in the real host (device-node / Electron main) and loads the production package via require('@ohos-ports-electron/jsonwebtoken').
const crypto = require('node:crypto');

function makeChecker(ctx) {
  let cp = 0;
  return function check(ok, actual, expected) {
    ctx.check(cp++, !!ok, actual, expected);
  };
}

function getThrown(fn) {
  try {
    return { thrown: false, value: fn(), error: null };
  } catch (error) {
    return { thrown: true, value: undefined, error };
  }
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

function expectPlainError(check, fn, expectedMessage) {
  const outcome = getThrown(fn);
  check(outcome.thrown, outcome.thrown ? outcome.error : outcome.value, 'throw Error(' + expectedMessage + ')');
  if (outcome.thrown && outcome.error) {
    check(outcome.error instanceof Error, outcome.error, 'Error');
    check(outcome.error.message === expectedMessage, outcome.error.message, expectedMessage);
  }
  return outcome.error;
}

function expectJwtError(check, jwt, fn, expectedMessage) {
  const outcome = getThrown(fn);
  check(outcome.thrown, outcome.thrown ? outcome.error : outcome.value, 'throw JsonWebTokenError(' + expectedMessage + ')');
  if (outcome.thrown && outcome.error) {
    const err = outcome.error;
    check(err instanceof jwt.JsonWebTokenError, err, 'JsonWebTokenError');
    check(err.name === 'JsonWebTokenError', err.name, 'JsonWebTokenError');
    check(err.message === expectedMessage, err.message, expectedMessage);
  }
  return outcome.error;
}

function expectOutcomeError(check, outcome, expectedCtor, expectedMessage) {
  check(outcome.thrown, outcome.thrown ? outcome.error : outcome.value, 'throw ' + expectedMessage);
  if (outcome.thrown && outcome.error) {
    const err = outcome.error;
    if (expectedCtor) check(err instanceof expectedCtor, err && err.constructor && err.constructor.name, expectedCtor.name);
    if (expectedMessage !== undefined) check(err.message === expectedMessage, err.message, expectedMessage);
  }
  return outcome.error;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function withTimeout(promise, ms, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout(' + ms + 'ms) ' + label)), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); }
    );
  });
}

// RSA-PSS 2048 (sha256 / mgf1HashAlgorithm=sha256 / saltLength=32) fixture generated with
// crypto.generateKeyPairSync('rsa-pss', ...). Electron-OH's bundled Node 22 crypto raises
// OPENSSL_internal:UNSUPPORTED_ALGORITHM for rsa-pss keygen, so the static key is parsed at runtime
// and only when the host cannot parse RSA-PSS keys either do we fall back to an RSA-2048 key,
// which is equally valid for PS256 per node-jsonwebtoken validateAsymmetricKey.
const PSS_PRIVATE_PEM = [
  '-----BEGIN PRIVATE KEY-----',
  'MIIE8QIBADBBBgkqhkiG9w0BAQowNKAPMA0GCWCGSAFlAwQCAQUAoRwwGgYJKoZI',
  'hvcNAQEIMA0GCWCGSAFlAwQCAQUAogMCASAEggSnMIIEowIBAAKCAQEAui6d8myp',
  '+tP9xqRRMNCDGNblIYNxq8LltT6uwSdrihKu1AqmHY1cdgsIOdWrNnxDJck7Ilsx',
  'nb8QpEO3bRgBGN6FkXl763DwjHnGuoJ7A9tD1Xp6Lr8dz1pt+POQryGu7+ukBxet',
  '/moGW2O154mcYjChT48IZamK7zyBPzZVN6NUOHNfjJMtJViWuiJoPZFlIQNgc2bA',
  'oRWfBjOVDUHtCHaEVabpkOu7GE38qTs9bFmbh6W2V20vPAavSnUE5b3eYzRA6Xdi',
  'obCI3DDef3RdU+hNmtfr9T55T56MYTnKuq7q2c91LnGlF5c4gDImLEETO0UagMcN',
  'RpKahBXhHMOmuwIDAQABAoIBACtaB3UXUE0TZ5gFUtJm+t+hyiCPlrxD2XDmc5KO',
  'N0AjMYo2II/pBoqF7xhoZEF/lbMKtDY/vcHZZ2qYSfGhEUBVMAy7mNstpRVQlbGA',
  'CFzRhW4D4sdXwP0zNUAulpXw5eb/m2X7YYxH68sD4KtVI5DJegYoa/AgFjW2hPHP',
  'GPCnNTQkV3wMSwRQaCnyVy8UYh1JkR6AsuFvOdqkpoppUqepY2Lge9IjF54NBam0',
  'ZOTiPyHu2dDh0Fb3yFmXzL16vjbxqHsJitFOZ4wvnWrWM7RW+3nlob6xm3wqjsN0',
  'hRBWZn3xNqaY5WX03cPnoC97j2V9O0q07Dd7WBLBwTjGS4ECgYEA7t8Cp9fkQVqF',
  '+8KBSiToWdDkZLeqwVqoNg/aRHfaAykenDKyQsCmJsPI1GXRcZPda5Ipi9YTCSJ8',
  'FrCRZX6mZaUcmAmX6d1nLA2Hh1o2nSlTV34csaoai2qmo0DAXxNV5a8RVFs2wc9Y',
  '28kcl2NzYOVKJxXFwioVro+yKFyPDMsCgYEAx4hjCOUAZoOz3Si1B0HegXRLkRrK',
  'If+7ZXEKC68b3guytr5vzvbxEQ50DPk6to1pITFxO3ypPk+f8kuk13rULAPQrHyG',
  'mHV8jFcY1u/EHczcOnnaPE0Y40MlwqSLzFXknXx60DyoREQcv3qIklsX7pPFqFSF',
  'kpHcA87qQ780/9ECgYEAwhVe8gMfSd6EWI+sPxMH2to4iIEW8612WR6+SL1c3Q6O',
  '+XjTkBs5pOuVBMaJy4/J63pB2YWhx91GF6V1LZMfHh1uwzWgQfuLtaZ0hQxOrZmD',
  'RuaH5+7/TGHmbWTSKS3rsAhzuye1sPmJCGM6oOLEP2ltu54cJWvOXBwTNGooLMsC',
  'gYASQVwuOCVtO6d9GHhXjaM53NX9FKJhsfAHO+xbXU4DZraXGZ1JJjawBM6BUVwZ',
  'z55KtydQ9frWBJrxpBIU1NwMmtzAqzP1Rup6PI29PHqI73FGuFdLJRKd2ErgIAXa',
  'UBF2hykFXEdY15J5wlA0c7kgzsxKtlDyM/4ZKxkr0ZabwQKBgEFYPQ65XCkrKGG2',
  'ip21wZVxBAkpEf+1vGP57SLghgp2e01xNnHu8aMKHSaPR97jqvyUBWZy0S43C3sk',
  '7lxMS8h7mpXUgqU9pd3upKCA0eSwCPnCSM0A0FRBr9G0pPmXrRxmPwriOYQP6L5+',
  'xSynkxD+HfzvW83VGAEcmXyTRLck',
  '-----END PRIVATE KEY-----',
].join('\n');
const PSS_PUBLIC_PEM = [
  '-----BEGIN PUBLIC KEY-----',
  'MIIBVjBBBgkqhkiG9w0BAQowNKAPMA0GCWCGSAFlAwQCAQUAoRwwGgYJKoZIhvcN',
  'AQEIMA0GCWCGSAFlAwQCAQUAogMCASADggEPADCCAQoCggEBALounfJsqfrT/cak',
  'UTDQgxjW5SGDcavC5bU+rsEna4oSrtQKph2NXHYLCDnVqzZ8QyXJOyJbMZ2/EKRD',
  't20YARjehZF5e+tw8Ix5xrqCewPbQ9V6ei6/Hc9abfjzkK8hru/rpAcXrf5qBltj',
  'teeJnGIwoU+PCGWpiu88gT82VTejVDhzX4yTLSVYlroiaD2RZSEDYHNmwKEVnwYz',
  'lQ1B7Qh2hFWm6ZDruxhN/Kk7PWxZm4eltldtLzwGr0p1BOW93mM0QOl3YqGwiNww',
  '3n90XVPoTZrX6/U+eU+ejGE5yrqu6tnPdS5xpReXOIAyJixBEztFGoDHDUaSmoQV',
  '4RzDprsCAwEAAQ==',
  '-----END PUBLIC KEY-----',
].join('\n');
function getRsaPssKeys() {
  try {
    return {
      privateKey: crypto.createPrivateKey(PSS_PRIVATE_PEM),
      publicKey: crypto.createPublicKey(PSS_PUBLIC_PEM),
    };
  } catch (_) {
    return crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  }
}

let cachedKeys = null;
function getKeys() {
  if (cachedKeys) return cachedKeys;
  cachedKeys = {
    rsa: crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }),
    rsa1024: crypto.generateKeyPairSync('rsa', { modulusLength: 1024 }),
    ec256: crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }),
    ec384: crypto.generateKeyPairSync('ec', { namedCurve: 'secp384r1' }),
    pss: getRsaPssKeys(),
  };
  return cachedKeys;
}

async function CASE_01(ctx) {
  const jwt = require('@ohos-ports-electron/jsonwebtoken');
  const check = makeChecker(ctx);
  const secret = 'ohpt-jwt-hs256-secret-key-2026';
  const wrongSecret = 'ohpt-jwt-wrong-secret-2026';
  const payload = { sub: 'user-42', name: 'Ada', role: 'admin' };

  const token = jwt.sign(payload, secret);
  check(typeof token === 'string', typeof token, 'string');
  const segments = token.split('.');
  check(segments.length === 3 && segments.every((s) => s.length > 0), segments.length, 3);
  const decoded = jwt.decode(token, { complete: true });
  check(decoded !== null && decoded.header.alg === 'HS256', decoded && decoded.header.alg, 'HS256');
  check(decoded !== null && decoded.header.typ === 'JWT', decoded && decoded.header.typ, 'JWT');
  const decodedPayload = decoded && decoded.payload;
  check(
    decodedPayload && decodedPayload.sub === 'user-42' && decodedPayload.name === 'Ada' && decodedPayload.role === 'admin',
    JSON.stringify(decodedPayload),
    JSON.stringify(payload)
  );
  const nowSec = Math.floor(Date.now() / 1000);
  check(
    decodedPayload && typeof decodedPayload.iat === 'number' && Math.abs(decodedPayload.iat - nowSec) <= 5,
    decodedPayload && decodedPayload.iat,
    nowSec
  );
  check(payload.iat === undefined, payload.iat, 'undefined');
  const payloadOnly = jwt.decode(token);
  check(payloadOnly !== null && payloadOnly.sub === 'user-42', payloadOnly && payloadOnly.sub, 'user-42');

  const verified = jwt.verify(token, secret);
  check(
    verified.sub === 'user-42' && verified.name === 'Ada' && verified.role === 'admin',
    verified.sub + '/' + verified.name + '/' + verified.role,
    'user-42/Ada/admin'
  );
  check(verified.iat === decodedPayload.iat, verified.iat, decodedPayload.iat);

  const hs384 = jwt.sign({ sub: 'user-42' }, secret, { algorithm: 'HS384' });
  const hs512 = jwt.sign({ sub: 'user-42' }, secret, { algorithm: 'HS512' });
  check(jwt.decode(hs384, { complete: true }).header.alg === 'HS384', jwt.decode(hs384, { complete: true }).header.alg, 'HS384');
  check(jwt.decode(hs512, { complete: true }).header.alg === 'HS512', jwt.decode(hs512, { complete: true }).header.alg, 'HS512');
  const verified384 = jwt.verify(hs384, secret, { algorithms: ['HS384'] });
  check(verified384.sub === 'user-42', verified384.sub, 'user-42');
  const verified512 = jwt.verify(hs512, secret, { algorithms: ['HS512'] });
  check(verified512.sub === 'user-42', verified512.sub, 'user-42');
  expectJwtError(check, jwt, () => jwt.verify(hs512, secret, { algorithms: ['HS256'] }), 'invalid algorithm');

  expectJwtError(check, jwt, () => jwt.verify(token, wrongSecret), 'invalid signature');
  const signature = segments[2];
  const tampered = segments[0] + '.' + segments[1] + '.' + (signature[0] === 'A' ? 'B' : 'A') + signature.slice(1);
  expectJwtError(check, jwt, () => jwt.verify(tampered, secret), 'invalid signature');
}

async function CASE_02(ctx) {
  const jwt = require('@ohos-ports-electron/jsonwebtoken');
  const check = makeChecker(ctx);
  const keys = getKeys();
  const payload = { service: 'billing', scope: 'invoice:read' };

  const rsaToken = jwt.sign(payload, keys.rsa.privateKey, { algorithm: 'RS256', expiresIn: 300 });
  const rsaSegments = rsaToken.split('.');
  check(rsaSegments.length === 3, rsaSegments.length, 3);
  check(jwt.decode(rsaToken, { complete: true }).header.alg === 'RS256', jwt.decode(rsaToken, { complete: true }).header.alg, 'RS256');
  const completed = jwt.verify(rsaToken, keys.rsa.publicKey, { complete: true });
  check(
    completed && hasOwn(completed, 'header') && hasOwn(completed, 'payload') && hasOwn(completed, 'signature'),
    completed && Object.keys(completed).join(','),
    'header,payload,signature'
  );
  check(completed.header.alg === 'RS256', completed.header.alg, 'RS256');
  check(
    completed.payload.service === 'billing' && completed.payload.scope === 'invoice:read',
    JSON.stringify({ service: completed.payload.service, scope: completed.payload.scope }),
    JSON.stringify(payload)
  );
  check(completed.payload.exp === completed.payload.iat + 300, completed.payload.exp, completed.payload.iat + 300);
  check(
    typeof completed.signature === 'string' && completed.signature.length > 0 && completed.signature === rsaSegments[2],
    completed.signature,
    rsaSegments[2]
  );

  const esToken = jwt.sign(payload, keys.ec256.privateKey, { algorithm: 'ES256' });
  check(jwt.decode(esToken, { complete: true }).header.alg === 'ES256', jwt.decode(esToken, { complete: true }).header.alg, 'ES256');
  const esVerified = jwt.verify(esToken, keys.ec256.publicKey);
  check(esVerified.service === 'billing', esVerified.service, 'billing');
  const psToken = jwt.sign(payload, keys.pss.privateKey, { algorithm: 'PS256' });
  check(jwt.decode(psToken, { complete: true }).header.alg === 'PS256', jwt.decode(psToken, { complete: true }).header.alg, 'PS256');
  const psVerified = jwt.verify(psToken, keys.pss.publicKey);
  check(psVerified.service === 'billing', psVerified.service, 'billing');

  expectPlainError(check, () => jwt.sign(payload, keys.rsa1024.privateKey, { algorithm: 'RS256' }), 'secretOrPrivateKey has a minimum key size of 2048 bits for RS256');
  const insecureToken = jwt.sign(payload, keys.rsa1024.privateKey, { algorithm: 'RS256', allowInsecureKeySizes: true });
  check(insecureToken.split('.').length === 3, insecureToken.split('.').length, 3);
  const insecureVerified = jwt.verify(insecureToken, keys.rsa1024.publicKey);
  check(insecureVerified.service === 'billing', insecureVerified.service, 'billing');

  expectPlainError(check, () => jwt.sign(payload, keys.ec256.privateKey, { algorithm: 'RS256' }), '"alg" parameter for "ec" key type must be one of: ES256, ES384, ES512.');
  expectPlainError(check, () => jwt.sign(payload, 'symmetric-secret', { algorithm: 'RS256' }), 'secretOrPrivateKey must be an asymmetric key when using RS256');
  expectPlainError(check, () => jwt.sign(payload, keys.ec384.privateKey, { algorithm: 'ES256' }), '"alg" parameter "ES256" requires curve "prime256v1".');
  expectPlainError(check, () => jwt.verify(esToken, keys.ec384.publicKey, { algorithms: ['ES256'] }), '"alg" parameter "ES256" requires curve "prime256v1".');

  expectJwtError(check, jwt, () => jwt.verify(jwt.sign({ sub: 'u' }, 'symmetric-secret'), keys.rsa.publicKey, { algorithms: ['HS256'] }), 'secretOrPublicKey must be a symmetric key when using HS256');
  expectJwtError(check, jwt, () => jwt.verify(rsaToken, 'symmetric-secret', { algorithms: ['RS256'] }), 'secretOrPublicKey must be an asymmetric key when using RS256');
  expectJwtError(check, jwt, () => jwt.verify(esToken, keys.ec384.publicKey, { algorithms: ['ES256'], allowInvalidAsymmetricKeyTypes: true }), 'invalid signature');
}

async function CASE_03(ctx) {
  const jwt = require('@ohos-ports-electron/jsonwebtoken');
  const check = makeChecker(ctx);
  const secret = 'ohpt-jwt-claims-secret';
  const now = Math.floor(Date.now() / 1000);

  const basePayload = { scope: 'read', nonce: 'nonce-abc' };
  const token = jwt.sign(basePayload, secret, {
    expiresIn: 3600,
    notBefore: -60,
    audience: 'urn:api',
    issuer: 'urn:issuer',
    subject: 'user-42',
    jwtid: 'jti-123',
  });
  const claims = jwt.decode(token);
  check(claims.scope === 'read' && claims.nonce === 'nonce-abc', claims.scope + '/' + claims.nonce, 'read/nonce-abc');
  check(typeof claims.iat === 'number', typeof claims.iat, 'number');
  check(claims.exp === claims.iat + 3600, claims.exp, claims.iat + 3600);
  check(claims.nbf === claims.iat - 60, claims.nbf, claims.iat - 60);
  check(claims.aud === 'urn:api', claims.aud, 'urn:api');
  check(claims.iss === 'urn:issuer', claims.iss, 'urn:issuer');
  check(claims.sub === 'user-42', claims.sub, 'user-42');
  check(claims.jti === 'jti-123', claims.jti, 'jti-123');
  check(
    basePayload.iat === undefined && basePayload.exp === undefined && basePayload.nbf === undefined && basePayload.aud === undefined,
    JSON.stringify(basePayload),
    '{}'
  );

  const verified = jwt.verify(token, secret, {
    audience: [/^urn:api$/, 'urn:other'],
    issuer: ['urn:issuer', 'urn:other'],
    subject: 'user-42',
    jwtid: 'jti-123',
    nonce: 'nonce-abc',
    clockTimestamp: claims.iat,
  });
  check(
    verified.sub === 'user-42' && verified.aud === 'urn:api' && verified.iss === 'urn:issuer' && verified.jti === 'jti-123' && verified.nonce === 'nonce-abc',
    verified.sub + '/' + verified.aud + '/' + verified.iss + '/' + verified.jti + '/' + verified.nonce,
    'user-42/urn:api/urn:issuer/jti-123/nonce-abc'
  );
  expectJwtError(check, jwt, () => jwt.verify(token, secret, { audience: 'urn:nope', clockTimestamp: claims.iat }), 'jwt audience invalid. expected: urn:nope');
  expectJwtError(check, jwt, () => jwt.verify(token, secret, { issuer: 'urn:bad', clockTimestamp: claims.iat }), 'jwt issuer invalid. expected: urn:bad');
  expectJwtError(check, jwt, () => jwt.verify(token, secret, { subject: 'other', clockTimestamp: claims.iat }), 'jwt subject invalid. expected: other');
  expectJwtError(check, jwt, () => jwt.verify(token, secret, { jwtid: 'jti-999', clockTimestamp: claims.iat }), 'jwt jwtid invalid. expected: jti-999');
  expectJwtError(check, jwt, () => jwt.verify(token, secret, { nonce: 'nonce-xyz', clockTimestamp: claims.iat }), 'jwt nonce invalid. expected: nonce-xyz');

  const expiredToken = jwt.sign({ sub: 'u', exp: now - 10 }, secret, { noTimestamp: true });
  const expiredOutcome = getThrown(() => jwt.verify(expiredToken, secret, { clockTimestamp: now }));
  const expiredErr = expectOutcomeError(check, expiredOutcome, jwt.TokenExpiredError, 'jwt expired');
  if (expiredErr) {
    check(expiredErr.name === 'TokenExpiredError', expiredErr.name, 'TokenExpiredError');
    check(
      expiredErr.expiredAt instanceof Date && expiredErr.expiredAt.getTime() === (now - 10) * 1000,
      expiredErr.expiredAt && expiredErr.expiredAt.getTime(),
      (now - 10) * 1000
    );
    check(expiredErr instanceof jwt.JsonWebTokenError, expiredErr, 'JsonWebTokenError');
    check(expiredErr instanceof Error, expiredErr, 'Error');
  }
  const ignoredExpired = jwt.verify(expiredToken, secret, { clockTimestamp: now, ignoreExpiration: true });
  check(ignoredExpired.sub === 'u', ignoredExpired.sub, 'u');
  const toleranceToken = jwt.sign({ sub: 'u', exp: now - 5 }, secret, { noTimestamp: true });
  const tolerated = jwt.verify(toleranceToken, secret, { clockTimestamp: now, clockTolerance: 10 });
  check(tolerated.sub === 'u', tolerated.sub, 'u');
  const pastClock = jwt.verify(expiredToken, secret, { clockTimestamp: now - 100 });
  check(pastClock.sub === 'u', pastClock.sub, 'u');

  const futureToken = jwt.sign({ sub: 'u', nbf: now + 120 }, secret, { noTimestamp: true });
  const futureOutcome = getThrown(() => jwt.verify(futureToken, secret, { clockTimestamp: now }));
  const nbfErr = expectOutcomeError(check, futureOutcome, jwt.NotBeforeError, 'jwt not active');
  if (nbfErr) {
    check(nbfErr.name === 'NotBeforeError', nbfErr.name, 'NotBeforeError');
    check(
      nbfErr.date instanceof Date && nbfErr.date.getTime() === (now + 120) * 1000,
      nbfErr.date && nbfErr.date.getTime(),
      (now + 120) * 1000
    );
    check(nbfErr instanceof jwt.JsonWebTokenError, nbfErr, 'JsonWebTokenError');
  }
  const ignoredFuture = jwt.verify(futureToken, secret, { clockTimestamp: now, ignoreNotBefore: true });
  check(ignoredFuture.sub === 'u', ignoredFuture.sub, 'u');

  expectJwtError(check, jwt, () => jwt.verify(jwt.sign('{"exp":"soon"}', secret), secret), 'invalid exp value');
  expectJwtError(check, jwt, () => jwt.verify(jwt.sign('{"nbf":"later"}', secret), secret), 'invalid nbf value');

  const oldIat = now - 7200;
  const oldToken = jwt.sign({ sub: 'u', iat: oldIat }, secret);
  const maxAgeOk = jwt.verify(oldToken, secret, { maxAge: '2h', clockTimestamp: oldIat + 3600 });
  check(maxAgeOk.sub === 'u', maxAgeOk.sub, 'u');
  const maxAgeOutcome = getThrown(() => jwt.verify(oldToken, secret, { maxAge: 3600, clockTimestamp: now }));
  const maxAgeErr = expectOutcomeError(check, maxAgeOutcome, jwt.TokenExpiredError, 'maxAge exceeded');
  if (maxAgeErr) {
    check(
      maxAgeErr.expiredAt instanceof Date && maxAgeErr.expiredAt.getTime() === (oldIat + 3600) * 1000,
      maxAgeErr.expiredAt && maxAgeErr.expiredAt.getTime(),
      (oldIat + 3600) * 1000
    );
  }
  expectJwtError(check, jwt, () => jwt.verify(jwt.sign('{"sub":"u"}', secret), secret, { maxAge: 60 }), 'iat required when maxAge is specified');
  expectJwtError(
    check,
    jwt,
    () => jwt.verify(jwt.sign({ sub: 'u' }, secret), secret, { maxAge: 'not-a-timespan' }),
    '"maxAge" should be a number of seconds or string representing a timespan eg: "1d", "20h", 60'
  );

  const noTsToken = jwt.sign({ a: 1 }, secret, { noTimestamp: true });
  const noTsPayload = jwt.decode(noTsToken);
  check(typeof noTsPayload.iat === 'undefined', noTsPayload.iat, 'undefined');
  const mutated = { a: 1 };
  jwt.sign(mutated, secret, { mutatePayload: true, expiresIn: 100 });
  check(typeof mutated.iat === 'number', typeof mutated.iat, 'number');
  check(mutated.exp === mutated.iat + 100, mutated.exp, mutated.iat + 100);

  const stringToken = jwt.sign('raw-token-payload', secret);
  const stringDecoded = jwt.decode(stringToken, { complete: true });
  check(stringDecoded.payload === 'raw-token-payload', stringDecoded.payload, 'raw-token-payload');
  check(typeof stringDecoded.header.typ === 'undefined', stringDecoded.header.typ, 'undefined');
  check(stringDecoded.payload === 'raw-token-payload' && !hasOwn(stringDecoded.payload, 'iat'), stringDecoded.payload, 'raw-token-payload');
  const stringVerified = jwt.verify(stringToken, secret);
  check(stringVerified === 'raw-token-payload', stringVerified, 'raw-token-payload');

  const bufferToken = jwt.sign(Buffer.from('binary-data'), secret);
  const bufferDecoded = jwt.decode(bufferToken, { complete: true });
  check(bufferDecoded.payload === 'binary-data', bufferDecoded.payload, 'binary-data');
  check(typeof bufferDecoded.header.typ === 'undefined', bufferDecoded.header.typ, 'undefined');

  const headerToken = jwt.sign({ a: 1 }, secret, { keyid: 'kid-1', header: { custom: 'v' } });
  const headerDecoded = jwt.decode(headerToken, { complete: true });
  check(headerDecoded.header.kid === 'kid-1', headerDecoded.header.kid, 'kid-1');
  check(headerDecoded.header.custom === 'v', headerDecoded.header.custom, 'v');
  check(headerDecoded.header.alg === 'HS256' && headerDecoded.header.typ === 'JWT', headerDecoded.header.alg + '/' + headerDecoded.header.typ, 'HS256/JWT');

  const utf8Token = jwt.sign('h\u00e9llo', secret, { encoding: 'utf8' });
  check(jwt.decode(utf8Token) === 'h\u00e9llo', jwt.decode(utf8Token), 'h\u00e9llo');

  expectPlainError(check, () => jwt.sign({ exp: now + 100 }, secret, { expiresIn: 100 }), 'Bad "options.expiresIn" option the payload already has an "exp" property.');
  expectPlainError(check, () => jwt.sign({ nbf: now }, secret, { notBefore: 100 }), 'Bad "options.notBefore" option the payload already has an "nbf" property.');
  expectPlainError(check, () => jwt.sign({ aud: 'urn:a' }, secret, { audience: 'urn:b' }), 'Bad "options.audience" option. The payload already has an "aud" property.');
  expectPlainError(check, () => jwt.sign('str', secret, { expiresIn: 100 }), 'invalid expiresIn option for string payload');
  expectPlainError(check, () => jwt.sign({ a: 1 }, secret, { expiresIn: 'abc' }), '"expiresIn" should be a number of seconds or string representing a timespan eg: "1d", "20h", 60');
  expectPlainError(check, () => jwt.sign({ a: 1 }, secret, { notBefore: 'abc' }), '"notBefore" should be a number of seconds or string representing a timespan eg: "1d", "20h", 60');
}

async function CASE_04(ctx) {
  const jwt = require('@ohos-ports-electron/jsonwebtoken');
  const check = makeChecker(ctx);
  const secret = 'ohpt-async-secret';

  let signCalls = 0;
  const signResult = await withTimeout(
    new Promise((resolve) => {
      jwt.sign({ sub: 'async-user' }, secret, { algorithm: 'HS256', keyid: 'key-a' }, (err, token) => {
        signCalls += 1;
        resolve({ err, token });
      });
    }),
    5000,
    'Step1 异步签发'
  );
  await delay(80);
  check(!signResult.err, signResult.err, 'null/undefined');
  check(typeof signResult.token === 'string' && signResult.token.split('.').length === 3, signResult.token && signResult.token.split('.').length, 3);
  check(signCalls === 1, signCalls, 1);
  const asyncToken = signResult.token;
  if (typeof asyncToken === 'string') {
    const decodedAsync = jwt.decode(asyncToken, { complete: true });
    check(decodedAsync.header.kid === 'key-a', decodedAsync.header.kid, 'key-a');
    const verifiedAsync = jwt.verify(asyncToken, secret);
    check(verifiedAsync.sub === 'async-user', verifiedAsync.sub, 'async-user');
  }

  let errorCalls = 0;
  const errorResult = await withTimeout(
    new Promise((resolve) => {
      jwt.sign({ foo: 'bar' }, secret, { algorithm: 'RS256' }, (err, token) => {
        errorCalls += 1;
        resolve({ err, token });
      });
    }),
    5000,
    'Step2 异步签发失败路径'
  );
  await delay(80);
  check(errorCalls === 1, errorCalls, 1);
  check(errorResult.err instanceof Error, errorResult.err, 'Error');
  check(errorResult.err && errorResult.err.message === 'secretOrPrivateKey must be an asymmetric key when using RS256', errorResult.err && errorResult.err.message, 'secretOrPrivateKey must be an asymmetric key when using RS256');
  check(errorResult.token === undefined, errorResult.token, 'undefined');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { algorithm: 'RS256' }), 'secretOrPrivateKey must be an asymmetric key when using RS256');

  const seenHeaders = [];
  let verifyCalls = 0;
  const getKey = (header, cb) => {
    seenHeaders.push(header);
    cb(null, secret);
  };
  const verifyResult = await withTimeout(
    new Promise((resolve) => {
      jwt.verify(asyncToken, getKey, { algorithms: ['HS256'] }, (err, decoded) => {
        verifyCalls += 1;
        resolve({ err, decoded });
      });
    }),
    5000,
    'Step3 密钥回调验证'
  );
  await delay(80);
  check(!verifyResult.err, verifyResult.err, 'null/undefined');
  check(verifyResult.decoded && verifyResult.decoded.sub === 'async-user', verifyResult.decoded && verifyResult.decoded.sub, 'async-user');
  check(verifyCalls === 1, verifyCalls, 1);
  check(seenHeaders.length >= 1, seenHeaders.length, '>=1');
  check(seenHeaders.length >= 1 && seenHeaders[0].alg === 'HS256' && seenHeaders[0].kid === 'key-a', seenHeaders[0] && (seenHeaders[0].alg + '/' + seenHeaders[0].kid), 'HS256/key-a');

  const keyErrorResult = await withTimeout(
    new Promise((resolve) => {
      jwt.verify(
        asyncToken,
        (header, cb) => cb(new Error('key lookup failed')),
        { algorithms: ['HS256'] },
        (err, decoded) => resolve({ err, decoded })
      );
    }),
    5000,
    'Step4 密钥回调错误'
  );
  check(keyErrorResult.err instanceof jwt.JsonWebTokenError, keyErrorResult.err, 'JsonWebTokenError');
  check(keyErrorResult.err && keyErrorResult.err.message === 'error in secret or public key callback: key lookup failed', keyErrorResult.err && keyErrorResult.err.message, 'error in secret or public key callback: key lookup failed');
  check(keyErrorResult.decoded === undefined, keyErrorResult.decoded, 'undefined');

  expectJwtError(check, jwt, () => jwt.verify(asyncToken, getKey), 'verify must be called asynchronous if secret or public key is provided as a callback');
}

async function CASE_05(ctx) {
  const jwt = require('@ohos-ports-electron/jsonwebtoken');
  const check = makeChecker(ctx);
  const secret = 'ohpt-jwt-invalid-secret';

  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, undefined), 'secretOrPrivateKey must have a value');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, ''), 'secretOrPrivateKey must have a value');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, 0), 'secretOrPrivateKey must have a value');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, {}), 'secretOrPrivateKey is not valid key material');
  const noneToken = jwt.sign({ foo: 'bar' }, undefined, { algorithm: 'none' });
  const noneSegments = noneToken.split('.');
  check(noneSegments.length === 3 && noneSegments[2] === '', JSON.stringify(noneSegments), '3 段且签名段为空');
  check(jwt.decode(noneToken, { complete: true }).header.alg === 'none', jwt.decode(noneToken, { complete: true }).header.alg, 'none');
  const noneVerified = jwt.verify(noneToken, undefined, { algorithms: ['none'] });
  check(noneVerified.foo === 'bar', noneVerified.foo, 'bar');

  expectPlainError(check, () => jwt.sign(undefined, secret), 'payload is required');
  expectPlainError(check, () => jwt.sign({ exp: 'later' }, secret), '"exp" should be a number of seconds');
  expectPlainError(check, () => jwt.sign({ iat: 'now' }, secret), '"iat" should be a number of seconds');
  expectPlainError(check, () => jwt.sign({ nbf: 'now' }, secret), '"nbf" should be a number of seconds');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { unknownOpt: true }), '"unknownOpt" is not allowed in "options"');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { algorithm: 'foo' }), '"algorithm" must be a valid string enum value');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { expiresIn: {} }), '"expiresIn" should be a number of seconds or string representing a timespan');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { header: 'x' }), '"header" must be an object');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { encoding: 10 }), '"encoding" must be a string');
  expectPlainError(check, () => jwt.sign({ foo: 'bar' }, secret, { noTimestamp: 10 }), '"noTimestamp" must be a boolean');

  const validToken = jwt.sign({ foo: 'bar' }, secret);
  expectJwtError(check, jwt, () => jwt.verify('', secret), 'jwt must be provided');
  expectJwtError(check, jwt, () => jwt.verify(null, secret), 'jwt must be provided');
  expectJwtError(check, jwt, () => jwt.verify(12345, secret), 'jwt must be a string');
  expectJwtError(check, jwt, () => jwt.verify('abc.def', secret), 'jwt malformed');
  expectJwtError(check, jwt, () => jwt.verify('a.b.c', secret), 'invalid token');

  expectJwtError(check, jwt, () => jwt.verify(validToken, undefined), 'secret or public key must be provided');
  expectJwtError(check, jwt, () => jwt.verify(noneToken, secret), 'jwt signature is required');
  expectJwtError(check, jwt, () => jwt.verify(noneToken, undefined), 'please specify "none" in "algorithms" to verify unsigned tokens');

  expectJwtError(check, jwt, () => jwt.verify(validToken, secret, { clockTimestamp: 'now' }), 'clockTimestamp must be a number');
  expectJwtError(check, jwt, () => jwt.verify(validToken, secret, { nonce: '   ' }), 'nonce must be a non-empty string');
  expectJwtError(check, jwt, () => jwt.verify(validToken, secret, { allowInvalidAsymmetricKeyTypes: 'yes' }), 'allowInvalidAsymmetricKeyTypes must be a boolean');
  expectJwtError(check, jwt, () => jwt.verify(validToken, {}), 'secretOrPublicKey is not valid key material');
}

async function CASE_06(ctx) {
  const jwt = require('@ohos-ports-electron/jsonwebtoken');
  const check = makeChecker(ctx);
  const secret = 'ohpt-jwt-decode-secret';

  const signed = jwt.sign({ sub: 'user-42', role: 'admin' }, secret, { keyid: 'key-9', header: { cty: 'JWT' } });
  const payload = jwt.decode(signed);
  check(payload !== null && typeof payload === 'object' && payload.sub === 'user-42' && payload.role === 'admin', payload && payload.sub + '/' + payload.role, 'user-42/admin');
  const complete = jwt.decode(signed, { complete: true });
  check(complete && hasOwn(complete, 'header') && hasOwn(complete, 'payload') && hasOwn(complete, 'signature'), complete && Object.keys(complete).join(','), 'header,payload,signature');
  check(complete.header.alg === 'HS256' && complete.header.typ === 'JWT', complete.header.alg + '/' + complete.header.typ, 'HS256/JWT');
  check(complete.header.kid === 'key-9' && complete.header.cty === 'JWT', complete.header.kid + '/' + complete.header.cty, 'key-9/JWT');
  check(complete.payload.sub === 'user-42' && complete.payload.role === 'admin', complete.payload.sub + '/' + complete.payload.role, 'user-42/admin');
  check(complete.signature === signed.split('.')[2] && complete.signature.length > 0, complete.signature, signed.split('.')[2]);
  const completeJson = jwt.decode(signed, { complete: true, json: true });
  check(completeJson && completeJson.header.kid === 'key-9' && completeJson.payload.sub === 'user-42' && completeJson.signature === complete.signature, completeJson && (completeJson.header.kid + '/' + completeJson.payload.sub), 'key-9/user-42');

  const rawToken = jwt.sign('plain-payload', secret);
  const rawDecoded = jwt.decode(rawToken);
  check(rawDecoded === 'plain-payload', rawDecoded, 'plain-payload');
  const rawComplete = jwt.decode(rawToken, { complete: true });
  check(rawComplete.payload === 'plain-payload', rawComplete.payload, 'plain-payload');
  check(rawComplete.header.alg === 'HS256', rawComplete.header.alg, 'HS256');
  const numericToken = jwt.sign('123', secret);
  const numericDecoded = jwt.decode(numericToken);
  check(numericDecoded === '123', numericDecoded, '123');

  const invalidInputs = [
    ['not-a-jwt', 'not-a-jwt'],
    ['空字符串', ''],
    ['null', null],
    ['undefined', undefined],
    ['数字', 12345],
    ['两段点分', 'a.b'],
    ['无法解析头部', 'a.b.c'],
  ];
  for (const [label, input] of invalidInputs) {
    const outcome = getThrown(() => jwt.decode(input));
    check(!outcome.thrown, outcome.thrown ? outcome.error : 'ok', 'no throw');
    check(!outcome.thrown && outcome.value === null, outcome.thrown ? 'throw' : outcome.value, 'null');
  }

  check(typeof jwt.JsonWebTokenError === 'function', typeof jwt.JsonWebTokenError, 'function');
  check(typeof jwt.NotBeforeError === 'function', typeof jwt.NotBeforeError, 'function');
  check(typeof jwt.TokenExpiredError === 'function', typeof jwt.TokenExpiredError, 'function');
  const inner = new Error('inner-cause');
  const jwte = new jwt.JsonWebTokenError('boom', inner);
  check(jwte.name === 'JsonWebTokenError' && jwte.message === 'boom', jwte.name + '/' + jwte.message, 'JsonWebTokenError/boom');
  check(jwte.inner === inner, jwte.inner && jwte.inner.message, 'inner-cause');
  check(jwte instanceof Error && jwte instanceof jwt.JsonWebTokenError, jwte, 'Error+JsonWebTokenError');
  const date = new Date(1700000000 * 1000);
  const nbe = new jwt.NotBeforeError('jwt not active', date);
  check(nbe.name === 'NotBeforeError' && nbe.message === 'jwt not active', nbe.name + '/' + nbe.message, 'NotBeforeError/jwt not active');
  check(nbe.date === date, nbe.date && nbe.date.toISOString(), date.toISOString());
  check(nbe instanceof jwt.NotBeforeError && nbe instanceof jwt.JsonWebTokenError && nbe instanceof Error, nbe, 'NotBeforeError+JsonWebTokenError+Error');
  const tee = new jwt.TokenExpiredError('jwt expired', date);
  check(tee.name === 'TokenExpiredError' && tee.message === 'jwt expired', tee.name + '/' + tee.message, 'TokenExpiredError/jwt expired');
  check(tee.expiredAt === date, tee.expiredAt && tee.expiredAt.toISOString(), date.toISOString());
  check(tee instanceof jwt.TokenExpiredError && tee instanceof jwt.JsonWebTokenError && tee instanceof Error, tee, 'TokenExpiredError+JsonWebTokenError+Error');
}

module.exports = {
  'CASE-01': CASE_01,
  'CASE-02': CASE_02,
  'CASE-03': CASE_03,
  'CASE-04': CASE_04,
  'CASE-05': CASE_05,
  'CASE-06': CASE_06,
};

