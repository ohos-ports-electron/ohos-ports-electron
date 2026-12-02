# @ohos-ports-electron/nut-js-fork

Native system automation for Node.js on HarmonyOS PC / Electron-OH.
This is the ohos-ports port of the `@nut-tree-fork/nut-js` 4.2.6 fork of
[nut.js](https://nutjs.dev): keyboard/mouse injection, clipboard, screen size
and image search, backed by the OHOS native `libnut-ohos` N-API addon
(`OH_Input_Inject*`, `OH_Pasteboard`, display manager).

This is a self-contained single package: it bundles the patched nut-js core,
the patched fork providers, the transitive dependency closure, and the dual-ABI
`libnut_ohos.node` (independent Node and Electron-OH). The loader selects the
native ABI by host (`process.versions.electron`).

## Install

```sh
npm install @ohos-ports-electron/nut-js-fork
```

On Electron-OH the consuming HAP should place the electron ABI `.node`
(`node_modules/@nut-tree-fork/libnut-ohos/native/electron-oh/libnut_ohos.node`)
into `electron/libs/arm64-v8a/` so the platform's native-library loader can
dlopen it; the loader also probes that location. Independent Node loads
`native/node/libnut_ohos.node` directly.

## Usage

```js
const { keyboard, mouse, screen, clipboard } = require('@ohos-ports-electron/nut-js-fork');
await keyboard.type('hello');
```

Upstream documentation: https://nutjs.dev
