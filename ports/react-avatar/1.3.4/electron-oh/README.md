# react-avatar port recipe (Electron-OH)

Deterministic recipe for `@ohos-ports-electron/react-avatar@1.3.4-electron-oh.0`.

## Inputs (locked)

`inputs.lock.json` pins:

- baseline `@radix-ui/react-avatar@1.3.4` tarball URL, SHA256 `5193af5838469b400931a745f9dc72a9ec26a25857337241062eaa7ee93e915d` and registry SHA512 integrity;
- candidate identity, SHA256 `989b772b621658b01bc003d384a53b625b5e3f3a4cdb2e5b79ba81386efa8f92`, integrity and full 17-file inventory;
- `patchs/0001-ohos-react-avatar-metadata.patch` hash (release identity only; no functional change);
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

`tools/release.py` is disabled by default. In trusted CI it verifies the frozen bytes, current-checkout recipe hashes, commit identity, channel policy (`release_channel.py`, default `beta` with required `latest` + `beta`) and the archived four-target device evidence, then uploads the **same** tgz via `release_channel.py run-publish` (`npm publish … --tag beta --access public --provenance --ignore-scripts`). Same-version same-integrity skips upload but still verifies bytes and both required tags (`latest`, `beta`); different bytes are refused. Tag writes go through `check_tag_write`; final acceptance re-reads the registry.

**Current status: blocked.** `release-evidence.json` records that the only available evidence is an ArkWeb HAP (6/6 avatar scenarios); real node/electron34/electron37/electron40 device runs bound to this candidate are still required. The build job intentionally fails closed at this gate until that evidence is added.

## Tests

- `tests/host.cjs` + `tests/shared/` — host functional regression against the built candidate with locked test deps (`npm ci`). The local run is 8/8.
- `tests/release-contract.py` — trusted-context guards, channel mismatch rejection, registry-error fail-closed.
- `tests/test_release_channel.py` — channel validator unit tests.

## Device evidence

`release-evidence.json` currently records status `blocked`, the existing ArkWeb HAP evidence and the exact missing matrix. Do not change the status to `ready` without four-target, two-cold-start, candidate-bound device reports and an uploaded evidence archive.

## Channel

Default `@ohos-ports-electron` channel: `beta`, required tags `latest` + `beta`, catalog field `beta_version`. No per-port override is recorded.
