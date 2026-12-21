# pdfjs-dist 3.2.146 - Electron-OH / OpenHarmony port

Ports **pdfjs-dist@3.2.146** to OpenHarmony PC as **@ohos-ports-electron/pdfjs-dist@3.2.146-electron-oh.0**.

- Upstream source: https://github.com/mozilla/pdfjs-dist
- Locked registry tarball: undefined
- Baseline SHA256: `6d4f6b04f399aee15b8f08a30b65394c79b115d6a6da564ac16f65f221d7f00c`
- Candidate SHA256: `16c51be5a2594de933e87c9a62be6c0b69b3d810fe9b749746ba977d9cfef33d`
- Frozen candidate: single-library project `E:\p\pdfjs-dist` (`.local/candidate/ohos-ports-electron-pdfjs-dist-3.2.146-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

Zero-patch pure-runtime port: the delivery surface is the upstream npm tarball (`build/pdf.js`, `build/pdf.worker.js`, `build/pdf.sandbox.js`, `legacy/**`, `cmaps/**`, `standard_fonts/**`, `image_decoders/**`, `types/**`, `web/**`) with a rewritten `package.json`. `build/pdf.js` and `build/pdf.worker.js` are byte-identical to the upstream tarball.
The only runtime dependency is `web-streams-polyfill@^3.2.1`, declared in the package metadata. `canvas@^2.11.0` stays an optional dependency and is not required for the renderer.

`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, extract the full package, replace `package.json` from `electron-oh/metadata/package.json`, and pack the candidate.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy/candidate preflight used by the batch release flow.
- `electron-oh/tests/smoke.cjs`: host regression (version, OPS constants, Util helpers, URL/file guards).
- `patchs/`: empty; zero source patch.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate on four runtimes, two cold starts each:

| Target | Engine | Cases |
| --- | --- | --- |
| node-24 | DevNode-OH Node 24.13.0 | 11/11 x2 |
| electron34 | Electron-OH v34.8.6-release | 14/14 x2 |
| electron37 | Electron-OH 37.2.0 | 14/14 x2 |
| electron40 | Electron-OH v40.0.1-release | 14/14 x2 |

Required cases CASE-01..03/05..11 run on every target; CASE-04 is standalone-Node only (spawns an independent node) and CASE-12..15 require the Electron renderer DOM/Canvas2D. Summaries and candidate SHA are in `electron-oh/release-evidence.json`; signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
