# blocked-at 1.2.0 - Electron-OH / OpenHarmony port

Ports **blocked-at@1.2.0** to OpenHarmony PC as **@ohos-ports-electron/blocked-at@1.2.0-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/blocked-at/v/1.2.0
- Locked registry tarball: https://registry.npmjs.org/blocked-at/-/blocked-at-1.2.0.tgz
- Baseline SHA256: `16b40ac61e66d1aa85b449a270b734b1cd38ff4b9ecd2941fe58957929f97978`
- Candidate SHA256: `524cfaa2b827bc647a558bc7f7c1f1cd7ec80f596715487084609a6bc14ada46`
- Frozen candidate: single-library project `E:\q\blocked-at` (`.local/candidate/ohos-ports-electron-blocked-at-1.2.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The candidate tarball contains 16 files:

- `index.js` (2387 bytes): the CommonJS main entry, upstream `blocked-at@1.2.0` bytes. Exports a single function `(callback, options)` that hooks `async_hooks` and returns `{ stop() }`; supports `threshold`, `resourcesCap`, `trimFalsePositives` and `debug`.
- `package.json` (939 bytes): rewritten npm identity/metadata (`@ohos-ports-electron/blocked-at`, version `1.2.0-electron-oh.0`, description, repository pointing at `ports/blocked-at/1.2.0`, bugs, homepage, keywords, unchanged ISC license and upstream author/devDependencies); stored as `electron-oh/metadata/package.json`.
- `LICENSE` (1075 bytes) and `README.md` (4193 bytes): upstream documentation and ISC license (unchanged).
- `CONTRIBUTING.md` (1058 bytes) and `.travis.yml` (53 bytes): upstream files shipped in the published tarball (unchanged).
- `test/index.js` (1643 bytes), `test/resources.js` (735 bytes), `test/runtime.js` (301 bytes), `test/slowfunc.js` (271 bytes) and `test/cases/attribution.md` (95 bytes), `example.js` (809 bytes), `falsepositive.js` (332 bytes), `http.js` (457 bytes), `promise.js` (293 bytes), `recursive.js` (229 bytes): upstream test sources and fixtures shipped in the published tarball (unchanged).

Every file except `package.json` is byte-identical to the locked upstream tarball. There are no runtime dependencies; the library only uses Node core `async_hooks`, `process.hrtime()`, `Error.captureStackTrace` and `process._rawDebug`. `electron-oh/package-inventory.json` is the per-file inventory checked by `build.py`.

## Why there is no runtime patch

This is a pure-JavaScript library with no native code and no platform-specific API: event-loop blocking detection uses only Node core `async_hooks` hooks (`init`/`before`/`after`/`destroy`) plus high-resolution `process.hrtime()` timing. `index.js` is delivered unchanged from upstream `blocked-at@1.2.0`; the port only rewrites `package.json` identity/metadata. The candidate was verified on all four frozen OpenHarmony runtimes with two cold starts per target.

This version is not yet published to npm; the first release is a maintainer-authenticated manual `npm publish` (`beta`, with `latest` also pointing at the version), and later trusted main pushes verify the same frozen bytes and tags (see `docs/RELEASING.md`).

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, replace `package.json` from `electron-oh/metadata/package.json`, require the empty patch list, check the packed file inventory, pack the candidate with npm and require the frozen candidate SHA256/integrity.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes, `latest`/`beta` tags and website `beta_version` (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, empty dependency map and patch list, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate/publish preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`, `electron-oh/tests/suite.cjs` and `electron-oh/tests/fixtures/`: host regression on the installed candidate (not device evidence): identity, 16-file inventory and the six scenarios below.
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks (no network or device execution).
- `electron-oh/release-evidence.json`: device verification summary bound to the candidate SHA256.
- `electron-oh/package-inventory.json` and `electron-oh/metadata/package.json`: packed file inventory and rewritten package metadata.
- `patchs/`: none; no source patch is required.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package. The `files/` staging copy from the single-library build, demos and full reports stay in the single-library project.

## Verification

Device verification used the single frozen candidate, two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 6/6 x2 |
| electron34 | Electron-OH v34.8.6-release | 6/6 x2 |
| electron37 | Electron-OH 37.2.0 | 6/6 x2 |
| electron40 | Electron-OH v40.0.1-release | 6/6 x2 |

The six device cases and the host smoke cover default options returning `{ stop() }` with a clean string stack, `time > 20ms`, `details.type=Timeout`, `details.resource=undefined` and stop suppression (CASE-01); custom `threshold=50ms` (CASE-02); `trimFalsePositives=true` with a nested user `AsyncResource` (CASE-03); `resourcesCap=2` resource retention and undefined fallback (CASE-04); `stop()` lifecycle (CASE-05); and `options.debug` lifecycle/stack output on and off (CASE-06; device-node uses a real child process while Electron-OH uses the documented in-process fresh-load equivalent with stdout/_rawDebug tee because `process.execPath` is `/system/bin/appspawn` there). Baseline is recorded not-run because the candidate JavaScript is byte-identical to upstream `blocked-at@1.2.0` and only package metadata differs. Electron-OH 40 reports `platform=ohos` while node-24 / electron34 / electron37 report `openharmony`; all six cases passed on both cold starts for every target. Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs, reports and `handoff.json` stay in the single-library project and are bound by SHA256.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
