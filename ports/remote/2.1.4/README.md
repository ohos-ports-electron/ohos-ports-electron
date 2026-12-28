# remote 2.1.4 - Electron-OH / OpenHarmony port

Ports **@electron/remote@2.1.4** to OpenHarmony PC as **@ohos-ports-electron/remote@2.1.4-electron-oh.0**.

- Upstream package: https://www.npmjs.com/package/@electron/remote/v/2.1.4
- Locked registry tarball: https://registry.npmjs.org/@electron/remote/-/remote-2.1.4.tgz
- Baseline SHA256: `8c6e07b6c0b43494faaa39240e2d9c845e252af6d019e25217056a40bf12a497`
- Candidate SHA256: `08a37526a64b992c31be012e868fbcbdc49384a365dd5cd3557707a1977a03bf`
- Frozen candidate: single-library project `E:\p2\remote` (`.local/candidate/ohos-ports-electron-remote-2.1.4-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The delivery surface is the complete upstream tarball (28 files: `main/`, `renderer/`, `dist/src/{common,main,renderer}/**` with type declarations, `index.d.ts`, `LICENSE`, `README.md`) with a rewritten `package.json`. The package has no runtime dependencies; `electron >= 13.0.0` is a peer dependency supplied by the Electron-OH runtime.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Why there is no runtime patch

The reference adaptation workspace is the same source as the published 2.1.4 (its commit is two dependabot-only commits ahead of the `v2.1.4` tag and its own `tsc` build output is byte-identical to the published files). Its single source patch adds a build entry that runs the upstream `tsc` prepack build, which the published tarball already is, and the adaptation question it verified on Electron-OH 37.2.0 (renderer callbacks delivered by `webContents.sendToFrame` without a numeric `senderId`) is answered by upstream code: `hasSenderId` in `dist/src/renderer/remote.js` skips the sender check for such messages. The port therefore republishes the published build unchanged; the literal messages that name `@electron/remote` are upstream text.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, replace `package.json` from `electron-oh/metadata/package.json`, check the inventory and pack the candidate deterministically.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression without Electron (identity, inventory and the main/renderer modules through an in-process `electron` stand-in; see the file header for what it does and does not cover).
- `patchs/`: `0001-ohos-remote-metadata.patch` rewrites only `package.json` identity/metadata; there is no runtime patch.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| electron34 | Electron-OH v34.8.6 | 5/5 x2 |
| electron37 | Electron-OH v37.2.0 | 5/5 x2 |
| electron40 | Electron-OH v40.0.1 | 5/5 x2 |

Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
