# nut-js-fork 4.2.6

HarmonyOS PC / Electron-OH port of `@nut-tree-fork/nut-js@4.2.6` (fork of
[nut.js](https://nutjs.dev), source commit `0bcbcdc6d080c0fe007b8000a3915d4461a7685d`).

Published package: **`@ohos-ports-electron/nut-js-fork@4.2.6-electron-oh.0`**.

## Relationship: baseline, candidate, build handoff

- **Baseline** (`inputs.lock.json.baseline`): upstream `@nut-tree-fork/nut-js@4.2.6`
  npm tarball, sha256 `d7c7bfc5…`. Only compiled `dist/` is published; the OHOS
  adaptation lives in the monorepo source (see patch), so the baseline itself has
  no OHOS branch and cannot run on HarmonyOS.
- **Candidate** (`inputs.lock.json.candidate`): a single self-contained npm package
  `@ohos-ports-electron/nut-js-fork@4.2.6-electron-oh.0`, sha256 `9bcc738f4ddc8e932099908fce0b2e52e6efca1b57b743a0236682a97114ab0f`.
  It bundles the patched core `dist/`, the patched fork providers
  (`@nut-tree-fork/libnut`, `@nut-tree-fork/default-clipboard-provider`,
  `@nut-tree-fork/shared`, `@nut-tree-fork/provider-interfaces`), the new
  `@nut-tree-fork/libnut-ohos` N-API backend with **two ABI copies**
  (`native/node`, `native/electron-oh`), and the transitive dependency closure
  under `node_modules/` (declared via `bundleDependencies`, so `npm i` is
  self-contained and does not pull unpatched fork providers from the registry).
- **Build handoff**: the native addon is cross-compiled by
  `electron-oh/tools/build-libnut-ohos.cjs` (DevEco NDK clang). It is **not** part
  of the baseline tarball; it is added to the candidate under
  `node_modules/@nut-tree-fork/libnut-ohos/native/<host>/`.

The patch `patchs/0001-ohos-native-provider.patch` applies to the **monorepo source
tree** (`core/`, `providers/`) and is recorded as provenance; it is not re-applied
to the npm package root at pack time (the npm baseline has no `core/`/`providers/`).

## Recipe files

| path | role | into npm package |
|---|---|---|
| `patchs/0001-ohos-native-provider.patch` | full OHOS adaptation (provenance) | no |
| `electron-oh/tools/build.py` | reconstruct the deterministic tarball from locked baseline + frozen device-verified archive | no |
| `electron-oh/tools/release.py` | verify frozen bytes/recipe/evidence; publish behind CI guards | no |
| `electron-oh/tools/build-libnut-ohos.cjs` | cross-compile `libnut_ohos.c` (node/electron-oh ABI) | no (its output is shipped) |
| `electron-oh/tools/release_channel.py` | dist-tag/channel policy validator | no |
| `electron-oh/inputs.lock.json` | locked inputs, candidate identity, native ABI hashes, dist-tags | no |
| `electron-oh/package-inventory.json` | full file hash inventory of the candidate | no |
| `electron-oh/PACKAGE_README.md` | package README copied into the tarball as `README.md` | yes (as `README.md`) |
| `electron-oh/release-evidence.json` | device verification summary binding the candidate | no |
| `electron-oh/tests/release-contract.py` | bundle/inventory/native contract checks | no |

## Install / run

```sh
npm install @ohos-ports-electron/nut-js-fork
```

The loader (`libnut-ohos/lib/index.js`) selects the native ABI by
`process.versions.electron`. Independent Node loads `native/node/libnut_ohos.node`.
On Electron-OH, the consuming HAP should also place the electron ABI `.node`
(`native/electron-oh/libnut_ohos.node`) into `electron/libs/arm64-v8a/` so the
platform loader can dlopen it (the loader probes that location too).

## Build / publish

```sh
bash build.sh --output /tmp/bundle --archive /path/to/baseline.tgz   # reconstruct frozen candidate
python3 electron-oh/tools/release.py verify --bundle /tmp/bundle
ENABLE_ELECTRON_OH_PUBLISH=1 ELECTRON_OH_BUNDLE=/tmp/bundle bash publish.sh
```

CI: `.github/workflows/nut-js-fork-electron-oh.yml` (build → host compatibility →
OIDC publish on `main`). `build.py` reads the frozen device-tested archive from
`inputs.lock.json.candidate.archiveUrl` (or `OHPT_FROZEN_CANDIDATE`) so the
published bytes are byte-identical to the verified artifact.

## Verification

The same frozen candidate was verified on device (HAD-W32, OpenHarmony) with two
cold starts per target:

| target | result |
|---|---|
| independent Node | 40/40 ×2 |
| Electron-OH 34 | 44/44 ×2 |
| Electron-OH 37 | 44/44 ×2 |
| Electron-OH 40 | 44/44 ×2 |

See `electron-oh/release-evidence.json`. Full reports/logs live in the
single-library project.

## Install and test dependencies

The bundled `node_modules/` is the runtime closure (no separate install needed).
Test dependencies are minimal: the CI host regression only installs the candidate
tarball. There are no `preinstall`/`install`/`postinstall` lifecycle scripts.

## Limits

- Electron-OH 40 self-reports `process.platform === "ohos"` (34/37/Node report
  `"openharmony"`).
- Screen capture on the local debug chain returns ACL 201
  (`CUSTOM_SCREEN_CAPTURE` not granted); the suite treats "reject with
  permission-family code" as pass. Real injection effect / screenshot ACL grant /
  clipboard-read success are release-chain / manual acceptance.
- Window management family and `screen.highlight` are out of scope (no public OHOS
  cross-app window/overlay API); the native side throws an explicit error.

See also `.github/workflows/nut-js-fork-electron-oh.yml` and `docs/RELEASING.md`
in the repository root.
