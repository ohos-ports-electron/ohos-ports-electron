# electron-builder 27.0.0-alpha.15 — ohos-ports recipe notes

Frozen candidate `@ohos-ports-electron/electron-builder@27.0.0-alpha.15-electron-oh.0`
(sha256 `f0bd1fa3f214f2cdbca2315d3ca179d264eaceec2a3bcc599a18a9af8f6ec732`, 8,325 files,
integrity `sha512-czweSeFWm8RAcvEqxlj9kIB8AWiUdm5l7pR2rzgI+mYeT0vva5Ev6jFxd20LQK/+eeEIKKLLqj8pdJioL6b0Pg==`).

## Closure provenance

`closure.lock.json` is the production dependency graph of the *published* `electron-builder@27.0.0-alpha.15`:
the root package's ten dependencies, then every `dependencies` / `optionalDependencies` / non-optional
`peerDependencies` edge resolved the way npm resolves them (package-local `node_modules` first, then the hoisted
root), with 20 npm conflict copies kept at their nested paths. Every entry is an exact public-registry tarball
(`url` + `sha512` `integrity`); the builder downloads and verifies each tarball and never runs npm.

- 211 packages, 8,259 files. Added relative to a Windows install of the *local* monorepo build: `@types/debug`,
  `@types/ms`, `app-builder-lib/node_modules/{ci-info,ejs,minimatch,semver}`, `jake`, `async`, `filelist`,
  `picocolors`, `filelist/node_modules/minimatch{,/node_modules/brace-expansion{,/node_modules/balanced-match}}`
  and `electron-builder-squirrel-windows` (the required `app-builder-lib` peer).
- Nested `@aws-sdk/*/node_modules/@aws-sdk/nested-clients` copies are **not** included: their paths exceed the
  260-character limit of the HarmonyOS demo toolchain on Windows hosts. Those consumers resolve the hoisted
  `@aws-sdk/nested-clients@3.997.48` (one range, `^3.998.5`, would prefer a newer copy). AWS publishing paths
  are outside the verified roster (see the limitations in the package README).

## Reproducible build

`electron-oh/tools/build.py --port . --output <dir>` rebuilds the tarball from the locked baseline tgz and the 211
closure tarballs. Determinism: sorted USTAR members, `mtime 0`, `uid/gid 0`, upstream executable bits, gzip level 9
with `mtime 0`. With Python 3.12.10 / zlib 1.3.1 (the CI interpreter) the build reproduces the frozen sha256
exactly; another zlib (for example zlib-ng) produces different DEFLATE bytes for the same tree, so the builder then
downloads the frozen candidate from `candidate.archiveUrl`, verifies the lock hashes and accepts it only when the
extracted file tree is identical (recipe drift fails the build).

The B-01 patch is applied with a strict unified-diff applier that requires the exact context of the registry
`node_modules/app-builder-lib/dist/core.js`; the resulting file sha256 is part of the candidate inventory.

## Evidence

`release-evidence.json` binds the candidate sha256 to the two cold starts per target and points at the evidence
archive on the GitHub release `electron-builder-evidence-27.0.0-alpha.15-electron-oh.0`
(`electron-builder-27.0.0-alpha.15-electron-oh.0-device-evidence.tar.gz`, sha256
`2b4fb94b489e3a3d3169206105889991189a8313ea89608d70d341a4a0388240`). The archive holds the eight
`reports/{baseline,candidate}/<target>/report.json` documents, the mirrored raw logs and the production package
manifests. Device matrix: standalone DevNode-OH node 24.13.0 16/16 ×2, Electron-OH 37.2.0 8/8 ×2, Electron-OH 40.0.1
8/8 ×2; Electron-OH 34.8.6 is blocked by the upstream `engines.node >= 22.12.0` boundary (3/8 ×2 on baseline and
candidate alike) and is excluded from the required matrix by the maintainer decision of 2026-12-03.

The complete demos, signed HAPs and full reports live in the single-library project
`E:\jsAdaptPublish\electron-builder-27.0.0-alpha.15`. The first attempt (candidate built from the local monorepo
build plus B-01) is archived in `.local/attempt-1` of that project; it was replaced because it mixed
post-alpha.15 workspace-package builds into the 27.0.0-alpha.15 identity and lacked the upstream LICENSE, and its
recipe could not rebuild it.

## Demo payload adaptations (not part of the published tarball)

The device demos are assembled by `ohpt-agent` from a production-package provenance manifest plus payload
mappings (dependencies first, then the package-root entries; overlapping assembly targets are rejected). Three
adaptations exist only in that demo copy:

1. Dependency type declarations and source maps whose nested path exceeds the 260-character limit are removed
   (14 files) so the host Python extraction of the demo toolchain succeeds.
2. `yargs/browser.d.ts` (upstream yargs v17.7.3 tag) is added because yargs' registry tarball lacks the file its
   `exports` references and the production checker requires every entry target.
3. `tslib`'s `"./": "./"` subpath export is dropped because the checker rejects it as an entry target.

No runtime JavaScript, `package.json` identity, `LICENSE` or `README.md` differs between the demo payload and the
frozen candidate. Electron-OH 40 reports `process.platform === "ohos"`; the tool's v4 results step flags
`host_platform_mismatch` against its `openharmony` expectation, so the reports keep the tool verdict alongside the
measured platform (both runs completed with 8/8 assertions and distinct process ids).
