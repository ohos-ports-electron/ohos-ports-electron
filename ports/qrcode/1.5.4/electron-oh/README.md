# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `qrcode@1.5.4` except `package.json` identity/metadata. Runtime dependencies `dijkstrajs`, `pngjs` and `yargs` are declared npm dependencies installed from the registry; they are not vendored into the candidate.
- Target package: `@ohos-ports-electron/qrcode@1.5.4-electron-oh.0`; target repository `ports/qrcode/1.5.4`.
- The demo suite loads the scoped package name (module specifiers including the `package.json` subpath) and needs the reference-authored helpers beside `suite.cjs` (`cli-prelude.cjs`, `cli-broker.cjs`, `cli-probe.cjs`, `case08.html`, `fixtures/`), which are copied unchanged. CASE-10 expects `bin/qrcode --version` to print the port version because yargs reads the rewritten `package.json`.
- Channel: `beta`; required tags `latest` and `beta`.
