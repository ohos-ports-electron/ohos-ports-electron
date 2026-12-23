# node-cron 4.6.0 - Electron-OH / OpenHarmony port

Ports **node-cron@4.6.0** to OpenHarmony PC as **@ohos-ports-electron/node-cron@4.6.0-electron-oh.0**.

- Upstream: https://github.com/node-cron/node-cron
- Locked registry tarball: https://registry.npmjs.org/node-cron/-/node-cron-4.6.0.tgz
- Baseline SHA256: `78766bf4f4de32b009259e4e780a9ac8cd7155da970052427e68518cbeecfd32`
- Candidate SHA256: `94da242519b76990fd397c3b47bdab379a18a15b548165f7e241877b6d7c6a1c`
- Frozen candidate: single-library project `E:\b\node-cron` (`.local/.local/candidate/ohos-ports-electron-node-cron-4.6.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: LICENSE.md, README.md, dist/_shared.cjs, dist/_shared.cjs.map, dist/_shared.js, dist/_shared.js.map, dist/daemon.cjs, dist/daemon.cjs.map, dist/daemon.js, dist/daemon.js.map, dist/node-cron.cjs, dist/node-cron.cjs.map, dist/node-cron.d.cts, dist/node-cron.d.ts, dist/node-cron.js, dist/node-cron.js.map, package.json. The package.json identity patch changes only name, version, description, keywords and repository (see `patchs/0001-package-identity.patch`). Compiled effect of the OpenHarmony background-daemon fork patch: fork the daemon with the private-HNP node binary, --jitless and a cleaned environment when process.platform is openharmony or ohos; other platforms keep the default fork path. It applies to dist/node-cron.cjs, dist/node-cron.cjs.map, dist/node-cron.js, dist/node-cron.js.map (see `patchs/0002-ohos-background-daemon-fork.dist.patch`); every other file is byte-identical to node-cron@4.6.0. The source patch is kept in `patchs/source/` for provenance; it was applied to the v4.6.0 release source and built with the upstream rollup configuration, which reproduces every other published dist file byte-for-byte.  The package has no runtime dependencies.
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
| node-24 | DevNode-OH node v24.13.0 | 11/11 x2 |
| electron34 | Electron-OH v34.8.6 | 11/11 x2 |
| electron37 | Electron-OH v37.2.0 | 11/11 x2 |
| electron40 | Electron-OH v40.0.1 | 11/11 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
