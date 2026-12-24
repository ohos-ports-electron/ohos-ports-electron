# Recipe notes

- Zero functional patch: candidate `tasks/bowercopy.js` is byte-identical to upstream `grunt-bowercopy@1.2.5`; only package.json identity/metadata and README carrier differ.
- Target package: `@ohos-ports-electron/grunt-bowercopy@1.2.5-electron-oh.0`; target repository `ports/grunt-bowercopy/1.2.5`.
- Declared runtime dependencies: `bower@^1.3.5`, `glob@^7.1.6`, `lodash@^4.17.15`; bundled nested in the device production payload.
- No lifecycle scripts. `build.py` packs the frozen `files/` tree deterministically and verifies inventory/identity.
- Channel: `beta`; required tags `latest` and `beta`.
- Pure JS: no native addon in the delivery surface.
