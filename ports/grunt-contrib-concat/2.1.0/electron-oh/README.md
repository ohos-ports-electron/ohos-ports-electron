# Recipe notes

- Zero functional patch: upstream package files are byte-identical; only npm identity/metadata differ.
- Target package: `@ohos-ports-electron/grunt-contrib-concat@2.1.0-electron-oh.0`; target repository `ports/grunt-contrib-concat/2.1.0`.
- Channel: `beta`; required tags `latest` and `beta`.
- No lifecycle scripts are required. Build downloads the locked baseline, verifies hashes, applies the identity patch and packs with `npm pack`.
