# @ohos-ports-electron/native-keymap (HarmonyOS PC / Electron-OH port)

[`native-keymap`](https://www.npmjs.com/package/native-keymap) `3.4.0` (Microsoft, MIT) ported to
HarmonyOS PC: standalone OpenHarmony Node.js and Electron-OH 34 / 37 / 40 (arm64). The public API,
the TypeScript declarations and the license are unchanged.

## Install

```sh
npm install @ohos-ports-electron/native-keymap --tag beta
```

On `openharmony` / `ohos` the package ships prebuilt addons, so the install step does not run
`node-gyp`. Linux, macOS and Windows keep the upstream behaviour (`node-gyp rebuild` from `src/`).

## Behaviour on HarmonyOS PC

HarmonyOS PC has no public API for static keyboard-layout queries and no X11 / Wayland display
service. The port adds a lightweight native backend that follows the documented "layout could not be
read" semantics of the upstream library:

| API | Result |
| --- | --- |
| `getKeyMap(backend?)` | `{}` (empty mapping) |
| `getCurrentKeyboardLayout(backend?)` | `null` |
| `getKeyboardBackends()` | `undefined` (as on Windows and macOS) |
| `isISOKeyboard()` | `undefined` (as on Windows and Linux) |
| `onDidChangeKeyboardLayout(callback)` | subscribes without error; the callback is never called |

## Prebuilt addons (openharmony / arm64)

| Package file | ABI | Loaded by |
| --- | --- | --- |
| `build/Release/keymapping.node` | device-node ABI (`napi_*` resolved by the host Node) | standalone OpenHarmony Node.js and Node child processes, through the package-relative path |
| `electron-oh/keymapping.node` | Electron-OH ABI (N-API shim linked, no undefined `napi_*`) | Electron-OH main thread and worker threads, from the HAP native library directory |

The two ABIs are not interchangeable, so `index.js` selects the addon by host. In an Electron-OH
process (`process.versions.electron` is set in the main thread and in worker threads) only the
Electron-ABI addon is loaded.

## Using it from an Electron-OH application

Install `electron-oh/keymapping.node` into the native library directory of the HAP module that hosts
the Electron engine (`libs/arm64-v8a/` in the HAP project). On the device the addon is then available
below `/data/storage/el1/bundle/` (`libs/arm64/` for the root module, or
`electron/libs/arm64/` for the Electron module). Native code signing only allows the Electron-ABI
addon from that location:

```sh
cp node_modules/@ohos-ports-electron/native-keymap/electron-oh/keymapping.node <module>/libs/arm64-v8a/
```

When the addon is missing there, every API call logs one clear error and returns the empty results
listed above.

## Verified platforms

Two cold starts per target on a HAD-W32 device (OpenHarmony 7.0.0.109, API 26, arm64), through
`require('@ohos-ports-electron/native-keymap')` from the public API, in the main thread and in a
worker thread:

| Target | Engine self-reported version | `process.platform` | Result |
| --- | --- | --- | --- |
| Standalone Node.js (DevNode-OH 24.13.0) | node 24.13.0 | `openharmony` | all cases passed |
| Electron-OH 34 | electron v34.8.6-release (node 20.18.1) | `openharmony` | all cases passed |
| Electron-OH 37 | electron 37.2.0 (node 22.17.0) | `openharmony` | all cases passed |
| Electron-OH 40 | electron v40.0.1-release (node 24.11.1) | `ohos` | all cases passed |

The unmodified upstream package cannot be built on the device (no X11 / Wayland toolchain), so its
API only returns the JavaScript fallback values after logging a load error.

## Source and recipe

Upstream: <https://github.com/microsoft/node-native-keymap> (tag `v3.4.0`). Port recipe, patches,
native build script and device evidence:
<https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/native-keymap/3.4.0>.
