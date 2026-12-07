# @ohos-ports-electron/better-sqlite3-multiple-ciphers

OpenHarmony distribution of upstream 13.2.0 (MIT), from commit
773f6c681f1ca9a458520ba7d9e7bbcd140f39db. Upstream JS APIs, types, native source,
SQLite3MultipleCiphers and other-platform prebuilds are retained. Primitive
references are stored through owned object holders for Node-API 8 compatibility. Upstream docs
are in README.upstream.md.

```sh
npm install @ohos-ports-electron/better-sqlite3-multiple-ciphers@electron-oh
```

```js
const Database = require('@ohos-ports-electron/better-sqlite3-multiple-ciphers');
const db = new Database('private.db');
db.key(Buffer.from('replace-with-your-key'));
db.exec('CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, value TEXT)');
db.close();
```

The arm64 OHOS build uses Node-API 8 and includes separate Node and Electron
addons. Electron uses a source-generated, thread-safe dlopen/dlsym forwarding
layer and a private static C++ runtime. No vendor precompiled shim is included.
The loader detects the actual mapped Electron engine in older Workers that omit
process.versions.electron. Explicit nativeBinding overrides retain upstream behavior.

For Electron HAP deployment, copy prebuilds/electron-oh-arm64.node to the signed
native entry libs/arm64-v8a/bs3mc_electron.node with identical bytes. The default
loader uses that signed copy when present. For Node, prebuilds/openharmony-arm64.node
requires the runtime's libc++_shared.so. Both use libc.so and ARMv8 AES/crypto.
The included prebuilds/test_extension.so is the upstream SQLite test extension;
the validation HAP places its signed copy at libs/arm64-v8a/bs3mc_test_extension.so.

Validation targets are independent OHOS Node 24 and Electron-OH 25/34/37/40.
The representative suite covers encrypted persistence and key/rekey, SQLCipher,
transactions/savepoints, functions/aggregates/virtual tables, WAL, backup,
serialization, integer/BLOB types, fd access, extensions, close and Worker exit.
The demos use --jitless; database functionality does not require JIT/WASM.
The upstream engines >=22 requirement is retained for other-platform prebuilds;
the separately compiled OHOS Electron addon targets Node-API 8, including older
embedded Node versions. The explicit install.cjs selects bundled OHOS binaries without invoking node-gyp;
its real target branch is executed in each device suite. Other supported hosts
use bundled prebuilds; unsupported hosts retain the node-gyp source fallback.
Full on-device npm CLI installation is not claimed.

See native-manifest.json for exact native inputs and outputs, and third_party/
for redistribution notices. Engines, SDKs, HAPs and signing materials are not
part of this npm package.
