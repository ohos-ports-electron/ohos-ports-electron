# design port recipe (electron-oh)

Deterministic recipe for `@ohos-ports-electron/design@0.25.2-electron-oh.0`.

## Inputs (locked)

`inputs.lock.json` pins:

- baseline `@univerjs/design@0.25.2` tarball URL, SHA256 `e3c5db32b6ab5774252958ec6524765c8bda91865d659c90a6125f0f4d891497` and registry SHA512 integrity;
- candidate identity, SHA256 `243e0a3c3077736cbfa1b85207f4ab0f7da7b22178f74c605e94db7899245abb`, integrity and full 206-file inventory;
- `patchs/0001-ohos-design-metadata.patch` hash (package.json identity/metadata only; no functional JS/type/CSS byte changes);
- repository identity `ports/design/0.25.2` and beta channel policy (`distTag: beta`, `requiredDistTags: [latest, beta]`).

## Build

```sh
bash build.sh --output <bundle-dir> [--archive <baseline.tgz>]
```

`tools/build.py` downloads (or verifies the supplied archive) the locked baseline, verifies SHA256/SHA512, applies the metadata patch with `patch --fuzz=0` (or `git apply`), copies `PACKAGE_README.md` to `README.md`, and writes a deterministic PAX tar (sorted entries, mtime=0, mode 0644, gzip mtime=0 level 9). It asserts the output equals the frozen candidate SHA256 and writes `candidate.tgz` + `manifest.json`. On runners whose zlib emits different gzip bytes, it falls back to the locked `candidate.archiveUrl` release asset only after verifying its SHA256/SHA512 and full 206-file inventory match `packageFiles`; package contents are unchanged. No native toolchain or device is needed.

## Publish

```sh
ELECTRON_OH_BUNDLE=<bundle-dir> bash publish.sh
```

Without `ENABLE_ELECTRON_OH_PUBLISH=1`, `publish.sh` only verifies the frozen bundle, channel policy, repository identity and `release-evidence.json`. In trusted main-push CI, `tools/release.py publish` additionally checks the publication guard, verifies the existing registry bytes or uploads the same frozen tgz through `release_channel.py run-publish` (`npm publish <candidate.tgz> --tag beta --access public --provenance --ignore-scripts`), verifies public tarball SHA256/integrity, requires both `latest` and `beta` tags (using GitHub OIDC dist-tag writes when missing) and checks the website `beta_version` row via `release_channel.py verify`. Same-version same-integrity skips upload but still verifies bytes and tags; different bytes are refused.

## Tests

- `tests/smoke.cjs` — host regression after ordinary npm install of the frozen tgz plus react/react-dom 19.2.6. Checks identity, package files/inventory, CJS locale subpath, ESM export surface, utilities, locales and SSR on Node versions that support ESM loading; Node 20.18.1 (Electron 34's embedded Node) records the ESM auto-detection limitation while still validating identity/files/CJS locale.
- `tests/release-contract.py` — publication guard and channel contract rejections (no network/device execution).
- `tests/test_release_channel.py` — shared `release_channel.py` unit tests.

## Device evidence

`release-evidence.json` summarizes the four-target, two-cold-start matrix (standalone DevNode-OH Node 24.13.0 3/3 x2; Electron-OH 34.8.6 / 37.2.0 / 40.0.1 8/8 x2 each). Full signed HAPs, raw logs, per-case reports, dependency locks and `handoff.json` stay in the single-library project `E:\p\design`.

Host CI does not rerun a device job. Baseline is recorded not-run because every candidate `lib/**` and `LICENSE` byte is identical to the upstream tarball; only `package.json` metadata and `README.md` differ.
