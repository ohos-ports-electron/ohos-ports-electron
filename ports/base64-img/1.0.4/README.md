# base64-img 1.0.4 - Electron-OH / OpenHarmony port

Ports **base64-img@1.0.4** to OpenHarmony PC as **@ohos-ports-electron/base64-img@1.0.4-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/base64-img/v/1.0.4
- Locked registry tarball: https://registry.npmjs.org/base64-img/-/base64-img-1.0.4.tgz
- Baseline SHA256: `5826d33d87140f00478a7084adbd9abaa265c4b4843b7f929d00e1db44371d39`
- Candidate SHA256: `24695d10aeeb4cf1ceacbe252d449b4abffbd1a69ad6a7c7208464b073f25304`
- Frozen candidate: single-library project `E:\q\base64-img` (`.local/candidate/ohos-ports-electron-base64-img-1.0.4-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The candidate tarball contains 7 files:

- `base64-img.js` (2655 bytes): the CommonJS main entry, upstream `base64-img@1.0.4` bytes. Exports `base64`, `base64Sync` (file to data URI), `img`, `imgSync` (data URI to file) and `requestBase64` (HTTP fetch to data URI). It requires `file-system` and `ajax-request` at runtime.
- `package.json`: rewritten npm identity/metadata (`@ohos-ports-electron/base64-img`, version `1.0.4-electron-oh.0`, description, keywords, repository pointing at `ports/base64-img/1.0.4`, `engines.node >=18`, unchanged runtime dependency ranges `ajax-request: ^1.2.0` and `file-system: ^2.1.0`); stored as `electron-oh/metadata/package.json`.
- `README.md`: upstream README (unchanged).
- `Gruntfile.js` and `test/index.js`, `test/img/demo.png`, `test/img/car.svg`: upstream maintenance config, mocha suite and fixtures (unchanged).

Every file except `package.json` is byte-identical to the locked upstream tarball; `.npmignore` is present in the baseline tarball but is not packed. The runtime dependencies are regular npm dependencies installed from the registry, not bundled into this npm package: `ajax-request` 1.2.3, `file-system` 2.2.2 (and its dependencies `file-match` 1.0.2 and `utils-extend` 1.0.8) resolve under the consumer's `node_modules` (in the device payload nested under `node_modules/@ohos-ports-electron/base64-img`). `electron-oh/package-inventory.json` is the per-file inventory checked by `build.py`.

## Why there is no runtime patch

This is a pure-JavaScript library with no native code and no platform-specific API: image files are read through the `file-system` Node `fs` wrapper, data URIs are written through the same wrapper's recursive `mkdir` + `writeFile`/`writeFileSync`, and `requestBase64` uses `ajax-request` over Node `http`. `base64-img.js` is delivered unchanged from upstream `base64-img@1.0.4`; `patchs/` is empty and the port only rewrites `package.json` identity/metadata. The candidate was verified on all four frozen OpenHarmony runtimes with two cold starts per target.

This version is not yet published to npm; the first release is a maintainer-authenticated manual `npm publish` (`beta`, with `latest` also pointing at the version), and later trusted main pushes verify the same frozen bytes and tags (see `docs/RELEASING.md`).

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, replace `package.json` from `electron-oh/metadata/package.json`, require the empty patch list, check the packed file inventory, pack the candidate with npm and require the frozen candidate SHA256/integrity.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes, `latest`/`beta` tags and website `beta_version` (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, runtime dependency resolution, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate/publish preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression on the installed candidate (not device evidence): identity, 7-file inventory, dependency resolution and the nine scenarios below.
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks (no network or device execution).
- `electron-oh/release-evidence.json`: device verification summary bound to the candidate SHA256.
- `electron-oh/package-inventory.json` and `electron-oh/metadata/package.json`: packed file inventory and rewritten package metadata.
- `patchs/`: none; no source patch is required.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package. The `files/` staging copy, demos and full reports stay in the single-library project.

## Verification

Device verification used the single frozen candidate, two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 9/9 x2 |
| electron34 | Electron-OH v34.8.6 | 9/9 x2 |
| electron37 | Electron-OH v37.2.0 | 9/9 x2 |
| electron40 | Electron-OH v40.0.1 | 9/9 x2 |

The nine device cases and the host smoke cover PNG to data URI sync/async, extension-to-MIME mapping, missing-file ENOENT, PNG/SVG roundtrip to file, nested directory creation with MIME-to-extension mapping, invalid data URI rejection, blocked destination path, `requestBase64` from a controlled `127.0.0.1` HTTP server and connection-refused propagation. Baseline is recorded not-run because the candidate JavaScript is byte-identical to upstream `base64-img@1.0.4` and only package metadata differs. Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs, reports and `handoff.json` stay in the single-library project and are bound by SHA256.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
