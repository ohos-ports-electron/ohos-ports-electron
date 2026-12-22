# undici 8.14.1 - Electron-OH recipe

Port of **undici@8.14.1** as **@ohos-ports-electron/undici@8.14.1-electron-oh.0**.

- Upstream: https://github.com/nodejs/undici (registry tarball locked).
- Patch `0001-ohos-wasm-free-http1-parser.patch`: adds a WASM-free JsParser for the HTTP/1 parser and selects it when `process.platform` is `openharmony`/`ohos` under `--jitless`.
- Device targets: DevNode-OH Node 24.13.0, Electron-OH 37.2.0, Electron-OH 40.0.1 (26/26 x2 each).
- Electron-OH 34 is intentionally excluded per explicit user instruction: upstream requires Node >=22.19, Electron-OH 34 embeds Node 20.18.1 and cannot load the module.
- `files/` is the patched delivery surface; `patchs/` records the source patch and series for audit.
