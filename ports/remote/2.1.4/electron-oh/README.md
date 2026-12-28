# Recipe notes

- Pure JavaScript with zero runtime patches: candidate files are byte-identical to upstream `@electron/remote@2.1.4` except `package.json` identity/metadata. There are no runtime dependencies and no native build step; the peer dependency `electron >= 13.0.0` is supplied by the Electron-OH runtime, whose `require('electron')` resolves to the built-in module.
- Target package: `@ohos-ports-electron/remote@2.1.4-electron-oh.0`; target repository `ports/remote/2.1.4`.
- The demo suite is the reference stage-3 roster (`suite.cjs` with its `fixtures/` modules, page and module-path preload) driven from the Electron-OH main process with real BrowserWindow renderers: remote module loading and member access, renderer callbacks, stale-listener cleanup, Promise round trips and access control. Module specifiers that name the upstream package are pointed at the port in the suite and in the text fixture page; the one expected-message literal that quotes `require("@electron/remote/main")` is restored to the library's unchanged message text.
- Channel: `beta`; required tags `latest` and `beta`.
