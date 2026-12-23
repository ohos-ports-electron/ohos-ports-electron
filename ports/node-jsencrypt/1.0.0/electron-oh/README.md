# Recipe notes

- Zero functional patch: every upstream file is byte-identical; only npm identity/metadata differ.
- Target package: `@ohos-ports-electron/node-jsencrypt@1.0.0-electron-oh.0`; target repository `ports/node-jsencrypt/1.0.0`.
- Channel: `beta`; required tags `latest` and `beta`.
- Build rebases the locked baseline tarball (no npm pack, no lifecycle scripts): `python3 build.sh --output <dir> [--archive <baseline.tgz>]`.
- Random values come from the get-random-values dependency backed by the runtime crypto.getRandomValues.
