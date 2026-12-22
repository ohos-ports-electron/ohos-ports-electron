# @ohos-ports-electron/xlsx

HarmonyOS PC / Electron-OH port of **@e965/xlsx@0.20.3** (SheetJS Community Edition spreadsheet parser and writer).

This is a metadata-only pure-JavaScript port: every runtime file is byte-identical to the published
`@e965/xlsx@0.20.3` npm package; only npm identity/version/repository metadata changed. The package has no
native addons and no runtime npm dependencies.

## Install and use

```sh
npm install @ohos-ports-electron/xlsx
```

```js
const XLSX = require('@ohos-ports-electron/xlsx');

const wb = XLSX.utils.book_new();
const ws = XLSX.utils.aoa_to_sheet([[1, 'a'], [2, 'b']]);
XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
XLSX.writeFile(wb, 'delivery.xlsx');

const back = XLSX.readFile('delivery.xlsx');
console.log(back.Sheets.Sheet1.B2.v); // b
```

ESM entry: `import * as XLSX from '@ohos-ports-electron/xlsx'` (`xlsx.mjs`). As upstream, the ESM entry does
not auto-wire fs/stream/codepage tables; use `set_fs`, `stream.set_readable` and `set_cptable` when needed.
The CommonJS entry self-loads `dist/cpexcel.js` and requires it to remain in the package.

Browser/renderer builds ship under `dist/`, including `dist/xlsx.full.min.js` for direct script loading in
Electron renderer pages (DOM table import). Utility conversion, rendering (CSV/HTML/UTF-16), number formats
(SSF), address helpers, streaming, legacy codepage decoding and OLE/ZIP (`CFB`) containers are available.

## Verified

Frozen candidate `0.20.3-electron-oh.0` was verified on a HAD-W32 device (OpenHarmony-7.0.0.109, API 26, aarch64):

- Standalone DevNode-OH Node 24.13.0: 14/14 cases x2 cold starts (private HNP, `--jitless`, syscall fallback shim).
- Electron-OH v34.8.6-release / 37.2.0 / v40.0.1-release: 15/15 cases x2 cold starts each; CASE-15 DOM
  table import runs in the real Electron renderer process.

CASE-15 requires a real DOM and is not applicable on standalone Node. Electron-OH 40 reports
`process.platform=ohos`; 34/37 report `openharmony`. SheetJS is pure JS with no JIT/WASM dependency, so
demos run under `--jitless`. Known upstream (non-platform) 0.20.3 issue: XOR decryption index handling in
`bits/44_offcrypto.js`; CASE-04 only asserts the password gate and wrong-password rejection. See
[release-evidence.json](release-evidence.json) and [inputs.lock.json](inputs.lock.json).

## Sources

- Published baseline: `@e965/xlsx@0.20.3` (https://www.npmjs.com/package/@e965/xlsx/v/0.20.3; SHA256 `f93cd23533d5356f34d4b24ea48431f8cf8945d1ae1bd2045ab5d92163c82bb2`)
- Upstream SheetJS release commit: `d2f2e179636be22f3af3c306df7783ea10a2c7e3`
- License: Apache-2.0
