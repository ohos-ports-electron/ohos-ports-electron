# cron 2.4.4 - Electron-OH / OpenHarmony port

Ports **cron@2.4.4** to OpenHarmony PC as **@ohos-ports-electron/cron@2.4.4-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/cron/v/2.4.4
- Locked registry tarball: https://registry.npmjs.org/cron/-/cron-2.4.4.tgz
- Baseline SHA256: `0d9dd104aa3037c4ab51c04eb9b77e7eb3a8bacbb3a6ab52727c7af5f889e7f3`
- Candidate SHA256: `3df92c4b4d83c08305366d9f4ef40c2b18eaa955c55856b3f4257c1bef30e4c2`
- Frozen candidate: single-library project `E:\q\cron` (`.local/candidate/ohos-ports-electron-cron-2.4.4-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (9 files: `lib/cron.js`, `lib/job.js`, `lib/time.js`, `types/index.d.ts`, `types/index.test-d.ts`, `CHANGELOG.md`, `LICENSE`, `README.md`, `package.json`) with a rewritten `package.json`. `lib/` and `types/` are byte-identical to the published upstream package; only npm identity/metadata differs.

The runtime dependencies `luxon@~3.3.0` and `@types/luxon@~3.3.0` stay regular npm dependencies installed from the registry; nothing is bundled into the package.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Why there is no runtime patch

This is a pure-JavaScript library with no native code and no platform API replacement: cron expression parsing, IANA timezone / UTC offset scheduling, DST transitions and CronJob lifecycle (timers, `unrefTimeout`, one-shot Date jobs, command-type callbacks through `child_process.spawn`) run unchanged on the Node runtime of Electron-OH and on standalone OpenHarmony Node. The port therefore republishes the published build unchanged and keeps the reference adaptation's zero-patch result.

This version is not yet published to npm; the first release is a maintainer-authenticated manual `npm publish` (`beta`, with `latest` also pointing at the version), and later trusted main pushes verify the same frozen bytes and tags (see `docs/RELEASING.md`).

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory, pack the candidate with npm and require the frozen candidate SHA256/integrity.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, inventory, parsing/validation, next-run/timezone/offset, DST, CronJob lifecycle, command-type spawn).
- `patchs/`: `0001-ohos-cron-metadata.patch` rewrites only `package.json` identity/metadata; no source patch.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 5/5 x2 |
| electron34 | Electron-OH v34.8.6 | 5/5 x2 |
| electron37 | Electron-OH v37.2.0 | 5/5 x2 |
| electron40 | Electron-OH v40.0.1 | 5/5 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
