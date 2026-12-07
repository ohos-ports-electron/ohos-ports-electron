# @ohos-ports-electron/electron-builder — 27.0.0-alpha.15-electron-oh.0

Port of [electron-builder](https://www.npmjs.com/package/electron-builder) 27.0.0-alpha.15 (the upstream `next` channel) to HarmonyOS PC.

- **Upstream**: `electron-builder@27.0.0-alpha.15` — baseline tarball sha256 `96e89c5a4efeff46d7d82fccc09a7bc222b937513e79e180de0bc36f899455e2`, MIT.
- **Target**: `@ohos-ports-electron/electron-builder@27.0.0-alpha.15-electron-oh.0` — frozen candidate sha256 `f0bd1fa3f214f2cdbca2315d3ca179d264eaceec2a3bcc599a18a9af8f6ec732`, 8,325 files.
- **Delivery**: one self-contained tarball. `npm install` yields the `electron-builder` CLI, `install-app-deps` and the programmatic API without resolving an unpatched dependency tree from the registry.

## What the npm tarball contains

Everything is the published 27.0.0-alpha.15 content except the identity metadata, the README and the B-01 patch.

| group | files | notes |
| --- | --- | --- |
| package root (`dist/**`, `cli.js`, `install-app-deps.js`, `assert-node-version.js`, `package.json`, `LICENSE`, `README.md`) | 66 | baseline files verbatim (including the upstream TypeScript declarations and source maps and the upstream MIT `LICENSE`); `package.json` carries the port name/version/repository/bugs and `publishConfig {tag: beta, access: public}`; `README.md` is `electron-oh/PACKAGE_README.md` |
| production closure under `node_modules/` | 8,259 | the 211 exact registry tarballs of `electron-oh/closure.lock.json`, extracted verbatim (20 of them are npm conflict copies nested below their consumer, e.g. `cross-spawn/node_modules/isexe@2`, `filelist/node_modules/minimatch@5`, `pkijs/node_modules/@noble/hashes@1`); `app-builder-lib/dist/core.js` additionally carries the B-01 patch |

The package still declares the upstream direct dependency ranges (`app-builder-lib`, `builder-util`, `builder-util-runtime`, `chalk`, `ci-info`, `dmg-builder`, `electron-publish`, `fs-extra`, `simple-update-notifier`, `yargs`); a consumer install resolves those at its own `node_modules`, while the package's own imports resolve the bundled copies first. Nothing runs at install time (no lifecycle scripts).

**Functional difference from upstream**: `patchs/0001-B01-platform-mapping.patch` makes `Platform.fromString` in `app-builder-lib/dist/core.js` map `process.platform === "openharmony"` (DevNode-OH node, Electron-OH 34/37) and `"ohos"` (Electron-OH 40) to `Platform.LINUX`, so a build without an explicit `--linux/--win/--mac` resolves a target instead of throwing `Unknown platform: openharmony`.

## Recipe files (not published)

| file | role |
| --- | --- |
| `build.sh` | builds the frozen candidate: `python3 electron-oh/tools/build.py --port . --output <dir> [--archive <baseline-tgz>]` |
| `electron-oh/tools/build.py` | reproducible builder: downloads the locked baseline (sha256 + sha512 verified) and every closure tarball (registry sha512 verified), applies the patch with a strict unified-diff applier, rewrites the package identity, packs deterministically (sorted USTAR, mtime 0, uid/gid 0, upstream exec bits, gzip level 9, mtime 0). When a rebuild on another platform produces different gzip bytes, it downloads the frozen candidate (`candidate.archiveUrl`), verifies the lock hashes and accepts it only if the file tree is identical |
| `electron-oh/closure.lock.json` | 211 registry tarballs (`path`, `name`, `version`, `url`, `integrity`) of the production closure |
| `electron-oh/inputs.lock.json` | locked baseline and candidate identity/integrity, the patch hash, the closure hash and the required dist tags |
| `electron-oh/package-inventory.json` | per-file sha256 of the frozen candidate (8,325 files) |
| `patchs/0001-B01-platform-mapping.patch` | the B-01 platform mapping, applied to the registry `app-builder-lib/dist/core.js` |
| `electron-oh/PACKAGE_README.md` | source of the tarball `README.md` |
| `publish.sh` + `electron-oh/tools/release.py` | verify the frozen bytes, recipe and device evidence; run the host regression; publish behind the CI guards (repo/main/environment, `id-token`) |
| `electron-oh/tools/release_channel.py` | shared release-channel checker (`check`, `run-publish`, `check_tag_write`, `verify`); the upload and every tag write go through it |
| `electron-oh/tests/host-suite.cjs` | 14 host cases / 71 checks: identity, API exports, platform mapping, config schema, ASAR, update keys, migrate, CLI help/version, `build --dir`, default-platform planning under a simulated `openharmony`/`ohos` `process.platform`, invalid config, clear-cache, sign/verify manifest, migrate-schema |
| `electron-oh/tests/release-contract.py` | 19 synthetic publication-control tests (guards, channel policy, argv validation, tag writes, already-published, evidence binding) |
| `electron-oh/release-evidence.json` | device evidence summary bound to the candidate sha256 |
| `electron-oh/README.md` | closure composition, evidence layout and the demo-toolchain notes |

No recipe, test, evidence, demo, HAP, runtime, SDK or signing material is part of the npm tarball.

## Device verification (HAD-W32, Huawei MateBook Pro, OpenHarmony-7.0.0.109, API 26, aarch64)

Two cold starts per target, same frozen candidate:

| target | result |
| --- | --- |
| standalone DevNode-OH node 24.13.0 | **16/16 ×2** (8 library API + 8 CLI cases) |
| Electron-OH 37.2.0 (Node 22.17.0) | **8/8 ×2** (library API) |
| Electron-OH 40.0.1 (Node 24.11.1) | **8/8 ×2** (library API) |
| Electron-OH 34.8.6 (Node 20.18.1) | **blocked, 3/8 ×2** — upstream engine floor |

Electron-OH 34 embeds Node 20.18.1 while electron-builder v27 is pure ESM and requires `engines.node >= 22.12.0`; the unpatched baseline fails identically, so the port patch cannot help. Per the maintainer decision of 2026-12-03 (the same boundary as `typeorm` 1.1.2 in this repository) Electron-OH 34 is outside the required matrix; its baseline/candidate reports are kept as blocked evidence. Use Electron-OH 37/40 or the standalone node.

The reports, the mirrored raw logs and the production manifests are in the evidence release
`electron-builder-evidence-27.0.0-alpha.15-electron-oh.0` (see `electron-oh/release-evidence.json`). The complete demos, signed HAPs and the full logs stay in the single-library project `E:\jsAdaptPublish\electron-builder-27.0.0-alpha.15` (archived attempt 1 in `.local/attempt-1`).

Verified scope: package identity/exports, platform mapping and `Platform.current`, config parsing/schema validation, ASAR pack/list/extract, `build --dir` with ASAR/unpacked content, update key generation, update manifest sign/verify, schema migration, cache directory resolution, CLI entry/help/version. Installer creation, code signing, native rebuild and publishing providers are not verified on HarmonyOS PC (they need platform toolchains/binaries the port does not provide).

## Release pipeline

`.github/workflows/electron-builder-electron-oh.yml` builds the candidate once (Linux python 3.12), runs the 19 release-contract tests, binds the recipe hashes, verifies the frozen bytes and device evidence, and hands the artifact to a Node 22.17.0 / 24.11.1 / 24.13.0 host-install matrix. Only a push to `main` in the `npm-publish` environment may publish the same frozen tgz (`--tag beta`), then verify both `latest` and `beta` against the registry. The workflow name is registered in `pages-deploy.yml` so the site refreshes after a publish. The package-specific npm Trusted Publisher must allow direct publish and independent dist-tag writes for this exact workflow.

Publication status: **prepared, first publication pending** (the package does not exist on npm yet at the time of this change; the first upload requires the maintainer's browser-authenticated publish, subsequent ones use OIDC).

See [docs/RELEASING.md](../../../docs/RELEASING.md) and [electron-oh/README.md](electron-oh/README.md).
