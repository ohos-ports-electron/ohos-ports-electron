# lodash 4.18.1 - Electron-OH / OpenHarmony port

Ports **lodash@4.18.1** to OpenHarmony PC as **@ohos-ports-electron/lodash@4.18.1-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/lodash/v/4.18.1
- Locked registry tarball: https://registry.npmjs.org/lodash/-/lodash-4.18.1.tgz
- Baseline SHA256: `696942c2a488c9d7428e9ca5f12ccf03b52de01dcdbfe4d4751d392f0491ae16`
- Candidate SHA256: `6e2405148fa759f4f8dd11d197ae2fb4f9f3186c84f7861299d365249704bbaa`
- Frozen candidate: single-library project `E:\p2\lodash` (`.local/candidate/ohos-ports-electron-lodash-4.18.1-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (single-file UMD `lodash.js` and its companion builds, `package.json`, `README.md`, `LICENSE`) with a rewritten `package.json`. lodash has no runtime dependencies.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (array/collection/string helpers, template, VERSION identity).
- `patchs/`: `0001-ohos-lodash-metadata.patch` rewrites only `package.json` identity/metadata; no source patch.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 31/31 x2 |
| electron34 | Electron-OH v34.8.6 | 31/31 x2 |
| electron37 | Electron-OH v37.2.0 | 31/31 x2 |
| electron40 | Electron-OH v40.0.1 | 31/31 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
