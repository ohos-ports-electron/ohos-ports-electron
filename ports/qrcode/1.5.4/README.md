# qrcode 1.5.4 - Electron-OH / OpenHarmony port

Ports **qrcode@1.5.4** to OpenHarmony PC as **@ohos-ports-electron/qrcode@1.5.4-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/qrcode/v/1.5.4
- Locked registry tarball: https://registry.npmjs.org/qrcode/-/qrcode-1.5.4.tgz
- Baseline SHA256: `0c7274f0c299f39c2fddf54a2e0039b785977b0173c02d0b3f65fad68923e2b0`
- Candidate SHA256: `17914469abf933104459fc7ef06ca82398bd5a747e9c45a0c147c9761fa78f2a`
- Frozen candidate: single-library project `E:\p2\qrcode` (`.local/candidate/ohos-ports-electron-qrcode-1.5.4-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (`lib/`, `helper/`, `bin/qrcode`, `README.md`, `license`, `package.json`) with a rewritten `package.json`. Runtime dependencies `dijkstrajs`, `pngjs` and `yargs` are installed by npm from the registry and are not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (create/segments/version/error-correction, PNG buffer decoded with pngjs, SVG/UTF-8/terminal strings, data URL, stream, toFile, toCanvas contract, error contract, Kanji helper, bin/qrcode CLI).
- `patchs/`: `0001-ohos-qrcode-metadata.patch` rewrites only `package.json` identity/metadata; no source patch.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 10/10 x2 |
| electron34 | Electron-OH v34.8.6 | 10/10 x2 |
| electron37 | Electron-OH v37.2.0 | 10/10 x2 |
| electron40 | Electron-OH v40.0.1 | 10/10 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
