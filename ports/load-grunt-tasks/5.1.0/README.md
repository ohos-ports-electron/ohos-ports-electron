# load-grunt-tasks 5.1.0 - Electron-OH recipe

Port of **load-grunt-tasks@5.1.0** as **@ohos-ports-electron/load-grunt-tasks@5.1.0-electron-oh.0**.

- Upstream: https://github.com/sindresorhus/load-grunt-tasks (registry tarball locked, zero source patches).
- Every candidate file except `package.json` is byte-identical to the upstream npm tarball (`index.js`, `license`, `readme.md`).
- Runtime dependencies: `arrify@^2.0.1`, `multimatch@^4.0.0`, `pkg-up@^3.1.0`, `resolve-pkg@^2.0.0`; peer `grunt@>=1`.
- Device targets: DevNode-OH Node 24.13.0, Electron-OH 34.8.6, 37.2.0, 40.0.1 (two cold starts each, 6/6 cases).
- `files/` is the frozen package content; `build.py` repacks and verifies inventory/identity.
