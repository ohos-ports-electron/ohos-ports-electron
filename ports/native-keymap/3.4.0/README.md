# native-keymap 3.4.0 — Electron-OH port

Port of [`native-keymap`](https://www.npmjs.com/package/native-keymap) `3.4.0` (Microsoft, MIT,
source-only N-API addon) to HarmonyOS PC / Electron-OH. Published identity:
`@ohos-ports-electron/native-keymap@3.4.0-electron-oh.0`.

## Package contents (29 files)

| File(s) | Source | Role |
| --- | --- | --- |
| `index.js` | baseline + `patchs/0002` | dual-ABI addon selection (`openharmony`/`ohos` vs other platforms) |
| `src/`, `binding.gyp`, `deps/`, `index.d.ts`, `License.txt`, `ThirdPartyNotices.txt`, `SECURITY.md`, `PoliCheckExclusions.xml` | baseline (unchanged) + `patchs/0001` | OHOS lightweight native backend sources and upstream declarations/license |
| `build/Release/keymapping.node` | **built** (`electron-oh/tools/build-addon.cjs`, device-node ABI) | loaded by standalone OpenHarmony Node and node child processes |
| `electron-oh/keymapping.node` | **built** (Electron-OH ABI: libshim.a + HIDE_NAPI_AND_UV) | loaded by Electron-OH main and worker threads from the HAP native library directory |
| `scripts/install.cjs` | `patchs/0003` | openharmony/ohos: skip node-gyp (prebuilt present); other platforms: node-gyp rebuild |
| `README.md` | `electron-oh/PACKAGE_README.md` | port README (upstream README kept as `README.upstream.md`) |
| `package.json` | baseline + `patchs/0003` | distribution identity, files whitelist, repository |

## Recipe files

| File | Role |
| --- | --- |
| `patchs/0001-ohos-lightweight-native-backend.patch` | OHOS backend: `binding.gyp` `OS=="ohos"` branch, `src/keymapping.cc` (`node_api.h` + silent-subscription guard), new `src/keyboard_ohos.cc` |
| `patchs/0002-electron-oh-addon-load-path.patch` | `index.js` selects the device-node or the Electron-ABI addon by host |
| `patchs/0003-electron-oh-package.patch` | distribution metadata + `scripts/install.cjs` |
| `electron-oh/tools/build-addon.cjs` | cross-compile both addons from the patched sources (DevEco NDK clang++, `-ffile-prefix-map` for reproducible bytes) |
| `electron-oh/tools/build.py` | deterministic tarball: locked baseline + patches + prebuilt addons + PACKAGE_README |
| `electron-oh/tools/release.py`, `release_channel.py` | verify frozen bytes/recipe/device evidence; publish behind CI guards |
| `electron-oh/tests/` | host install/identity regression + release contract |
| `electron-oh/inputs.lock.json` | locked baseline, candidate, patches, native ABI hashes, dist-tags |
| `electron-oh/package-inventory.json` | full file hash inventory of the published candidate |
| `electron-oh/release-evidence.json` | device verification summary binding the candidate |

The upstream `binding.gyp` still compiles X11 / Cocoa / Windows backends on their own platforms; the
OHOS backend is added without touching them.

## Rebuild (host)

```sh
# 1. compile the two addons (needs DevEco SDK + Electron-OH napi library)
DEVECO_SDK_HOME="<DevEco sdk>" node electron-oh/tools/build-addon.cjs --source <patched-package-root> --out <native-out>
# 2. build the deterministic tarball
python3 electron-oh/tools/build.py --port . --output <bundle> --archive <baseline.tgz> --native <native-out>
# 3. verify recipe/evidence and (optionally) publish
python3 electron-oh/tools/release.py verify --bundle <bundle>
ENABLE_ELECTRON_OH_PUBLISH=1 python3 electron-oh/tools/release.py publish --bundle <bundle>
```

`build.sh` runs the same steps with the recipe's native-dir/URL convention; `publish.sh` is the CI
entry and verifies by default, publishing only inside the trusted repo/main/environment.

## Device verification

Independent DevNode-OH Node 24.13.0 and Electron-OH 34.8.6 / 37.2.0 / 40.0.1 were verified on a
HAD-W32 device (OpenHarmony 7.0.0.109, API 26, arm64) with two cold starts per target on the frozen
candidate (`3.4.0-electron-oh.0`, tgz sha256
`4b8217079a3e4ae5813f53ac0d295b5edc24b9be10cc9859201329cb1c6268d7`): **10/10 each**. The unmodified
upstream package cannot build on the device (no X11/xkbfile, no node-gyp toolchain) and its API
returns JavaScript fallback values (3/10 on the same roster). Evidence summary:
`electron-oh/release-evidence.json`; full reports and the single-library handoff in
`E:\jsAdaptPublish\native-keymap-3.4.0\`.

## Notes / limits

- Electron-OH 40 self-reports `process.platform === "ohos"` (34/37/Node report `"openharmony"`).
- Electron-OH 34/37/40 worker threads report `process.versions.electron`, so the Electron-ABI addon
  is selected there too.
- The device demo runs with `--jitless`; native-keymap does not need JIT/WASM.
- The OHOS backend returns the documented "layout could not be read" results (`getKeyMap -> {}`,
  `getCurrentKeyboardLayout -> null`, `getKeyboardBackends/isISOKeyboard -> undefined`, silent
  subscription).
