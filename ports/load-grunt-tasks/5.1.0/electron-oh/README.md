# Recipe notes

- Zero functional patch: candidate `index.js`, `license` and `readme.md` are byte-identical to upstream `load-grunt-tasks@5.1.0`; only `package.json` name/version/repository/openHarmony metadata differ.
- Target package: `@ohos-ports-electron/load-grunt-tasks@5.1.0-electron-oh.0`; target repository `ports/load-grunt-tasks/5.1.0`.
- Runtime dependencies resolve from the npm registry as declared upstream (bundled nested in the device production payload).
- No lifecycle scripts. `build.py` packs the frozen `files/` tree deterministically and verifies inventory/identity.
- Channel: `beta`; required tags `latest` and `beta`.
- Pure JS: no native addon in the delivery surface.
