# electron-toolkit-utils 4.0.0 - Electron-OH recipe

Electron-only port of **@electron-toolkit/utils@4.0.0** published as **@ohos-ports-electron/electron-toolkit-utils@4.0.0-electron-oh.0**.

- Upstream: https://github.com/alex8088/electron-toolkit/tree/master/packages/utils (locked base `0f34decf77df8c69ddba400c1d4b07328778af19`).
- No source patch: `dist/index.cjs`, `dist/index.mjs`, `dist/index.d.ts` are rebuilt with the locked rollup toolchain from `packages/utils`.
- Runtime dependency: peer `electron >= 13`, provided by the Electron-OH host.
- Device verification: Electron-OH 34.8.6, 37.2.0 and 40.0.1, two cold starts each, 6/6 cases.
- Baseline npm dist is not byte-identical to the rebuild; baseline device evidence is recorded not-run and the rebuilt candidate is the delivery surface.

```sh
bash build.sh --output /tmp/etk-utils-build
```
