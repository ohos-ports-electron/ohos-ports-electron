# Recipe notes

- Zero functional patch: every upstream file is byte-identical; only npm identity/metadata differ.
- Target package: `@ohos-ports-electron/commitplease@3.2.0-electron-oh.0`; target repository `ports/commitplease/3.2.0`.
- Channel: `beta`; required tags `latest` and `beta`.
- Build rebases the locked baseline tarball (no npm pack, no lifecycle scripts): `python3 build.sh --output <dir> [--archive <baseline.tgz>]`.
- Requires git on PATH (git-tools spawns git through spawnback) and a Node runtime for the CLI and hook scripts.
- patchs/0001-scoped-package-adaptation.patch: scoped self-reference in bin/hooks, install.js hook source directory and scoped self-install check, uninstall.js package-relative hook and old-message paths, index.js scoped npm PATH lookup.
