# xlsx 0.20.3 (SheetJS Community Edition) — Electron-OH / OpenHarmony port

Ports the published npm package **@e965/xlsx@0.20.3** (SheetJS Community Edition 0.20.3 release files) to
HarmonyOS PC / Electron-OH as **@ohos-ports-electron/xlsx@0.20.3-electron-oh.0**.

- Upstream npm baseline: https://www.npmjs.com/package/@e965/xlsx/v/0.20.3
- Locked registry tarball: https://registry.npmjs.org/@e965/xlsx/-/xlsx-0.20.3.tgz
- Baseline SHA256: `f93cd23533d5356f34d4b24ea48431f8cf8945d1ae1bd2045ab5d92163c82bb2`
- Candidate SHA256: `becd8e15aaf3b10e8d1b5fd883f81e7bd67e4f76a659b25cc0229d07c0a9f220`
- Frozen candidate tgz: single-library project `E:\p\sheetjs` (`.local/candidate/ohos-ports-electron-xlsx-0.20.3-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

Zero functional/source patches: every runtime and data file in the candidate is byte-identical to the
published @e965/xlsx@0.20.3 tarball. The only change is `package.json` identity/metadata, recorded as
[packages/0001-package-identity.patch](patchs/0001-package-identity.patch) and copied from
[electron-oh/metadata/package.json](electron-oh/metadata/package.json). The upstream package declares no
runtime dependencies, no lifecycle scripts and no native addons.

The npm tarball contains exactly 26 files; the exact paths and SHA256 values are in
[electron-oh/package-inventory.json](electron-oh/package-inventory.json).

- `package.json`, `README.md`, `CHANGELOG.md`, `LICENSE`, `bower.json`
- `xlsx.js` (CommonJS main; loads `./dist/cpexcel.js` at require time), `xlsx.mjs` (ESM), `xlsxworker.js`, `bin/xlsx.njs`
- `dist/cpexcel.js`, `dist/cpexcel.full.mjs`, `dist/cpexcel.d.ts`, `dist/LICENSE`
- `dist/xlsx.core.min.js`, `dist/xlsx.full.min.js`, `dist/xlsx.mini.min.js` and their source maps
- `dist/xlsx.extendscript.js`, `dist/xlsx.zahl.js`, `dist/xlsx.zahl.mjs`, `dist/zahl.d.ts`, `dist/shim.min.js`
- `types/index.d.ts`, `types/tsconfig.json`

`dist/cpexcel.js` must stay in the package: the CommonJS entry hard-requires it during load. The browser
UMD bundle `dist/xlsx.full.min.js` is loaded directly by the Electron renderer DOM-import case. No
Electron engine, HAP, SDK, runtime shim or signing material is part of this npm package.

## Recipe and build artifact

| File | Role | In npm tgz |
| --- | --- | --- |
| `build.sh` / `electron-oh/tools/build.py` | Download/verify locked baseline, apply metadata patch, npm pack, verify 26-file inventory | No |
| `publish.sh` / `electron-oh/tools/release.py` | Verify frozen bundle, four-target device evidence and already-published registry/catalog tags | No |
| `patchs/0001-package-identity.patch` | Audited package.json metadata-only patch | Applied to package.json |
| `patchs/ohpt-series.json` | Patch series/hash record | No |
| `electron-oh/metadata/package.json` | Target package identity copied/checked after patch | Copied to package.json |
| `electron-oh/inputs.lock.json` | Baseline/candidate hashes, repository identity, beta channel and required `latest`+`beta` tags | No |
| `electron-oh/package-inventory.json` | Exact per-file inventory (26 files) | No |
| `electron-oh/release-evidence.json` | Compact four-target/two-cold-start device evidence summary | No |
| `electron-oh/tools/release_channel.py` | Shared beta channel/candidate policy checker | No |
| `electron-oh/tests/smoke.cjs` | Host SheetJS regression on the frozen tgz (identity, round-trip, rendering, codepages, CFB, streaming) | No |
| `electron-oh/tests/release-contract.py` | Publication/channel rejection tests | No |

The build output `bundle/` contains `baseline.tgz`, staging, `candidate.tgz`, `manifest.json`; only
`candidate.tgz` is published. Do not repack during publication. `electron-oh/PACKAGE_README.md` is the
user-facing package README; the candidate keeps the upstream baseline `README.md` byte-identically.

## Verification

The frozen candidate was installed and executed on a HAD-W32 device (OpenHarmony-7.0.0.109, API 26,
aarch64) across all four required targets, two independent cold starts each:

| Target | Engine | Reported Node | Cases |
| --- | --- | --- | --- |
| node-24 | DevNode-OH Node 24.13.0 | 24.13.0 | 14/14 x2 |
| electron34 | Electron-OH v34.8.6-release | 20.18.1 | 15/15 x2 |
| electron37 | Electron-OH 37.2.0 | 22.17.0 | 15/15 x2 |
| electron40 | Electron-OH v40.0.1-release | 24.11.1 | 15/15 x2 |

CASE-01..14 run on standalone Node and Electron main; CASE-15 (DOM table import via
`table_to_sheet`/`table_to_book`/`sheet_add_dom`) runs in the real Electron renderer and is excluded on
standalone Node (no DOM). Electron-OH 40 reports `process.platform=ohos`; the raw log records 15/15 and the
report records the actual platform. Demos run with `--jitless`; SheetJS is pure JS and has no JIT/WASM
requirement. Baseline device matrix is recorded `not-run` because the runtime JavaScript is byte-identical
to the published baseline. Full signed HAPs, raw logs and per-case reports remain in `E:\p\sheetjs`.

## Publication

Channel is `beta` with required tags `latest` and `beta`; site uses `beta_version`. A new package needs a
maintainer-authenticated first `npm publish` and package-specific npm Trusted Publisher configuration for
this workflow (`xlsx-electron-oh.yml`, environment `npm-publish`, direct publish plus independent dist-tag
permission) before later OIDC releases. CI publish only verifies the same frozen bytes, tags and website
catalog for already-published versions; PR/fork/other-branch builds cannot upload. This preparation does
not itself claim publication; actual state is determined by npm/CI receipts.

See [electron-oh/README.md](electron-oh/README.md), [package/platform instructions](electron-oh/PACKAGE_README.md),
[repository releasing guide](../../../docs/RELEASING.md), and `../../.github/workflows/xlsx-electron-oh.yml`.
