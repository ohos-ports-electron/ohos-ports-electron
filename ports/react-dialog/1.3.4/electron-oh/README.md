# react-dialog port recipe (electron-oh)

Deterministic recipe for `@ohos-ports-electron/react-dialog@1.3.4-electron-oh.0`.

## Inputs (locked)

`inputs.lock.json` pins:

- baseline `@radix-ui/react-dialog@1.3.4` tarball URL, SHA256 `acc4b45c50ff87fd5181d757b6e929d805f24e6b4586bfdc3b3fdffda92fe9d6` and registry SHA512 integrity;
- candidate identity, SHA256 `34d3eebdea8faf4b1706464260e3b2bf5d0b8c2d190b6c82b7c9bd49741276af`, integrity and full 17-file inventory;
- `patchs/0001-ohos-react-dialog-metadata.patch` hash (release identity only; no functional change);
- the validation dependency lock (react/react-dom 19.3.0, `@ohos-ports-electron/jsdom@31.3.0-electron-oh.0` fixture, and the library's normal registry dependencies as installed for device validation).

## Build

```sh
bash build.sh --output <bundle-dir>
```

`tools/build.py` downloads the locked baseline, verifies integrity, applies the metadata patch with `patch --fuzz=0`, copies `PACKAGE_README.md` to `README.md`, and writes a deterministic tar (sorted entries, mtime=0, mode 0644, PAX, gzip mtime=0 level 9). It asserts the result equals the frozen candidate SHA256 and writes `candidate.tgz` + `manifest.json`. No native toolchain, network dependency beyond the locked tarball, or device is needed.

## Publish

```sh
ENABLE_ELECTRON_OH_PUBLISH=1 ELECTRON_OH_BUNDLE=<bundle-dir> bash publish.sh
```

`tools/release.py` is disabled by default. In trusted CI it verifies the frozen bytes, current-checkout recipe hashes, commit identity, channel policy (`release_channel.py`, override recorded in `channel-override.json`) and the archived four-target device evidence, then uploads the **same** tgz via `release_channel.py run-publish` (`npm publish … --tag electron-oh --access public --provenance --ignore-scripts`). Same-version same-integrity skips upload but still verifies bytes and both required tags (`latest`, `electron-oh`); different bytes are refused. Tag writes go through `check_tag_write`; final acceptance re-reads the registry.

## Tests

- `tests/host.cjs` + `tests/shared/` — real host functional regression against the built candidate with locked test deps (`npm ci`). Ordinary Node 20.18.1 is an expected-unsupported fixture host (Iterator helpers); Electron-OH 34 device evidence covers that engine.
- `tests/release-contract.py` — trusted-context guards, channel mismatch rejection, registry-error fail-closed.
- `tests/test_release_channel.py` — channel validator unit tests.

## Device evidence

`release-evidence.json` summarizes the four targets × two cold starts (baseline and candidate) and points to the evidence archive (GitHub release asset) containing the full per-run reports, test plan and shared suite. CI audits the archive; it does not rerun a device. The complete single-library project (HAPs, engines, handoff) stays in `ohosPortingSource/react-dialog`.

## Channel

User-specified channel `electron-oh` with required tags `latest` + `electron-oh` and catalog field `electron_oh_version`; see `channel-override.json` for the verbatim instruction and source.