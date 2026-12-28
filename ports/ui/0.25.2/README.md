# ui 0.25.2 - Electron-OH / OpenHarmony port

Ports **@univerjs/ui@0.25.2** to OpenHarmony PC as **@ohos-ports-electron/ui@0.25.2-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@univerjs/ui/v/0.25.2
- Locked registry tarball: https://registry.npmjs.org/@univerjs/ui/-/ui-0.25.2.tgz
- Baseline SHA256: `2606175c218ad1b850cda7c61533fb23ecd55a5eea933570065872b16d9d424d`
- Candidate SHA256: `c1b77e8fdcbbdef0c98849bac352b997cd36efdc35b6c47e06bbc78c6f02cc81`
- Frozen candidate: single-library project `E:\p2\ui` (`.local/candidate/ohos-ports-electron-ui-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (237 files: `lib/index.js`, `lib/facade.js`, `lib/index.css`, `lib/es/{index,facade}.js` plus 19 locale files, `lib/cjs/{index,facade}.js` plus 19 locale files, `lib/umd/{index,facade}.js` plus 19 locale files, `lib/locale/*` (19), `lib/types/**` with 149 declaration files, `LICENSE`, `README.md`) with a rewritten `package.json` and the identity rewrites in 13 `lib/` files. Runtime dependencies `@univerjs/core`, `@univerjs/design`, `@univerjs/engine-render`, `@univerjs/icons`, `@wendellhu/redi` and `localforage` plus the `react`, `react-dom` and `rxjs` (>=7.0.0) peer dependencies are installed by npm from the registry and are not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 237-file inventory and the audited identity rewrites in the 13 builds/declarations, the ESM entry (package main / exports import) on every host and the CommonJS entry where require(esm) exists and the upstream dependency allows it (loader outcome reported: the @univerjs/icons 1.4.0 CommonJS build is not loadable), plugin identity and version, exported surface, DOM-free utilities (style parsing, span splitting, text trimming, plain-text table conversion, merge-data normalisation, menu config merging), shortcut enums, the 19 locale packs, the UI facade mixin on a real Univer instance and react-dom/server rendering of the label components through a real injector).
- `patchs/`: `0001-ohos-ui-metadata.patch` rewrites only `package.json` identity/metadata; `0002-ohos-ui-identity.patch` carries the mandatory identity rewrites (facade self-imports in the ESM, CommonJS and UMD builds, inlined `UniverUIPlugin.packageName` in the four index builds, five declaration files). No runtime patch: the reference adaptation changed no library source, and its build-entry patch only serves a monorepo rebuild, not the published build.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| electron34 | Electron-OH v34.8.6 | 7/7 x2 |
| electron37 | Electron-OH v37.2.0 | 7/7 x2 |
| electron40 | Electron-OH v40.0.1 | 7/7 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
