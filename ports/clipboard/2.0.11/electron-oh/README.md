# Recipe notes

- Zero functional patch: upstream package files are byte-identical; only npm identity/metadata differ.
- Target package: `@ohos-ports-electron/clipboard@2.0.11-electron-oh.0`; target repository `ports/clipboard/2.0.11`.
- Channel: `beta`; required tags `latest` and `beta`.
- No lifecycle scripts are required. Build downloads the locked baseline, verifies hashes, applies the identity patch and packs with `npm pack`.
