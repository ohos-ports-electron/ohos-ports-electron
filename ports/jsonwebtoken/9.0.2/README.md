# jsonwebtoken 9.0.2 - Electron-OH / OpenHarmony port

Ports **jsonwebtoken@9.0.2** to OpenHarmony PC as **@ohos-ports-electron/jsonwebtoken@9.0.2-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/jsonwebtoken/v/9.0.2
- Locked registry tarball: https://registry.npmjs.org/jsonwebtoken/-/jsonwebtoken-9.0.2.tgz
- Baseline SHA256: `9af68fd915ca9555035e5f0f3b6061e2e887d3bf56f39433ae0aa107bc8dde85`
- Candidate SHA256: `a4d9abb1d6a38f5f14d51d34443d4eceb24dfc78ffb1cb26818709daee5bb3d5`
- Frozen candidate: single-library project `E:\q\jsonwebtoken` (`.local/candidate/ohos-ports-electron-jsonwebtoken-9.0.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The candidate tarball contains 15 files:

- `index.js` (276 bytes): the CommonJS main entry, upstream `jsonwebtoken@9.0.2` bytes. Exports `sign`, `verify`, `decode`, `JsonWebTokenError`, `NotBeforeError` and `TokenExpiredError`.
- `decode.js` (767 bytes), `sign.js` (9350 bytes), `verify.js` (8612 bytes): upstream signing, verification and decoding entry modules (unchanged).
- `lib/asymmetricKeyDetailsSupported.js`, `lib/JsonWebTokenError.js`, `lib/NotBeforeError.js`, `lib/psSupported.js`, `lib/rsaPssKeyDetailsSupported.js`, `lib/timespan.js`, `lib/TokenExpiredError.js`, `lib/validateAsymmetricKey.js`: upstream runtime helpers (unchanged).
- `package.json`: rewritten npm identity/metadata (`@ohos-ports-electron/jsonwebtoken`, version `9.0.2-electron-oh.0`, description, keywords, repository pointing at `ports/jsonwebtoken/9.0.2`, unchanged runtime dependency ranges and `engines`); stored as `electron-oh/metadata/package.json`.
- `README.md` and `LICENSE`: upstream documentation and MIT license (unchanged).

Every file except `package.json` is byte-identical to the locked upstream tarball. The runtime dependencies are regular npm dependencies installed from the registry, not bundled into this npm package: `jws` 3.2.3, `jwa` 1.4.2, `safe-buffer` 5.2.1, `buffer-equal-constant-time` 1.0.1, `ecdsa-sig-formatter` 1.0.11, `lodash.includes` 4.3.0, `lodash.isboolean` 3.0.3, `lodash.isinteger` 4.0.4, `lodash.isnumber` 3.0.3, `lodash.isplainobject` 4.0.6, `lodash.isstring` 4.0.1, `lodash.once` 4.1.1, `ms` 2.1.3 and `semver` 7.8.6 resolve under the consumer's `node_modules` (in the device payload nested under `node_modules/@ohos-ports-electron/jsonwebtoken`). `electron-oh/package-inventory.json` is the per-file inventory checked by `build.py`.

## Why there is no runtime patch

This is a pure-JavaScript library with no native code and no platform-specific API: HMAC (HS256/384/512) and RSA/EC/RSA-PSS signing and verification use Node `crypto`; claims/time validation (exp, nbf, maxAge, clockTolerance, audience/issuer/subject/jwtid/nonce), async key callbacks, decode and the error hierarchy are upstream code. `index.js`, `decode.js`, `sign.js`, `verify.js` and `lib/*.js` are delivered unchanged from upstream `jsonwebtoken@9.0.2`; `patchs/` is empty and the port only rewrites `package.json` identity/metadata. The candidate was verified on all four frozen OpenHarmony runtimes with two cold starts per target.

This version is not yet published to npm; the first release is a maintainer-authenticated manual `npm publish` (`beta`, with `latest` also pointing at the version), and later trusted main pushes verify the same frozen bytes and tags (see `docs/RELEASING.md`).

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, replace `package.json` from `electron-oh/metadata/package.json`, require the empty patch list, check the packed file inventory, pack the candidate with npm and require the frozen candidate SHA256/integrity.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes, `latest`/`beta` tags and website `beta_version` (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, runtime dependency resolution, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate/publish preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs` and `electron-oh/tests/suite.cjs`: host regression on the installed candidate (not device evidence): identity, 15-file inventory, dependency resolution and the six scenarios below.
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks (no network or device execution).
- `electron-oh/release-evidence.json`: device verification summary bound to the candidate SHA256.
- `electron-oh/package-inventory.json` and `electron-oh/metadata/package.json`: packed file inventory and rewritten package metadata.
- `patchs/`: none; no source patch is required.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package. The `files/` staging copy, demos and full reports stay in the single-library project.

## Verification

Device verification used the single frozen candidate, two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 6/6 x2 (319 checks/run) |
| electron34 | Electron-OH v34.8.6 | 6/6 x2 (319 checks/run) |
| electron37 | Electron-OH v37.2.0 | 6/6 x2 (319 checks/run) |
| electron40 | Electron-OH v40.0.1 | 6/6 x2 (319 checks/run) |

The six device cases and the host smoke cover HS256/384/512 sign/verify/decode and algorithm whitelist (CASE-01), RSA/EC/RSA-PSS asymmetric sign/verify and key-size/key-type validation (CASE-02), claims exp/nbf/maxAge/clockTolerance/audience/issuer/subject/jwtid/nonce and string/Buffer payloads (CASE-03), async sign/verify callbacks and key-callback errors (CASE-04), invalid keys/payload/options/malformed tokens and none algorithm (CASE-05), and decode behavior, non-JSON payloads and error-class inheritance (CASE-06). Baseline is recorded not-run because the candidate JavaScript is byte-identical to upstream `jsonwebtoken@9.0.2` and only package metadata differs. Electron-OH 34/37/40 bundle a BoringSSL-based Node where `crypto.generateKeyPairSync('rsa-pss', ...)` raises `UNSUPPORTED_ALGORITHM`; the suite uses a static PKCS#8 RSA-PSS-2048 fixture with RSA-2048 fallback for PS256 coverage (test-method adjustment only; library source unchanged). Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs, reports and `handoff.json` stay in the single-library project and are bound by SHA256.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
