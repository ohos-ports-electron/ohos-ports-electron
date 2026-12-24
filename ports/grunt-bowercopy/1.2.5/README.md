# grunt-bowercopy 1.2.5 - Electron-OH recipe

Port of **grunt-bowercopy@1.2.5** as **@ohos-ports-electron/grunt-bowercopy@1.2.5-electron-oh.0**.

- Upstream: https://github.com/timmywil/grunt-bowercopy (registry tarball locked, zero source patches).
- Candidate `tasks/bowercopy.js` is byte-identical to upstream `grunt-bowercopy@1.2.5`; only package.json identity/metadata and README carrier differ.
- Runtime dependencies: `bower@^1.3.5`, `glob@^7.1.6`, `lodash@^4.17.15`.
- Device targets: DevNode-OH Node 24.13.0, Electron-OH 34.8.6, 37.2.0, 40.0.1 (two cold starts each, 12/12 cases).
- `files/` is the frozen package content; `build.py` repacks and verifies inventory/identity.
