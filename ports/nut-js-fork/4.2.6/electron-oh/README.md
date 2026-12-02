# nut-js-fork 4.2.6 — Electron-OH / HarmonyOS PC port

Port of `@nut-tree-fork/nut-js@4.2.6` (fork of nut.js, source commit
`0bcbcdc6d080c0fe007b8000a3915d4461a7685d`) to HarmonyOS PC.

## What is published

`@ohos-ports-electron/nut-js-fork@4.2.6-electron-oh.0` — a single self-contained
npm package (see `PACKAGE_README.md`). It bundles:

- the patched nut-js core (`dist/`), with `fetchFromUrl` using Node http/https
- the patched fork providers: `@nut-tree-fork/libnut` (OHOS branch in
  `import_libnut.js`), `@nut-tree-fork/default-clipboard-provider` (OHOS
  oh_pasteboard backend), `@nut-tree-fork/shared`, `@nut-tree-fork/provider-interfaces`
- the new `@nut-tree-fork/libnut-ohos` N-API backend (`native/node`,
  `native/electron-oh` ABI copies)
- the full transitive dependency closure under `node_modules/`

The loader (`libnut-ohos/lib/index.js`) resolves the native ABI by host and
tries each candidate path; on Electron-OH the electron ABI should also be placed
in `electron/libs/arm64-v8a/` by the consuming HAP.

## Recipe files

| file | role |
|---|---|
| `patchs/0001-ohos-native-provider.patch` | OHOS native provider + platform branches (the whole adaptation) |
| `electron-oh/tools/build.py` | reconstruct the deterministic npm tarball (baseline + patch + frozen device-verified archive) |
| `electron-oh/tools/release.py` | verify frozen bytes, recipe, device evidence; publish behind CI guards |
| `electron-oh/tools/build-libnut-ohos.cjs` | cross-compile `libnut_ohos.c` for node / electron-oh ABI (NDK clang) |
| `electron-oh/inputs.lock.json` | locked baseline, candidate, patches, native ABI hashes, dist-tags |
| `electron-oh/package-inventory.json` | full file hash inventory of the published candidate |
| `electron-oh/PACKAGE_README.md` | package README (goes into the npm tarball as README.md) |
| `electron-oh/release-evidence.json` | device verification summary binding the candidate |

## Rebuild (host)

```sh
# 1. compile patched core + build native ABIs (needs DevEco NDK + Electron-OH shim)
node electron-oh/tools/build-libnut-ohos.cjs --host node
node electron-oh/tools/build-libnut-ohos.cjs --host electron-oh
# 2. build the deterministic tarball (or pass --archive <baseline.tgz>)
python3 electron-oh/tools/build.py --port . --output /tmp/bundle
# 3. verify recipe/evidence and (optionally) publish
python3 electron-oh/tools/release.py verify --bundle /tmp/bundle
ENABLE_ELECTRON_OH_PUBLISH=1 python3 electron-oh/tools/release.py publish --bundle /tmp/bundle
```

`publish.sh` is the CI entry: it verifies by default and only publishes when
`ENABLE_ELECTRON_OH_PUBLISH=1` inside the trusted repo/main/environment.

## Device verification

Independent Node and Electron-OH 34 / 37 / 40 were verified on device
(HAD-W32, OpenHarmony) with two cold starts each; the same frozen candidate
bytes are published. See `release-evidence.json` and the single-library project
handoff in `E:\jsAdaptPublish\nutjs-fork-4.2.6\`.

## Notes / limits

- Electron-OH 40 self-reports `process.platform === "ohos"` (34/37/Node report
  `"openharmony"`); recorded as-is.
- Screen capture on the local debug chain returns ACL 201 (`CUSTOM_SCREEN_CAPTURE`
  not granted); the suite treats "reject with permission-family code" as pass.
  Real injection effect / screenshot ACL grant / clipboard-read success are
  release-chain / manual acceptance.
- `node_modules/` is bundled so the package installs and runs standalone on
  OHOS without fetching unpatched fork providers from the registry.
