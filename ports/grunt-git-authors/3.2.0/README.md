# grunt-git-authors 3.2.0 - Electron-OH / OpenHarmony port

Ports **grunt-git-authors@3.2.0** to OpenHarmony PC as **@ohos-ports-electron/grunt-git-authors@3.2.0-electron-oh.0**.

- Upstream: https://github.com/scottgonzalez/grunt-git-authors
- Locked registry tarball: https://registry.npmjs.org/grunt-git-authors/-/grunt-git-authors-3.2.0.tgz
- Baseline SHA256: `1ffd06b67cc28108f0d562cdfb02aff50ae1eb4d48417a9f4c65cc79bf869ed7`
- Candidate SHA256: `6ba3b6f614257780e27e958c50c3214661ce0ee28babfbb1559d9d7dbe90ffc7`
- Frozen candidate: single-library project `E:\p\pc23\grunt-authors` (`.local/candidate/ohos-ports-electron-grunt-git-authors-3.2.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: `.jshintrc`, `.npmignore`, `Gruntfile.js`, `LICENSE.txt`, `README.md`, `index.js`, `package.json`, `tasks/git-authors.js`. Every file except `package.json` is byte-identical to grunt-git-authors@3.2.0; `package.json` changes only name, version and repository (see `electron-oh/metadata/package.json`). Runtime dependencies resolve from the npm registry as declared upstream: spawnback ~1.0.0.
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
| node-24 | DevNode-OH node v24.13.0 | 12/12 x2 |
| electron34 | Electron-OH v34.8.6 | 12/12 x2 |
| electron37 | Electron-OH v37.2.0 | 12/12 x2 |
| electron40 | Electron-OH v40.0.1 | 12/12 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
