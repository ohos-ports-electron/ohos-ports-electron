# native-keymap 3.4.0 — build / release notes

## What is published

`@ohos-ports-electron/native-keymap@3.4.0-electron-oh.0` — the upstream source-only N-API addon
with an OHOS lightweight native backend, shipped prebuilt for two ABIs:

- `build/Release/keymapping.node` — device-node ABI (`napi_*` left undefined, resolved by the host
  Node), used by standalone OpenHarmony Node.js and node child processes.
- `electron-oh/keymapping.node` — Electron-OH ABI (N-API shim `libshim.a` linked,
  `HIDE_NAPI_AND_UV`, no undefined `napi_*`), loaded by Electron-OH main/worker threads from the HAP
  native library directory (consuming HAPs copy it to `libs/arm64-v8a/`, installed below
  `/data/storage/el1/bundle/`).

`index.js` selects the addon by host; Linux/macOS/Windows keep the upstream `node-gyp` build.

## Recipe files

| file | role |
| --- | --- |
| `patchs/0001-ohos-lightweight-native-backend.patch` | the whole native adaptation (binding.gyp + keymapping.cc + keyboard_ohos.cc) |
| `patchs/0002-electron-oh-addon-load-path.patch` | dual-ABI addon selection in index.js |
| `patchs/0003-electron-oh-package.patch` | package identity + install entry |
| `electron-oh/tools/build-addon.cjs` | NDK clang++ cross-compile of both addons from the patched sources |
| `electron-oh/tools/build.py` | deterministic npm tarball (baseline + patches + prebuilt addons + PACKAGE_README) |
| `electron-oh/tools/release.py` + `release_channel.py` | verify frozen bytes/recipe/device evidence; publish behind CI guards |
| `electron-oh/inputs.lock.json` | locked baseline / candidate / patch / native hashes + channel |
| `electron-oh/package-inventory.json` | file inventory of the published candidate |
| `electron-oh/release-evidence.json` | device evidence summary |
| `electron-oh/PACKAGE_README.md` | the README.md that ships in the tarball |

## Rebuild / release (host)

```sh
# 1. native addons (DevEco SDK + Electron-OH 37.2.0 napi library headers + libshim.a)
DEVECO_SDK_HOME=<sdk> node electron-oh/tools/build-addon.cjs --source <patched package root> --out <native-out>
# 2. deterministic tarball
python3 electron-oh/tools/build.py --port . --output <bundle> --archive <baseline.tgz> --native <native-out>
# 3. verify, then (CI, trusted context only) publish
python3 electron-oh/tools/release.py verify --bundle <bundle>
ENABLE_ELECTRON_OH_PUBLISH=1 python3 electron-oh/tools/release.py publish --bundle <bundle>
```

`publish.sh`/`build.sh` are the CI wrappers. Publication requires the trusted
`ohos-ports-electron/ohos-ports-electron` repo, a push to `main`, the `npm-publish` environment and
npm OIDC; it uploads the exact frozen tgz (never re-packs) and verifies `latest` + `beta`.

## Device verification

Two cold starts per target on HAD-W32 (OpenHarmony 7.0.0.109, API 26, arm64) through the public API
in the main thread and a worker thread — candidate 10/10 on DevNode-OH 24.13.0 and Electron-OH
34.8.6 / 37.2.0 / 40.0.1; baseline 3/10 (the upstream package cannot build on the device). See
`release-evidence.json` and `E:\jsAdaptPublish\native-keymap-3.4.0\`.
