# qrcode

QR code generator with PNG/SVG/UTF-8/terminal renderers, canvas output and the qrcode CLI (entry lib/index.js, bin/qrcode).

This Electron-OH/OpenHarmony port republishes upstream `qrcode@1.5.4` as `@ohos-ports-electron/qrcode`. It runs on independent OpenHarmony Node and on the Node runtime embedded in Electron-OH 34/37/40: symbol creation (segments, version, error correction, mask), PNG output through toBuffer/toFile/toFileStream/toDataURL, SVG/UTF-8/terminal strings, the toCanvas Canvas 2D contract (DOM canvas drawing is exercised in an Electron-OH renderer window by the demo suite) and the bundled bin/qrcode CLI. pngjs, dijkstrajs and yargs are npm-installed runtime dependencies.
