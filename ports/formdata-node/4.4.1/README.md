# formdata-node 4.4.1 - Electron-OH / OpenHarmony port

Ports **formdata-node@4.4.1** to OpenHarmony PC as **@ohos-ports-electron/formdata-node@4.4.1-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/formdata-node/v/4.4.1
- Locked registry tarball: https://registry.npmjs.org/formdata-node/-/formdata-node-4.4.1.tgz
- Baseline SHA256: `89ef68c1218e49930edf9e635bd3b2e7beb9e4fb9248171a38da56f14e468fc4`
- Candidate SHA256: `e5b6fe2647fb2f68f8652d2ef1136721b995e7d95056d13b30686cddfcb4e710`
- Frozen candidate: single-library project `E:\q\formdata-node` (`.local/candidate/ohos-ports-electron-formdata-node-4.4.1-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (45 files) with a rewritten `package.json`:

- `package.json`: npm identity/metadata (`@ohos-ports-electron/formdata-node`, `4.4.1-electron-oh.0`, description, repository, keywords, engines, exports map, runtime dependencies).
- `lib/cjs/*.js` (12 files) and `lib/cjs/package.json` (`{"type":"commonjs"}`): CommonJS build, including `index.js`, `FormData.js`, `Blob.js`, `File.js`, `fileFromPath.js`, `browser.js`, `isBlob.js`, `isFile.js`, `isFunction.js`, `isPlainObject.js`, `blobHelpers.js`, `BlobPart.js`, `deprecateConstructorEntries.js`.
- `lib/esm/*.js` (12 files) and `lib/esm/package.json` (`{"type":"module"}`): ESM build of the same modules.
- `lib/node-domexception.d.ts`: ambient declaration for `node-domexception`.
- `@type/*.d.ts` (13 files): published TypeScript declarations (`index`, `browser`, `fileFromPath`, `FormData`, `Blob`, `File`, `BlobPart`, `blobHelpers`, `isBlob`, `isFile`, `isFunction`, `isPlainObject`, `deprecateConstructorEntries`).
- `license` (MIT) and `readme.md` (upstream README): unchanged.

`lib/` (CJS + ESM), `@type/`, `lib/node-domexception.d.ts`, `license` and `readme.md` are byte-identical to the published upstream package; only `package.json` differs. The runtime dependencies `node-domexception@1.0.0` and `web-streams-polyfill@4.0.0-beta.3` stay regular npm dependencies installed from the registry; nothing is bundled into the package. `electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Why there is no runtime patch

This is a pure-JavaScript library with no native code and no platform API replacement: FormData/Blob/File semantics, Blob text/arrayBuffer/stream (web-streams-polyfill), File metadata, `fileFromPath`/`fileFromPathSync` disk reads (Node `fs`/`stream`/`path` core modules) and the browser conditional entry run unchanged on the Node runtime of Electron-OH and on standalone OpenHarmony Node. The local reference's only patch (`0001-ohos-formdata-build-entry.patch`) adds a Windows rebuild entry for TypeScript (`ttsc` fails on Node >= 24); it is not a runtime fix and is not needed because the published npm dist is functionally identical to the reference rebuild (which differs only by CRLF line endings). `patchs/` is therefore empty and this port republishes the published build unchanged.

This version is not yet published to npm; the first release is a maintainer-authenticated manual `npm publish` (`beta`, with `latest` also pointing at the version), and later trusted main pushes verify the same frozen bytes and tags (see `docs/RELEASING.md`).

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory, pack the candidate with npm and require the frozen candidate SHA256/integrity.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 45-file inventory, dependency resolution and the ten scenarios: FormData field management, Blob/File wrapping, instanceof/entries deprecation, contract errors, Blob parts/slice/stream, duck-typing, File metadata, fileFromPath reads, NotReadableError/ENOENT, exports/browser entry).
- `patchs/`: empty; no source patch is required.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package. The `files/` staging copy and full demos stay in the single-library project.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 10/10 x2 |
| electron34 | Electron-OH v34.8.6 | 10/10 x2 |
| electron37 | Electron-OH v37.2.0 | 10/10 x2 |
| electron40 | Electron-OH v40.0.1 | 10/10 x2 |

Baseline is recorded not-run because the 44 non-manifest files are byte-identical to upstream `formdata-node@4.4.1` and the runtime behaviour is unchanged. Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
