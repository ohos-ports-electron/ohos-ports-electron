# engine-formula port recipe (electron-oh)

Deterministic recipe for `@ohos-ports-electron/engine-formula@0.25.2-electron-oh.0`.

## Inputs (locked)

`inputs.lock.json` pins:

- baseline `@univerjs/engine-formula@0.25.2` tarball URL, SHA256 `2936ce4dd934d86522a55b912b956d9ff553406b4b670c08f10385077f053b27` and registry SHA512 integrity;
- candidate identity, SHA256 `e26913e4c4d4cafc200d7a1776d5d72749d62ae4877cfbe8f74db6e54d4468bc`, integrity and full 644-file inventory;
- package patches `0001-ohos-engine-formula-metadata.patch` (package.json identity/metadata) and `0002-ohos-engine-formula-identity-runtime.patch` (internal `@univerjs/engine-formula` self-imports in facade entries/types and inlined `UniverFormulaEnginePlugin.packageName`); engine logic/function code is unchanged;
- repository identity `ports/engine-formula/0.25.2` and beta channel policy (`distTag: beta`, `requiredDistTags: [latest, beta]`).

## Build

```sh
bash build.sh --output <bundle-dir> [--archive <baseline.tgz>]
```

`tools/build.py` downloads (or verifies the supplied archive) the locked baseline, verifies SHA256/SHA512, applies both package patches in order with `patch --fuzz=0` (or `git apply`), copies `PACKAGE_README.md` to `README.md`, and writes a deterministic PAX tar (sorted entries, mtime=0, mode 0644, gzip mtime=0 level 9). It asserts the output equals the frozen candidate SHA256 and writes `candidate.tgz` + `manifest.json`. On runners whose zlib emits different gzip bytes, it falls back to the locked `candidate.archiveUrl` release asset only after verifying its SHA256/SHA512 and full 644-file inventory match `packageFiles`. No native toolchain or device is needed.

## Publish

```sh
ELECTRON_OH_BUNDLE=<bundle-dir> bash publish.sh
```

Without `ENABLE_ELECTRON_OH_PUBLISH=1`, `publish.sh` only verifies the frozen bundle, channel policy, repository identity and `release-evidence.json`. In trusted main-push CI, `tools/release.py publish` additionally checks the publication guard, verifies the existing registry bytes or uploads the same frozen tgz through `release_channel.py run-publish` (`npm publish <candidate.tgz> --tag beta --access public --provenance --ignore-scripts`), verifies public tarball SHA256/integrity, requires both `latest` and `beta` tags (using GitHub OIDC dist-tag writes when missing) and checks the website `beta_version` row via `release_channel.py verify`. Same-version same-integrity skips upload but still verifies bytes and tags; different bytes are refused.

## Tests

- `tests/smoke.cjs` — host regression after ordinary npm install of the frozen tgz. Checks identity, package files/inventory hashes, ESM root exports (194 names), `LexerTreeBuilder` reference utilities and ESM facade export. Node 20 (Electron 34's embedded Node) records the ESM auto-detection limitation while still validating identity/files.
- `tests/release-contract.py` — publication guard and channel contract rejections (no network/device execution).
- `tests/test_release_channel.py` — shared `release_channel.py` unit tests.

## Device evidence

`release-evidence.json` summarizes the four-target, two-cold-start matrix (standalone DevNode-OH Node 24.13.0 6/6 x2; Electron-OH 34.8.6 / 37.2.0 / 40.0.1 6/6 x2 each). Full signed HAPs, raw logs, per-case reports, dependency locks and `handoff.json` stay in the single-library project `E:\p\engine-formula`.

Host CI does not rerun a device job. Baseline is recorded not-run because every candidate runtime file is byte-identical to the upstream tarball except the audited identity/self-reference constants; `package.json`, `README.md` and the 9 identity-rewritten lib files differ.
