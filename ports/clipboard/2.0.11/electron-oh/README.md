# Recipe notes

- Zero functional patch: upstream package file contents are byte-identical; only npm identity/metadata differ.
- File mode normalisation: the upstream git hook `.husky/pre-commit` is executable upstream and is stored as `0644` in the published candidate (frozen on Windows). `build.py` applies this mode before packing so Linux CI reproduces the published bytes; no tarball entry is executable.
- Target package: `@ohos-ports-electron/clipboard@2.0.11-electron-oh.0`; target repository `ports/clipboard/2.0.11`.
- Channel: `beta`; required tags `latest` and `beta`.
- No lifecycle scripts are required. Build downloads the locked baseline, verifies hashes, applies the identity patch, normalises the hook mode and packs with `npm pack`.
