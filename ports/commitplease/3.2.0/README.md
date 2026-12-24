# commitplease 3.2.0 - Electron-OH / OpenHarmony port

Ports **commitplease@3.2.0** to OpenHarmony PC as **@ohos-ports-electron/commitplease@3.2.0-electron-oh.0**.

- Upstream: https://github.com/jzaefferer/commitplease
- Locked registry tarball: https://registry.npmjs.org/commitplease/-/commitplease-3.2.0.tgz
- Baseline SHA256: `702f3af0abc118caffe9eabaeb9774201edc82ebf6fb0b0a20be482f62065f64`
- Candidate SHA256: `0fa3af5a6d9068fd63ff464d63c04d23906f66eb9f95e5c2ea105723e0c11c33`
- Frozen candidate: single-library project `E:\p\pc23\commitplease` (`.local/candidate/ohos-ports-electron-commitplease-3.2.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: `.editorconfig`, `.gitattributes`, `.travis.yml`, `README.md`, `commit-msg-hook.js`, `commitplease.js`, `index.js`, `install.js`, `lib/defaults.js`, `lib/sanitize.js`, `lib/styles/angular.js`, `lib/styles/jquery.js`, `lib/utils/limits.js`, `lib/utils/tickets.js`, `lib/validate.js`, `package.json`, `prepare-commit-msg-hook.js`, `test.js`, `uninstall.js`. Every file except `package.json` is byte-identical to commitplease@3.2.0; `package.json` changes only name, version and repository (see `electron-oh/metadata/package.json`). Runtime dependencies resolve from the npm registry as declared upstream: chalk ^1.1.1, git-tools ^0.2.1, ini ^1.3.4, semver ^5.1.0.
`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, replace only `package/package.json` with `electron-oh/metadata/package.json` and write the candidate tarball deterministically (upstream entry order, mode and mtime preserved; gzip mtime 0).
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate preflight.
- `electron-oh/tests/smoke.cjs`: host regression on the installed candidate (not device evidence).
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks.
- `electron-oh/release-evidence.json`: device verification summary.
- `patchs/`: `patchs/0001-scoped-package-adaptation.patch`; applied in order by `build.py` before packing.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate with two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 5/5 x2 |
| electron34 | Electron-OH v34.8.6 | 5/5 x2 |
| electron37 | Electron-OH v37.2.0 | 5/5 x2 |
| electron40 | Electron-OH v40.0.1 | 5/5 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
