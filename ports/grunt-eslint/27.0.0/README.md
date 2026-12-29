# grunt-eslint 27.0.0 - Electron-OH / OpenHarmony port

Ports **grunt-eslint@27.0.0** to OpenHarmony PC as **@ohos-ports-electron/grunt-eslint@27.0.0-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/grunt-eslint/v/27.0.0
- Locked registry tarball: https://registry.npmjs.org/grunt-eslint/-/grunt-eslint-27.0.0.tgz
- Baseline SHA256: `f06b8796f781de35ef51ee9ff82aee089462567483ef98ce9673ba2d8d88980b`
- Candidate SHA256: `47258076ab6c39aaacd74cfde0cdd868691dcf414a76fc7a50fdca86f9ef0665`
- Frozen candidate: single-library project `E:\p2\grunt-eslint` (`.local/candidate/ohos-ports-electron-grunt-eslint-27.0.0-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (`tasks/eslint.js`, `package.json`, `readme.md`, `license`) with a rewritten `package.json` and the single audited interop hunk in `tasks/eslint.js`. `chalk` (^6, ESM-only) and `eslint` (^10.9.1) are regular npm dependencies installed from the registry; `grunt` (>=1) is a peer dependency supplied by the consuming project (npm 7+ installs it automatically). Nothing is vendored.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (identity, task registration without require(esm), lint warnings and errors through the plugin with the real ESLint dependency, quiet, maxWarnings, failOnError, fix, outputFile and silent, empty-input branch (dynamic chalk import), unknown formatter).
- `patchs/`: `0001-ohos-grunt-eslint-metadata.patch` rewrites only `package.json` identity/metadata; `0002-ohos-grunt-eslint-chalk-esm-interop.patch` is the single audited source change in `tasks/eslint.js` (chalk@6 ESM interop: The port loads chalk lazily in that branch with a dynamic `import('chalk')` and uses its default export, which works on hosts without `require(esm)` (Node 20.18.1 embedded in Electron-OH 34) as well as on hosts where `require('chalk')` only yields the module namespace.).

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH node v24.13.0 | 13/13 x2 |
| electron34 | Electron-OH v34.8.6 | 13/13 x2 |
| electron37 | Electron-OH v37.2.0 | 13/13 x2 |
| electron40 | Electron-OH v40.0.1 | 13/13 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
