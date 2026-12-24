# Recipe notes

- Zero functional source patch: candidate is the tsc rebuild of `source/packages/roosterjs-color-utils` (`lib/` CJS + `lib-mjs/` ESM, declarations included).
- Target package: `@ohos-ports-electron/roosterjs-color-utils@1.1.0-electron-oh.0`; target repository `ports/roosterjs-color-utils/1.1.0`.
- Declared runtime dependencies: `tslib@^2.3.1` and `color@^3.0.0` (resolved nested in the device production tree).
- No lifecycle scripts. `build.py` packs the frozen `files/` tree deterministically and verifies inventory/identity.
- Channel: `beta`; required tags `latest` and `beta`.
- Pure JS: no native addon in the delivery surface.
