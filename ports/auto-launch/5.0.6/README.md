# auto-launch 5.0.6 - Electron-OH / OpenHarmony port

Ports **auto-launch@5.0.6** to OpenHarmony PC as **@ohos-ports-electron/auto-launch@5.0.6-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/auto-launch/v/5.0.6
- Locked registry tarball: https://registry.npmjs.org/auto-launch/-/auto-launch-5.0.6.tgz
- Baseline SHA256: `a56666743cc09a3d32a00226609c641ba06e48fabe8fa0c0b9f180f34fa9e56b`
- Candidate SHA256: `942dc1ce7752b95377e4569aba7490e910362ae93e41dc685eb7120155be2caa`
- Candidate integrity: `sha512-TiuUKLtygl/h6ZpFHts7Vi7oZyOBIa7S3/PaJBc82UIDZNny1NrfY17yoYPQslTHqFs4v3xOrbCg0iO+BtiMuA==`
- Frozen candidate: single-library project `E:\q\auto-launch` (`.local/candidate/ohos-ports-electron-auto-launch-5.0.6-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream npm tarball (8 files) with `dist/index.js` patched and `package.json` rewritten:

- `dist/index.js` (CommonJS `AutoLaunch` constructor): patched by `patchs/0001-ohos-platform-dispatch.patch` (2 hunks).
- `dist/AutoLaunchLinux.js`: file-based desktop entry backend, unchanged.
- `dist/AutoLaunchMac.js`: macOS backend, unchanged.
- `dist/AutoLaunchWindows.js`: Windows registry backend, unchanged.
- `dist/fileBasedUtilities.js`: create/stat/unlink helper, unchanged.
- `LICENSE.md` (MIT) and `README.md` (upstream README): unchanged.
- `package.json`: npm identity/metadata (`@ohos-ports-electron/auto-launch`, `5.0.6-electron-oh.0`, description, repository directory `ports/auto-launch/5.0.6`, keywords, engine, declared runtime dependencies).

`dist/AutoLaunchLinux.js`, `dist/AutoLaunchMac.js`, `dist/AutoLaunchWindows.js`, `dist/fileBasedUtilities.js`, `LICENSE.md` and `README.md` are byte-identical to the published upstream package; only `dist/index.js` and `package.json` differ. `electron-oh/package-inventory.json` is the per-file SHA256 inventory checked by `build.py`.

## Patches and OpenHarmony behaviour

`patchs/0001-ohos-platform-dispatch.patch` applies two hunks to the published compiled `dist/index.js` (the upstream npm tarball ships compiled `dist/*.js` only, no CoffeeScript sources); the resulting `dist/index.js` is byte-identical to the reference adapted build:

- With `process.platform` matching `openharmony`, the constructor dispatches to the existing file-based desktop entry backend (`dist/AutoLaunchLinux.js`) instead of throwing `Unsupported platform`.
- With `process.platform` matching `openharmony` and `OHPT_APP_PATH` set, Electron/NW.js auto path detection uses `OHPT_APP_PATH` instead of `process.execPath` (on Electron-OH `process.execPath` is `/system/bin/appspawn`).

On OpenHarmony this means the library writes and removes `<HOME>/.config/autostart/<appName>.desktop` (the library's existing Linux backend). It is **not** an OpenHarmony OS-level login-item or reboot autostart API; the device suite asserts real file creation, exact 8-line content, `--hidden` handling, query and removal, and error propagation only. Windows/macOS/Linux/freebsd behaviour is unchanged.

Runtime dependencies are pure JavaScript and stay declared in `package.json` (nothing is bundled): `applescript@^1.0.0` (1.0.0), `mkdirp@^0.5.1` (0.5.1), `path-is-absolute@^1.0.0` (1.0.1), `untildify@^3.0.2` (3.0.2), `winreg@1.2.4`; `mkdirp@0.5.1` depends on `minimist@0.0.8`.

This version is not yet published to npm; the first release is a maintainer-authenticated manual `npm publish` (`beta`, with `latest` also pointing at the version), and later trusted main pushes verify the same frozen bytes and tags (see `docs/RELEASING.md`).

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order (patch hashes from the lock), replace `package.json` from `electron-oh/metadata/package.json`, `npm pack --ignore-scripts`, check the 8-file inventory and require the frozen candidate SHA256/integrity.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate; unless `ENABLE_ELECTRON_OH_PUBLISH=1` it only verifies, and on trusted main pushes it confirms the already-published registry bytes, `latest`/`beta` tags and website `beta_version` (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline/candidate identity, hashes, integrity, patch and dependency hashes, repository directory, channel (`beta`, required `latest` and `beta`).
- `electron-oh/metadata/package.json`: rewritten npm identity/metadata copied over the baseline `package.json`.
- `electron-oh/package-inventory.json`: 8-file SHA256 inventory checked by `build.py` and `release.py`.
- `electron-oh/release-evidence.json`: four-target device evidence summary bound to the frozen candidate SHA256.
- `electron-oh/tools/release_channel.py`: verbatim copy of the shared channel policy/candidate preflight tool.
- `electron-oh/tests/smoke.cjs`: host regression (identity, 8-file inventory, dependency resolution and the nine scenarios: constructor normalization, auto path detection, platform dispatch, enable/query/disable lifecycle, hidden launch, enable failure, disable failure, isEnabled fallback, OpenHarmony dispatch; plus OpenHarmony `OHPT_APP_PATH` fallback).
- `electron-oh/tests/release-contract.py`: channel/publish-argv/tag-write/registry/catalog/guard negative checks.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package. The `files/` staging copy, demos and full reports stay in the single-library project.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Candidate cases | Baseline |
| --- | --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 9/9 x2 | failed 2/9 x2 (`Unsupported platform`) |
| electron34 | Electron-OH v34.8.6 | 9/9 x2 | not-run |
| electron37 | Electron-OH v37.2.0 | 9/9 x2 | not-run |
| electron40 | Electron-OH v40.0.1 | 9/9 x2 | not-run |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
