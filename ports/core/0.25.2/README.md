# core 0.25.2 - Electron-OH / OpenHarmony port

Ports **@univerjs/core@0.25.2** to OpenHarmony PC as **@ohos-ports-electron/core@0.25.2-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@univerjs/core/v/0.25.2
- Locked registry tarball: https://registry.npmjs.org/@univerjs/core/-/core-0.25.2.tgz
- Baseline SHA256: `89ce68c4e07449a9952311ce7b9a122961380faf2fae1c38c6b70b2f10bc4112`
- Candidate SHA256: `9b3622223c8f6ff48235af52b38cac86b440d67056c5b87eea4cf3d7bfea6e4d`
- Frozen candidate: single-library project `E:\p2\core` (`.local/candidate/ohos-ports-electron-core-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (206 files: `lib/index.js`, `lib/facade.js`, `lib/es/{index,facade}.js`, `lib/cjs/{index,facade}.js`, `lib/umd/{index,facade}.js`, `lib/types/**` with 195 declaration files, `LICENSE`, `README.md`) with a rewritten `package.json` and the audited identity/guard rewrites in 18 `lib/` files. Runtime dependencies `@wendellhu/redi`, `async-lock`, `fast-diff`, `kdbush`, `lodash-es`, `nanoid`, `numfmt`, `ot-json1`, `rbush`, `@univerjs/protocol` and `@univerjs/themes` plus the `rxjs` (>=7.0.0) peer dependency are installed by npm from the registry and are not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 206-file inventory and audited rewrites, CommonJS entry (or ESM entry / Node 20 ESM hook), facade exports and FUtil singletons, Plugin identity, Univer instance services, workbook unit and command execution, document and rich-text models, navigator guards with OpenHarmony/ArkWeb detection, animation-frame and Blob URL fallbacks, image cache guard).
- `patchs/`: `0001-ohos-core-metadata.patch` rewrites only `package.json` identity/metadata; `0002-ohos-core-identity-runtime-guards.patch` carries the mandatory identity rewrites (facade self-imports in four runtime files, inlined `Plugin.packageName` in four builds, ten facade declaration imports) and the four audited DOM-boundary guards the reference adaptation proved (Image cache guard, OpenHarmony/ArkWeb detection with navigator guards, requestAnimationFrame fallback, Blob URL fallback) in the ESM, CommonJS and UMD builds.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 12/12 x2 |
| electron34 | Electron-OH v34.8.6 | 12/12 x2 |
| electron37 | Electron-OH v37.2.0 | 12/12 x2 |
| electron40 | Electron-OH v40.0.1 | 12/12 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
