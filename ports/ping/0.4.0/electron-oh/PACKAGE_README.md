# @ohos-ports-electron/ping

Node.js wrapper for the system `ping`. This Electron-OH / OpenHarmony port republishes upstream `ping@0.4.0` with one compatibility patch.

Install:

```sh
npm install @ohos-ports-electron/ping@0.4.0-electron-oh.0
```

Usage is unchanged:

```js
const ping = require('@ohos-ports-electron/ping');

ping.sys.probe('127.0.0.1', (alive, error) => { /* ... */ });
const result = await ping.promise.probe('127.0.0.1');
```

On HarmonyOS / OpenHarmony PC, `process.platform` is `openharmony` on DevNode-OH and Electron-OH 34/37, and `ohos` on Electron-OH 40. The port adds both values to the Linux platform whitelist so the Linux argument builder and `LinuxParser` are used. Runtime dependencies are the pure-JS packages `q@1.x` and `underscore@^1.12.0`.

The Linux branch shells out to `ping`/`ping6`. In an app-domain sandbox you must provide a signed executable (for example aarch64-ohos iputils inside a private HNP) and handle the sandbox's setuid/source-bind restrictions (the demo uses an `LD_PRELOAD` shim). This is deployment guidance, not package content.