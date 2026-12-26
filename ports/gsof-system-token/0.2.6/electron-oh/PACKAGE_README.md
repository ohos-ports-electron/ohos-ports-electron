# gsof-system-token for Electron-OH and OpenHarmony

Port of `gsof-system-token@0.2.6` as `@ohos-ports-electron/gsof-system-token@0.2.6-electron-oh.0`. Install with `npm install @ohos-ports-electron/gsof-system-token@0.2.6-electron-oh.0` (or `@beta`) and use the normal CommonJS entry:

```javascript
const { getSystemToken } = require('@ohos-ports-electron/gsof-system-token');

const token = await getSystemToken();
```

The package keeps the upstream compiled `lib/index.js`, `lib/index.d.ts`, `lib/index.js.map`, `lib/dmidecode.exe`, `src/`, `test/` and `tsconfig*.json` bytes (including the original CRLF line endings) and the MIT license. Only the npm release identity (name, version, description, repository/homepage/bugs metadata, `openharmony` note and this README) differs from the upstream tarball; no functional or source patch is applied.

On HarmonyOS / OpenHarmony PC, `process.platform` is `openharmony` (Electron-OH 34/37) or `ohos` (Electron-OH 40), so the upstream platform switch has no Windows/macOS/Linux hardware probe branch. `getSystemToken()` therefore resolves to the upstream fallback path: `SYSTEMTOKEN` environment variable override first, then the persisted `~/.token/token` value (first 36 characters when longer), then `~/.token/customtoken` (existing valid value reused; missing or all-NUL content replaced with a UUID v4 and written back), and finally `~/.token/token` is persisted. Runtime dependencies are the pure-JavaScript packages `gsof-simple-file-async@0.2.9` and `uuid@3.4.0` (with their pure-JS transitive dependency closure) from the public npm registry. The Windows-only `lib/dmidecode.exe` binary is retained unchanged in the tarball but is never executed on OpenHarmony; there is no native addon, JIT or WASM requirement and no install lifecycle script.

Device validation (two independent cold starts each on OpenHarmony-7.0.0.109 arm64): standalone DevNode-OH Node 24.13.0 and Electron-OH 34.8.6 / 37.2.0 / 40.0.1, six assertions covering `SYSTEMTOKEN` precedence, persisted token truncation, UUID v4 fallback and persistence, custom token reuse/regeneration, in-process cache behaviour and fault tolerance for blocked `~/.token` paths.

Source, recipe and reproduction: https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/gsof-system-token/0.2.6

---

# gsof-system-token

[![npm version](https://badge.fury.io/js/gsof-system-token.svg)](https://badge.fury.io/js/gsof-system-token)
<br>
get the a system hardware unique uuid

## Installation

Using npm:

```shell
$ npm install --save gsof-system-token
```

## Example

```javascript
const { getSystemToken } = reuqire("gsof-system-token");

// use await
const token = await getSystemToken();

// use then
getSystemToken().then((token) => {
  // do something
});
```

## Description

- in Windows: use **dmidecode.exe**

```shell
dmidecode.exe -s system-uuid
```

- in Mac OS :

```shell
ioreg -rd1 -c IOPlatformExpertDevice | awk '/IOPlatformUUID/ { split($0, line, \"\\\"\"); printf(\"%s\\n\", line[4]); }'
```

- in Linux

```shell
hal-get-property --udi /org/freedesktop/Hal/devices/computer --key system.hardware.uuid

#or

dmidecode -s system-uuid
```
