# node-jsencrypt 1.0.0 - Electron-OH / OpenHarmony port

Ports **node-jsencrypt@1.0.0** to OpenHarmony PC as **@ohos-ports-electron/node-jsencrypt@1.0.0-electron-oh.0**.

- Upstream: https://github.com/ArnaudValensi/node-jsencrypt
- Locked registry tarball: https://registry.npmjs.org/node-jsencrypt/-/node-jsencrypt-1.0.0.tgz
- Baseline SHA256: `9bcce008b89466476ddcbf1b9250a2b426f30c3f37ffb75f7173ac38487dac8d`
- Candidate SHA256: `d87c76d3a7492df7fdad72aa7fd927c0a8878e2743a82af7e251c649ce62554a`
- Frozen candidate: single-library project `E:\p\pc23\jsencrypt` (`.local/candidate/ohos-ports-electron-node-jsencrypt-1.0.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: `.npmignore`, `LICENSE`, `README.md`, `index.js`, `package.json`. Every file except `package.json` is byte-identical to node-jsencrypt@1.0.0; `package.json` changes only name, version and repository (see `electron-oh/metadata/package.json`). Runtime dependencies resolve from the npm registry as declared upstream: get-random-values ^1.2.0.
`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, replace only `package/package.json` with `electron-oh/metadata/package.json` and write the candidate tarball deterministically (upstream entry order, mode and mtime preserved; gzip mtime 0).
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate preflight.
- `electron-oh/tests/smoke.cjs`: host regression on the installed candidate (not device evidence).
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks.
- `electron-oh/release-evidence.json`: device verification summary.
- `patchs/`: empty; no source patch is required.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate with two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 8/8 x2 |
| electron34 | Electron-OH v34.8.6 | 8/8 x2 |
| electron37 | Electron-OH v37.2.0 | 8/8 x2 |
| electron40 | Electron-OH v40.0.1 | 8/8 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
