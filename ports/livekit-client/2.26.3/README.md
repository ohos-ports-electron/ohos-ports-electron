# livekit-client 2.26.3 → @ohos-ports-electron/livekit-client

Electron-OH / OpenHarmony Node port of [`livekit-client`](https://www.npmjs.com/package/livekit-client) 2.26.3 (browser WebRTC client SDK, consumed by an Electron-OH renderer).

Release identity: `@ohos-ports-electron/livekit-client@2.26.3-electron-oh.0`, channel `electron-oh` (required tags `latest` + `electron-oh`, per the recorded user override in `electron-oh/channel-override.json`).

## What is in the npm package (1210 files)

The candidate is a **release-identity repack of the upstream tarball**: every upstream byte is preserved except `package.json` (name/version/repository/bugs/homepage) and `README.md` (port notice prepended). The unmodified upstream baseline passed the same four-target device suite, so **no functional patch is applied**.

| Package path | Files | Source / role |
| --- | --- | --- |
| `package.json` | 1 | upstream manifest + release identity (patch `0001`) |
| `README.md` | 1 | port notice + upstream README (`electron-oh/PACKAGE_README.md`) |
| `LICENSE` | 1 | upstream Apache-2.0 license, unchanged |
| `dist/livekit-client.umd.js` (+ `.map`) | 2 | upstream UMD browser build (the entry the renderer loads) |
| `dist/livekit-client.esm.mjs` (+ `.map`) | 2 | upstream ESM browser build |
| `dist/livekit-client.e2ee.worker.js/.mjs` and `dist/livekit-client.fm.worker.js/.mjs` (+ `.map`) | 8 | upstream worker artifacts required by the packaged exports |
| `dist/core/**` | 544 | upstream `./core` bundle and declarations |
| `dist/src/**` | 326 | upstream type declarations for the main entry and workers |
| `dist/ts4.2/**` | 163 | upstream down-levelled declarations for TypeScript 4.2 consumers |
| `src/**` | 162 | upstream TypeScript sources shipped by the published package |

Runtime dependencies (`@livekit/protocol`, `@livekit/mutex`, `webrtc-adapter`, `jose`, `loglevel`, `machina`, `sdp-transform`, `tslib`, `typed-emitter`, `events`) are **bundled into the distributed builds**; `@types/dom-mediacapture-record` remains a peer dependency. There are no platform-specific binaries, no install lifecycle scripts and no native build.

## Recipe files (this directory)

| File | Role | Enters npm package? |
| --- | --- | --- |
| `patchs/0001-ohos-livekit-client-metadata.patch` | package.json release-identity diff vs the locked baseline | applied to generate `package.json` |
| `build.sh` → `electron-oh/tools/build.py` | fetch locked baseline, verify integrity, apply patch, copy package README, deterministic archive; asserts byte-equality with the frozen candidate | no (build tool) |
| `publish.sh` → `electron-oh/tools/release.py` | publish guard: disabled unless trusted CI enables it; verifies frozen bytes, recipe, device evidence, channel; uploads the **same** tgz | no |
| `electron-oh/inputs.lock.json` | baseline URL/SHA256/integrity, candidate identity/hashes, patch hash, full 1210-file inventory, validation Node versions | no |
| `electron-oh/PACKAGE_README.md` | final package README | copied to `README.md` |
| `electron-oh/package-inventory.json` | per-file SHA256 of the candidate | no |
| `electron-oh/channel-override.json` | user channel instruction (electron-oh + latest) | no |
| `electron-oh/tools/release_channel.py` | channel policy check / guarded publish / tag-write check / final verify | no |
| `electron-oh/tests/` | host regression (`host.cjs` + shared common cases + locked test deps), channel contract tests, test plan copy | no |
| `electron-oh/release-evidence.json` | device evidence summary + archive pointer | no |

## Build handoff vs candidate

`build.sh --output <dir>` produces `candidate.tgz` + `manifest.json` from the locked registry input. The frozen candidate verified on devices lives in the single-library project (`ohosPortingSource/livekit-client/artifacts/candidate.tgz`, SHA256 `8142c8523625d3fea94e7d8dd29af59d465c767a6f8694017fbdcffca429d048`). The recipe replay reproduces those exact bytes; CI binds the artifact to the commit and recipe hashes. **Electron engines, HAPs, HNP runtimes, the DevEco SDK and the LiveKit test fixture are validation carriers only — none of them enter the npm package.**

## Validation scope

Same frozen tgz, two cold starts per target:

| Target | Runtime | Cases |
| --- | --- | --- |
| standalone OpenHarmony Node | Node 24.13.0 (private HNP, jitless) | 7/7 common cases |
| Electron-OH 34 | v34.8.6-release (Chromium 132, Node 20.18.1) | 14/14 |
| Electron-OH 37 | 37.2.0 (Chromium 138, Node 22.17.0) | 14/14 |
| Electron-OH 40 | v40.0.1-release (Chromium 144, Node 24.11.1) | 14/14 |

The standalone runtime has no WebRTC and runs V8 jitless (no WebAssembly), so endpoint `fetch` and all media cases are validated in the Chromium renderer, where the library is actually consumed. The LiveKit server is a pinned local fixture (v1.14.0, TCP ICE) exposed to the device over `hdc rport`.

See also the repository [`docs/RELEASING.md`](../../../../docs/RELEASING.md) and [`electron-oh/README.md`](electron-oh/README.md). This version is published only by the trusted release workflow; see `electron-oh/release-evidence.json` for the exact device reports.
