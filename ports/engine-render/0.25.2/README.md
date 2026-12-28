# engine-render 0.25.2 - Electron-OH / OpenHarmony port

Ports **@univerjs/engine-render@0.25.2** to OpenHarmony PC as **@ohos-ports-electron/engine-render@0.25.2-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@univerjs/engine-render/v/0.25.2
- Locked registry tarball: https://registry.npmjs.org/@univerjs/engine-render/-/engine-render-0.25.2.tgz
- Baseline SHA256: `8051397e9a2367f7dd98cb2bba58b20bc350661799df130e62bf07567ad2a148`
- Candidate SHA256: `b5e35db3921ff4644a35186ea4a21f5f17e5e3c7e966e90b3a89971a748f8db7`
- Frozen candidate: single-library project `E:\p2\engine-render` (`.local/candidate/ohos-ports-electron-engine-render-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (388 files: `lib/es/index.js` with 77 language hyphenation pattern chunks, `lib/cjs/index.js` with 77 chunks, `lib/umd/index.js`, `lib/types/**` with 228 declaration files, `LICENSE`, `README.md`) with a rewritten `package.json` and the identity rewrite in the three index builds. Runtime dependencies `@floating-ui/dom`, `@floating-ui/utils`, `cjk-regex`, `franc-min`, `opentype.js` and `@univerjs/core` plus the `rxjs` (>=7.0.0) peer dependency are installed by npm from the registry and are not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 388-file inventory and the audited identity rewrite in the three builds, CommonJS entry (or ESM entry with the Node 20 hooks) and the ESM entry, plugin identity, DOM-free geometry and document model APIs, and the roster scenarios (engine/scene/viewport/rect rendering with recorded Canvas 2D calls, hit testing, picking and input dispatch, render loop, font cache, Univer workbook spreadsheet skeleton and component, slide navigation and thumbnail) against a recording Canvas 2D stand-in).
- `patchs/`: `0001-ohos-engine-render-metadata.patch` rewrites only `package.json` identity/metadata; `0002-ohos-engine-render-identity.patch` carries the mandatory identity rewrite (the inlined `UniverRenderEnginePlugin.packageName` in the ESM, CommonJS and UMD builds). No runtime patch: the reference adaptation changed no library source, and its build-entry and publish-exports patches only serve a monorepo rebuild, not the published build. The identity patch is large only because the UMD build is one minified line (a one-token change re-emits that line); the audited form of the rewrite is the three literal rules in the port recipe notes.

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
