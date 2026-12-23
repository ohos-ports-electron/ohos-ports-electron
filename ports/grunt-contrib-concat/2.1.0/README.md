# grunt-contrib-concat 2.1.0 - Electron-OH / OpenHarmony port

Ports **grunt-contrib-concat@2.1.0** to OpenHarmony PC as **@ohos-ports-electron/grunt-contrib-concat@2.1.0-electron-oh.0**.

- Upstream: https://github.com/gruntjs/grunt-contrib-concat
- Locked registry tarball: https://registry.npmjs.org/grunt-contrib-concat/-/grunt-contrib-concat-2.1.0.tgz
- Baseline SHA256: `49f7b26f1ecacef67310b8e898a371bbf02ffd2fc580d704403502925bc2f6ca`
- Candidate SHA256: `aa26ede64739641fbef9f4c8b0bf99509b66caaec448958cd8efd8d3586c0701`
- Frozen candidate: single-library project `E:\b\grunt-concat` (`.local/.local/candidate/ohos-ports-electron-grunt-contrib-concat-2.1.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: README.md, package.json, tasks/concat.js, tasks/lib/comment.js, tasks/lib/sourcemap.js. Every file except `package.json` is byte-identical to grunt-contrib-concat@2.1.0; `package.json` changes only name, version, description, keywords and repository (see `patchs/0001-package-identity.patch`).  Runtime dependencies resolve from the npm registry as declared upstream: `chalk` (^4.1.2, verified with 4.1.2), `source-map` (^0.5.3, verified with 0.5.7). Peer dependency (not bundled): `grunt@>=1.4.1`.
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
| node-24 | DevNode-OH node v24.13.0 | 13/13 x2 |
| electron34 | Electron-OH v34.8.6 | 13/13 x2 |
| electron37 | Electron-OH v37.2.0 | 13/13 x2 |
| electron40 | Electron-OH v40.0.1 | 13/13 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
