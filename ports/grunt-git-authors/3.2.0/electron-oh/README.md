# Recipe notes

- Zero functional patch: every upstream file is byte-identical; only npm identity/metadata differ.
- Target package: `@ohos-ports-electron/grunt-git-authors@3.2.0-electron-oh.0`; target repository `ports/grunt-git-authors/3.2.0`.
- Channel: `beta`; required tags `latest` and `beta`.
- Build rebases the locked baseline tarball (no npm pack, no lifecycle scripts): `python3 build.sh --output <dir> [--archive <baseline.tgz>]`.
- Requires the git binary on PATH (spawnback uses asynchronous child_process.spawn); verified with a private HNP carrying harmonybrew git 2.56.1.
