# roosterjs-color-utils 1.1.0 - Electron-OH recipe

Port of **roosterjs-color-utils@1.1.0** as **@ohos-ports-electron/roosterjs-color-utils@1.1.0-electron-oh.0**.

- Upstream: https://github.com/Microsoft/roosterjs (subpackage `packages/roosterjs-color-utils`).
- Delivery surface: TypeScript source built with the locked tsc toolchain into CJS `lib/` and ESM `lib-mjs/`; zero source patch.
- Runtime dependencies: `tslib@^2.3.1`, `color@^3.0.0`.
- Device targets: DevNode-OH Node 24.13.0, Electron-OH 34.8.6, 37.2.0, 40.0.1 (two cold starts each, 5/5 cases).
- `files/` is the frozen package content; `build.py` repacks and verifies the inventory and identity.
