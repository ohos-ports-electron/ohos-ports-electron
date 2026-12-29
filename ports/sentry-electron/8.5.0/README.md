# sentry-electron 8.5.0 - Electron-OH / OpenHarmony port

Ports **@sentry/electron@8.5.0** to OpenHarmony PC as **@ohos-ports-electron/sentry-electron@8.5.0-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@sentry/electron/v/8.5.0
- Locked registry tarball: https://registry.npmjs.org/@sentry/electron/-/electron-8.5.0.tgz
- Baseline SHA256: `b00efb72ba27f9d82ccfe384054eb1f1acdca2f982d265b2069f50b5bc1ded38`
- Candidate SHA256: `934b585946a231fa8b82f5f0a270d47230f758cc7ff4143461489946080c8ab9`
- Frozen candidate: single-library project `E:\p2\sentry-electron` (`.local/candidate/ohos-ports-electron-sentry-electron-8.5.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (517 files: `index.js`, `common/`, `main/`, `renderer/`, `preload/`, `utility/`, `native/` and their `esm/` builds with type declarations and source maps, `CHANGELOG.md`, `README.md`, `LICENSE`) with a rewritten `package.json` and the audited OpenHarmony guards in eight files (four main-process modules in their CommonJS and ESM builds). Runtime dependencies `@sentry/browser`, `@sentry/conventions`, `@sentry/core`, `@sentry/node` and `@sentry/server-utils` are installed by npm from the registry; the optional peer `@sentry/node-native` is not vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Native components

There is no native build step and no native binary in this package. `@sentry/electron@8.5.0` ships pure JavaScript; the SDK's only native component is the optional peer dependency `@sentry/node-native@11.16.0` (a separate npm package wrapping `@sentry/node-native-stacktrace`), which has no OpenHarmony build and is neither vendored nor cross-compiled here, exactly as in the reference adaptation. The `/native` entry stays exported and raises a module-not-found error for the peer; every other entry works without it.

## OpenHarmony guards

The four guards of the reference adaptation (`patches/0001`, `0002`, `0003` and `0005` there) are transcribed onto the published build files as literal rewrites:

| Patch | Module | Guard |
| --- | --- | --- |
| `0002-ohos-sentry-electron-get-app-memory-guard.patch` | `main/integrations/electron-context.js` (+ `esm/`) | `getAppMemory` tolerates empty, partial or failing `app.getAppMetrics()` results |
| `0003-ohos-sentry-electron-preload-setpreloads-fallback.patch` | `main/electron-normalize.js` (+ `esm/`) | `setPreload` falls back to `getPreloads`/`setPreloads` when the session has no `registerPreloadScript` |
| `0004-ohos-sentry-electron-merge-enable-features.patch` | `main/integrations/renderer-anr.js` (+ `esm/`) | the renderer event-loop-block integration merges the `enable-features` switch instead of overwriting it |
| `0005-ohos-sentry-electron-utility-process-gone-forward.patch` | `main/integrations/child-process.js` (+ `esm/`) | `childProcessIntegration.setup` forwards the abnormal exit of `utilityProcess.fork` children through the same message and breadcrumb generation point |

Each guard is a platform-gated branch that keeps the upstream expression for every other platform. The reference gates on `openharmony` only; the port gates on `openharmony` or `ohos` because Electron-OH 40 reports `process.platform === "ohos"` while 34 and 37 report `openharmony`. Source maps of the patched modules are untouched.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression without Electron (identity, inventory, the guards under simulated platforms through an `electron` stand-in; see the file header for what it does and does not cover).
- `patchs/`: `0001-ohos-sentry-electron-metadata.patch` rewrites only `package.json` identity/metadata; `0002`-`0005` carry the four guards listed above.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| electron34 | Electron-OH v34.8.6 | 32/32 x2 |
| electron37 | Electron-OH v37.2.0 | 32/32 x2 |
| electron40 | Electron-OH v40.0.1 | 32/32 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
