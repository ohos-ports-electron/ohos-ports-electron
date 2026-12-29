# docs-ui 0.25.2 - Electron-OH / OpenHarmony port

Ports **@univerjs/docs-ui@0.25.2** to OpenHarmony PC as **@ohos-ports-electron/docs-ui@0.25.2-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@univerjs/docs-ui/v/0.25.2
- Locked registry tarball: https://registry.npmjs.org/@univerjs/docs-ui/-/docs-ui-0.25.2.tgz
- Baseline SHA256: `73daa2b34c0769711564dd6efe30304213dab33f3f82628d18d8e6d1525e3153`
- Candidate SHA256: `a603a72557f864d66709611d5c424e81f8ed6e084e358c5466b604870c9e1a3c`
- Frozen candidate: single-library project `E:\p2\docs-ui` (`.local/candidate/ohos-ports-electron-docs-ui-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (252 files: `lib/index.js`, `lib/facade.js`, `lib/index.css`, `lib/es/{index,facade}.js` plus 19 locale files, `lib/cjs/{index,facade}.js` plus 19 locale files, `lib/umd/{index,facade}.js` plus 19 locale files, `lib/locale/*` (19), `lib/types/**` with 164 declaration files, `LICENSE`, `README.md`) with a rewritten `package.json` and the identity rewrites in 8 `lib/` files. Runtime dependencies `@univerjs/core`, `@univerjs/docs`, `@univerjs/engine-render`, `@univerjs/ui`, `@univerjs/drawing`, `@univerjs/design` and `@univerjs/icons` plus the `react` and `rxjs` (>=7.0.0) peer dependencies are installed by npm from the registry and are not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 252-file inventory and the audited identity rewrites in the 8 builds, the ESM entry (package main / exports import) on every host and the CommonJS entry where require(esm) exists and the upstream dependency allows it (loader outcome reported: the @univerjs/icons 1.4.0 CommonJS build is not loadable), plugin identity and version, command ids, menu ids and schema keys, the exported surface, DOM-free utilities (document body to HTML, custom-block and table helpers, drawing-position conversion, table source generation), the 19 locale packs and the Docs UI facade mixin (createUniverDoc/getUniverDoc/getActiveDocument, FDocument identity and the edit-path helper) on a real Univer instance (the renderer's render registry is a no-op stand-in)).
- `patchs/`: `0001-ohos-docs-ui-metadata.patch` rewrites only `package.json` identity/metadata; `0002-ohos-docs-ui-identity.patch` carries the mandatory identity rewrites (facade self-imports in the ESM, CommonJS and UMD builds, inlined `UniverDocsUIPlugin.packageName` in the four index builds). No runtime patch: the reference adaptation changed no library source, and its build-entry patch only serves a monorepo rebuild, not the published build.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| electron34 | Electron-OH v34.8.6 | 6/6 x2 |
| electron37 | Electron-OH v37.2.0 | 6/6 x2 |
| electron40 | Electron-OH v40.0.1 | 6/6 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
