# @ohos-ports-electron/console

HarmonyOS PC distribution of [console 0.7.2](https://github.com/matthewhudson/console), MIT licensed.

```sh
npm install @ohos-ports-electron/console@electron-oh
```

```js
const console = require('@ohos-ports-electron/console');
console.log('Hello HarmonyOS');
```

Pure JavaScript with no runtime dependencies or native binaries. CJS (`lib/index.js`), bundler ESM (`es/index.js`), UMD and upstream license are retained byte-for-byte. Node's `require('console')` selects its built-in module; use this scoped package name to load this distribution. The ESM `.js` entry remains upstream bundler-oriented; this package does not declare `type: module`.

Truthy existing console methods are preserved; missing/falsy listed methods share a no-op. This package does not create a console global when the environment has none. See README.upstream.markdown for the original documentation.

The distribution recipe and exact device validation evidence are maintained at https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/console/0.7.2. Runtimes, SDKs and demo HAPs are separate from this npm package. Supported runtime versions and any launch conditions are recorded in release-evidence.json beside the recipe.
