# eslint-config-jquery 3.0.2 - Electron-OH / OpenHarmony port

Ports **eslint-config-jquery@3.0.2** to OpenHarmony PC as **@ohos-ports-electron/eslint-config-jquery@3.0.2-electron-oh.0**.

- Upstream: https://github.com/jquery/eslint-config-jquery
- Locked registry tarball: https://registry.npmjs.org/eslint-config-jquery/-/eslint-config-jquery-3.0.2.tgz
- Baseline SHA256: `aadce316783177bd98c68737fa9b24a3cd28ff2c0e5632a8a9588fadb4363713`
- Candidate SHA256: `961a478c2760ee26efa2964746e01b30c1fa4419688181e76eb785cecad371e4`
- Frozen candidate: single-library project `E:\b\eslint-jquery` (`.local/.local/candidate/ohos-ports-electron-eslint-config-jquery-3.0.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: index.js, license, package.json, readme.md. Every file except `package.json` is byte-identical to eslint-config-jquery@3.0.2; `package.json` changes only name, version, description, keywords and repository (see `patchs/0001-package-identity.patch`).  The package has no runtime dependencies.
`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, check the result equals `electron-oh/metadata/package.json`, and pack the candidate.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate preflight.
- `electron-oh/tests/smoke.cjs`: host regression on the installed candidate (not device evidence).
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks.
- `electron-oh/release-evidence.json`: device verification summary.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate with two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 50/50 x2 |
| electron34 | Electron-OH v34.8.6 | 50/50 x2 |
| electron37 | Electron-OH v37.2.0 | 50/50 x2 |
| electron40 | Electron-OH v40.0.1 | 50/50 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
