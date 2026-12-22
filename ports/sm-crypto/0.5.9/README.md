# sm-crypto 0.5.9 - Electron-OH / OpenHarmony port

Ports **sm-crypto@0.5.9** to OpenHarmony PC as **@ohos-ports-electron/sm-crypto@0.5.9-electron-oh.0**.

- Upstream source: https://github.com/JuneAndGreen/sm-crypto
- Locked registry tarball: https://registry.npmjs.org/sm-crypto/-/sm-crypto-0.5.9.tgz
- Baseline SHA256: `20cf0839de28643e31a9b54aea3bd5fc8b3e20df121a0bdf8f02e625a03b4235`
- Candidate SHA256: `f06ced6369c3c7dfce5fa432f5c407120589886caa82fa49b61a73ad872b1a71`
- Frozen candidate: single-library project `E:\p\sm-crypto` (`.local/candidate/ohos-ports-electron-sm-crypto-0.5.9-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the upstream `src/` CommonJS implementation plus `README.md`, `LICENCE_MIT` and a rewritten `package.json`.
The upstream `dist/*.js` files are a stale webpack3/babel6 UMD prebuild and are intentionally excluded. The only runtime dependency is `jsbn@^1.1.0`, declared in the package metadata and resolved nested under the package.

The npm tarball contains exactly: `LICENCE_MIT`, `README.md`, `package.json`, `src/index.js`, `src/sm2/*.js`, `src/sm3/index.js`, `src/sm4/index.js`.
`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, stage only `src/`, `README.md`, `LICENCE_MIT`, replace `package.json` from `electron-oh/metadata/package.json`, and pack the candidate.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (SM3/SM4 KAT, SM2 keygen/sign/verify).
- `patchs/`: empty; zero source patch.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate on four runtimes, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH Node 24.13.0 | 5/5 x2 |
| electron34 | Electron-OH v34.8.6-release | 5/5 x2 |
| electron37 | Electron-OH 37.2.0 | 5/5 x2 |
| electron40 | Electron-OH v40.0.1-release | 5/5 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
