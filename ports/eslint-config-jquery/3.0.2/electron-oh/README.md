# Recipe notes

- Zero functional patch: upstream package files are byte-identical; only npm identity/metadata differ.
- Target package: `@ohos-ports-electron/eslint-config-jquery@3.0.2-electron-oh.0`; target repository `ports/eslint-config-jquery/3.0.2`.
- Channel: `beta`; required tags `latest` and `beta`.
- No lifecycle scripts are required. Build downloads the locked baseline, verifies hashes, applies the identity patch and packs with `npm pack`.
