# ping port recipe (electron-oh)

Deterministic recipe for `@ohos-ports-electron/ping@0.4.0-electron-oh.0`.

## Inputs (locked)

`inputs.lock.json` pins:

- baseline `ping@0.4.0` tarball URL, SHA256 `907557ae06591b3bc5e9fe223b01c4c9df27adaa5ec14d64a60f186cbec6f307` and registry SHA512 integrity;
- candidate identity, SHA256 `8e363dab99782b6782709db24449d4ec811e434842c48ef3f749bf861209369d`, integrity, full 46-file inventory, and `archiveUrl` (published npm tarball) as the cross-platform byte fallback;
- `patchs/0001-ohos-builder-factory-add-openharmony-to-linux-platform-family.patch` (adds `openharmony` and `ohos` to `isLinux`);
- `patchs/0002-port-package-metadata.patch` (npm identity/metadata only);
- repository identity `ports/ping/0.4.0` and beta channel policy (`distTag: beta`, `requiredDistTags: [latest, beta]`).

## Build

```sh
bash build.sh --output <bundle-dir> [--archive <baseline.tgz>]
```

`tools/build.py` downloads (or verifies the supplied archive) the locked baseline, verifies SHA256/SHA512, applies both patches with `patch --fuzz=0` (or `git apply`), and writes a deterministic PAX tar (sorted entries, mtime=0, mode 0644, gzip mtime=0 level 9). It asserts the output equals the frozen candidate SHA256 and writes `candidate.tgz` + `manifest.json`. On runners whose zlib emits different gzip bytes, it falls back to the locked `candidate.archiveUrl` (the published npm tarball) only after verifying its SHA256/SHA512 and full 46-file inventory match `packageFiles`; package contents are unchanged. No native toolchain or device is needed.

## Publish

```sh
ELECTRON_OH_BUNDLE=<bundle-dir> bash publish.sh
```

Without `ENABLE_ELECTRON_OH_PUBLISH=1`, `publish.sh` only verifies the frozen bundle, channel policy, repository identity and `release-evidence.json`. In trusted main-push CI, `tools/release.py publish` re-verifies the same bytes; because `0.4.0-electron-oh.0` is already published, it skips re-upload, maintains/converges the `latest` and `beta` dist-tags, and confirms the website catalog row (`beta_version`). `tools/release_channel.py` is shared by `build`/`publish` and the channel contract tests.

Device evidence: `release-evidence.json` (four targets, 10/10 ×2).