# sheets 0.25.2 - Electron-OH / OpenHarmony port

Ports **@univerjs/sheets@0.25.2** to OpenHarmony PC as **@ohos-ports-electron/sheets@0.25.2-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@univerjs/sheets/v/0.25.2
- Locked registry tarball: https://registry.npmjs.org/@univerjs/sheets/-/sheets-0.25.2.tgz
- Baseline SHA256: `5f3f972b3e581e37e85b0422eff22da877349d1d10a43cf9a031f5370f8a9bf1`
- Candidate SHA256: `2a62e51286ec0b9198626ad94f2729c454b08765476983e3c59e62b781aebf67`
- Frozen candidate: single-library project `E:\p2\sheets` (`.local/candidate/ohos-ports-electron-sheets-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (377 files: `lib/index.js`, `lib/facade.js`, `lib/es/{index,facade}.js` plus 19 locale files, `lib/cjs/{index,facade}.js` plus 19 locale files, `lib/umd/{index,facade}.js` plus 19 locale files, `lib/locale/*` (19), `lib/types/**` with 290 declaration files, `LICENSE`, `README.md`) with a rewritten `package.json` and the audited identity/getUrl-guard rewrites in 19 `lib/` files. Runtime dependencies `@univerjs/core`, `@univerjs/engine-formula`, `@univerjs/engine-render`, `@univerjs/protocol` and `@univerjs/rpc` plus the `rxjs` (>=7.0.0) peer dependency are installed by npm from the registry and are not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 377-file inventory and audited rewrites, CommonJS entries (or ESM entries with the Node 20 load hook) and the ESM entries, plugin identity, Univer instance with formula and sheets plugins, workbook facade (values, styles, undo/redo, command execution), getUrl host guard, locales).
- `patchs/`: `0001-ohos-sheets-metadata.patch` rewrites only `package.json` identity/metadata; `0002-ohos-sheets-identity-get-url-guard.patch` carries the mandatory identity rewrites (facade self-imports in the ESM, CommonJS and UMD builds, inlined `UniverSheetsPlugin.packageName` in the three index builds, eleven facade declaration imports) and the one audited source change the reference adaptation proved (`FWorkbook.getUrl()` returns an empty string when the host has no `location` global) in the ESM, CommonJS and UMD facade builds.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 10/10 x2 |
| electron34 | Electron-OH v34.8.6 | 10/10 x2 |
| electron37 | Electron-OH v37.2.0 | 10/10 x2 |
| electron40 | Electron-OH v40.0.1 | 10/10 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
