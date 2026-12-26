# engine-formula 0.25.2 (@univerjs/engine-formula) — Electron-OH / OpenHarmony port

Ports the published npm package **@univerjs/engine-formula@0.25.2** (Univer formula parsing, dependency graph, calculation engine and 511-function registry) to HarmonyOS PC / Electron-OH as **@ohos-ports-electron/engine-formula@0.25.2-electron-oh.0**.

- Upstream npm baseline: https://www.npmjs.com/package/@univerjs/engine-formula/v/0.25.2
- Locked registry tarball: https://registry.npmjs.org/@univerjs/engine-formula/-/engine-formula-0.25.2.tgz
- Baseline SHA256: `2936ce4dd934d86522a55b912b956d9ff553406b4b670c08f10385077f053b27`
- Candidate SHA256: `e26913e4c4d4cafc200d7a1776d5d72749d62ae4877cfbe8f74db6e54d4468bc`
- Frozen candidate tgz: single-library project `E:\p\engine-formula` (`.local/candidate/ohos-ports-electron-engine-formula-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The candidate contains exactly the 644 files of the published `@univerjs/engine-formula@0.25.2` tarball. Runtime/API bytes are unchanged except the mandatory identity rewrites described below; the app README is replaced by a port notice plus the upstream README.

- `package.json` (patch `0001-ohos-engine-formula-metadata.patch`: name, version, port description suffix, homepage/repository/bugs, `openharmony` provenance note)
- `README.md` (port notice prepended; exact inventory in [electron-oh/package-inventory.json](electron-oh/package-inventory.json))
- `LICENSE` (Apache-2.0, byte-identical)
- `lib/index.js`, `lib/facade.js` (ESM root/facade entries as published)
- `lib/es/index.js`, `lib/es/facade.js` (ESM build)
- `lib/cjs/index.js`, `lib/cjs/facade.js` (CommonJS build)
- `lib/umd/index.js`, `lib/umd/facade.js` (UMD build)
- `lib/types/**` (633 TypeScript declaration files, including `lib/types/facade/f-formula.d.ts`)

Mandatory runtime identity patch `0002-ohos-engine-formula-identity-runtime.patch` (no engine logic, formula, function or type semantics changed):

1. The upstream `lib/{,es/,cjs/,umd/}facade.js` files import/require the package by its own npm name (`@univerjs/engine-formula`). Once the package is renamed to `@ohos-ports-electron/engine-formula`, those internal self-imports must resolve to the new package name (Node package self-reference follows `package.json#name`). The same applies to the two imports in `lib/types/facade/f-formula.d.ts`.
2. The build inlines the package name into `UniverFormulaEnginePlugin.packageName` in `lib/index.js`, `lib/es/index.js`, `lib/cjs/index.js` and `lib/umd/index.js`; it is updated to `@ohos-ports-electron/engine-formula`. The inlined plugin `version` stays `0.25.2` because `@univerjs/core@0.25.2`'s plugin service compares it with the core version.

The reference source-workspace patch `patches/0001-ohos-build-entry-ohos-engine-formula.patch` was only needed to compile `lib/es`, `lib/cjs`, `lib/types` from the Univer source workspace; the published npm tarball already ships those exact built bytes. The only source-workspace inputs not required for the npm-baseline recipe are `source/packages/engine-formula/build-ohos-engine-formula.mjs` and the pnpm workspace build; no native addon, install script, NDK or shim is involved.

Runtime dependencies resolve from the public npm registry: `@univerjs/core@0.25.2`, `@univerjs/rpc@0.25.2`, `@flatten-js/interval-tree@1.1.3`, `decimal.js@^10.6.0`, their transitive dependencies and the `rxjs>=7.0.0` peer dependency. `@grpc/proto-loader`'s `yargs` transitive resolution is pinned to `17.7.2` in the demo/test dependency lock because the newer `17.7.3` publication references a missing `browser.d.ts`; candidate package bytes are untouched. No Electron engine, HAP, SDK, runtime shim or signing material is part of this npm package.

## Recipe and build artifact

| File | Role | In npm tgz |
| --- | --- | --- |
| `build.sh` / `electron-oh/tools/build.py` | Download/verify locked baseline, apply `0001` then `0002` with `--fuzz=0`, copy `PACKAGE_README.md`, deterministic PAX/gzip archive, assert 644-file inventory and candidate hash | No |
| `publish.sh` / `electron-oh/tools/release.py` | Verify frozen bundle/evidence/channel; trusted main-push publish or already-published byte/tag/catalog verification | No |
| `patchs/0001-ohos-engine-formula-metadata.patch` | Audited package.json identity/metadata patch vs locked baseline | Applied to package.json |
| `patchs/0002-ohos-engine-formula-identity-runtime.patch` | Audited self-import and plugin package-name rewrite | Applied to 9 lib files |
| `patchs/ohpt-series.json` | Patch series/hash record | No |
| `electron-oh/inputs.lock.json` | Baseline/candidate hashes, repository identity, beta channel + required `latest`/`beta` tags, patch list, 644-file inventory | No |
| `electron-oh/package-inventory.json` | Exact per-file SHA256 inventory | No |
| `electron-oh/PACKAGE_README.md` | Final package README (port notice + upstream README) | Copied to README.md |
| `electron-oh/release-evidence.json` | Compact four-target/two-cold-start device evidence summary | No |
| `electron-oh/tools/release_channel.py` | Shared beta channel/candidate policy checker | No |
| `electron-oh/tests/smoke.cjs` | Host regression after ordinary npm install of frozen tgz | No |
| `electron-oh/tests/release-contract.py`, `test_release_channel.py` | Publication guard and channel contract tests | No |

The build output `bundle/` contains `candidate.tgz` and `manifest.json`; only `candidate.tgz` is published and CI never repacks it.

## Verification

The frozen candidate was installed and executed on an OHOS device (OpenHarmony-7.0.0.109, aarch64; device id `A85E9AB10C8FA8BF26E0CA06B4110242C993871816F89DC5B9E14B790A54C3ED`) across all four required targets, two independent cold starts each:

| Target | Engine | Reported Node | Cases |
| --- | --- | --- | --- |
| node-24 | DevNode-OH Node 24.13.0 | 24.13.0 | 6/6 x2 |
| electron34 | Electron-OH v34.8.6-release | 20.18.1 | 6/6 x2 |
| electron37 | Electron-OH 37.2.0 | 22.17.0 | 6/6 x2 |
| electron40 | Electron-OH v40.0.1-release | 24.11.1 | 6/6 x2 |

All 6 core scenarios (92 checkpoints) run on standalone Node and in the Electron main process: CASE-01 lexer/parser/AST/interpreter/reference serialization/R1C1/value objects; CASE-02 dependency graph/workbook calculation/incremental and full recalculation/command events; CASE-03 all built-in function families (math, statistical, text/regex, lookup, date/time, financial, engineering, information, logical/lambda, database, compatibility, array/web); CASE-04 function registry/descriptions, custom and async custom functions, runtime register/unregister; CASE-05 defined names, super tables, hyperlinks, row filtering, other formula manager and feature calculation; CASE-06 Facade `FFormula` expression tree, calculation start/stop/status listeners, batch evaluation and dependency-tree queries. The Electron renderer is sandboxed (`contextIsolation:true`, `nodeIntegration:false`) and receives structured results over IPC: per case name, expected/actual, status, duration, error, checkpoints, summary counts, run id/PID, rerun all and per-case, full JSON view/export.

Conditions and limitations:

- Pure JavaScript; demos run with `--jitless` (no JIT/WASM requirement for this library).
- Electron-OH 34 embeds Node 20.18.1, which cannot auto-detect ESM syntax in the upstream type-less `.js` files and also cannot `require()` ESM-only dependency `lodash-es` through the CJS entry. On Electron 34 only, the demo main preloads an app-owned, byte-identical copy of candidate `lib/es` and its dependency closure with package metadata marked `type=module` (app `esm-node20/`), so the same candidate bytes execute through Node's ESM loader; Node 24 and Electron 37/40 load the delivered ESM entries directly. On this repo the standalone Node demo uses the CJS entry (Node 24 supports `require(esm)`).
- Electron-OH 40 reports `process.platform=ohos`; the report records the actual platform while 34/37 and standalone Node report `openharmony`.
- Baseline device matrix is recorded `not-run` because all candidate runtime JS bytes are identical to the published npm baseline except the audited identity/self-reference constants in patch `0002`; re-running the unchanged upstream runtime would only repeat the same assertions.
- Upstream demo pipeline metadata note: `yargs@17.7.2` is pinned for the installed dependency tree and dependency metadata (`types` for `rxjs`, etc.) is normalized only inside the demo production `source/` staging; candidate package bytes stay untouched and full source/file hashes are recorded in the provenance/locks.

## Publication

Channel is `beta` with required tags `latest` and `beta`; the website uses `beta_version`. A new package needs a maintainer-authenticated first `npm publish` and package-specific npm Trusted Publisher configuration for this workflow (`engine-formula-electron-oh.yml`, environment `npm-publish`, direct publish plus independent dist-tag permission) before later OIDC releases. CI publish only verifies the same frozen bytes, tags and website catalog for already-published versions; PR/fork/other-branch builds cannot upload. Actual publication state is determined by npm/CI receipts.

See [electron-oh/README.md](electron-oh/README.md), [package README](electron-oh/PACKAGE_README.md), [repository releasing guide](../../../docs/RELEASING.md) and [workflow](../../../.github/workflows/engine-formula-electron-oh.yml).
