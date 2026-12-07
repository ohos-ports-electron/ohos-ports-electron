# better-sqlite3-multiple-ciphers 13.2.0 for Electron-OH

Upgrades the existing 13.0.4-beta.0 port to upstream 13.2.0. The frozen release
candidate is `@ohos-ports-electron/better-sqlite3-multiple-ciphers@13.2.0-electron-oh.0`.
The release workflow publishes only after all checks; consult npm and Actions
for actual publication state rather than treating this recipe as a receipt.

```sh
npm install @ohos-ports-electron/better-sqlite3-multiple-ciphers@electron-oh
```

The user's selected channels are `latest` and `electron-oh`; `beta` is preserved.
The exact instruction and source are in `electron-oh/channel-override.json`.

## npm contents

The complete file-by-file SHA256 inventory is
[electron-oh/package-inventory.json](electron-oh/package-inventory.json).
The frozen tarball contains 80 files:

- `(root)`: 8 files.
- `deps`: 9 files.
- `lib`: 23 files.
- `prebuilds`: 11 files.
- `src`: 24 files.
- `third_party`: 5 files.

`lib/` retains the upstream JS APIs with the OHOS default loader patch. `src/`
contains the native source and object-holder reference compatibility patch;
`deps/` retains SQLite3MultipleCiphers source/configuration. `prebuilds/` retains
all upstream Linux/macOS/Windows assets (the upstream Node >=22 requirement),
and adds separate arm64 OHOS Node and Electron addons plus the test extension.
`install.cjs` selects bundled OHOS/host binaries and retains source-build fallback
on unsupported hosts, avoiding implicit compilation on supported targets.
Root metadata/types/license remain; README.upstream.md preserves upstream docs.
`native-manifest.json` records compiled source/header/output hashes. `third_party/`
contains the Node/node-addon-api/NDK and generated-forwarder notices.

## Recipe files and responsibilities

- `electron-oh/tools/fetch-inputs.py`: fetch/hash-check declared archives; not npm contents.
- `build.sh` and `electron-oh/tools/build.py`: verify locked inputs, apply patches,
  copy native outputs, create a deterministic tarball and reject any byte change.
- `patchs/0001-*`: package identity and default OHOS loader; applied to package files.
- `patchs/0002-*`: primitive references through owned arrays for Node-API 8;
  applied to distributed source and before native compilation.
- `electron-oh/PACKAGE_README.md`: copied to npm README.md; the upstream README
  is copied to README.upstream.md. This root recipe README is **not** in the package.
- `electron-oh/licenses/*`: copied to npm third_party/. `native-manifest.json`
  from the locked native archive is copied into npm unchanged.
- `electron-oh/inputs.lock.json`, `native-inputs.lock.json`, `package-inventory.json`:
  input/output contracts; not included as recipe files in npm.
- `electron-oh/tools/build-native.py`, `napi-forwarders.cpp`: native rebuild tool
  and generated N-API forwarding source; source inputs only, not npm JS entrypoints.
- `publish.sh`, `electron-oh/tools/release.py`, `release_channel.py`: disabled by
  default; verify current recipe, frozen bytes and device archive before guarded
  GitHub-main OIDC publication and tag convergence. They never repack for upload.
- `electron-oh/tests/*`: host functional regressions, installation dependency lock,
  shared device assertion source and release rejection checks; not npm contents.
- `electron-oh/release-evidence.json`: exact archive/report/candidate hashes and
  observed device matrix; not runtime code and not a substitute for fresh device CI.
- `electron-oh/channel-override.json`, `electron-oh/README.md`: channel authorization
  evidence and build/release instructions; not npm contents.

The sole installation dependency is upstream `node-addon-api` (^8.0.0), resolved
to 8.9.2 in the test lock. The test package-lock is the resolved
ordinary npm install graph for this candidate, separate from the native input lock.

The local build artifact directory contains candidate.tgz, its per-file manifest,
recipe hashes and CI identity. Those handoff files are not files inside npm.
Electron engines, SDKs, HAPs, credentials and the full demos are excluded from npm
and from this repository contribution. Signed HAP delivery remains in the adaptation
project; the public evidence archive excludes signing materials and raw UI dumps.

See [recipe instructions](electron-oh/README.md),
[repository releasing guide](../../../docs/RELEASING.md) and
[workflow](../../../.github/workflows/better-sqlite3-multiple-ciphers-electron-oh.yml).
