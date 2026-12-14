# react-dialog 1.3.4 → @ohos-ports-electron/react-dialog

Electron-OH / OpenHarmony Node port of [`@radix-ui/react-dialog`](https://www.npmjs.com/package/@radix-ui/react-dialog) 1.3.4 (Radix UI Primitives monorepo, `packages/react/dialog`).

Release identity: `@ohos-ports-electron/react-dialog@1.3.4-electron-oh.0`, channel `electron-oh` (required tags `latest` + `electron-oh`, per the recorded user override in `electron-oh/channel-override.json`).

## What is in the npm package (17 files)

The candidate is a **release-identity repack of the upstream tarball**: every upstream byte is preserved except `package.json` (name/version/repository/bugs/homepage) and `README.md` (port notice prepended). The unmodified upstream baseline passed the same four-target device suite, so **no functional patch is applied**.

| Package path | Source / role |
| --- | --- |
| `package.json` | upstream manifest + release identity (patch `0001`) |
| `README.md` | port notice + upstream README (`electron-oh/PACKAGE_README.md`) |
| `LICENSE` | upstream MIT license, unchanged |
| `dist/index.js`, `dist/index.mjs` (+ `.map`) | upstream built CJS / ESM entry, unchanged |
| `dist/dialog.d.ts`, `dist/dialog.d.mts`, `dist/index.d.ts`, `dist/index.d.mts` (+ `.map`) | upstream type declarations, unchanged |
| `src/dialog.tsx`, `src/index.ts` | upstream TS source shipped by the published package, unchanged |

Runtime dependencies (`@radix-ui/react-*` primitives, `@radix-ui/utils`, `react-remove-scroll`) are **not bundled**; they resolve from the public registry exactly as upstream. `react` / `react-dom` remain peer dependencies. There are no platform-specific binaries, no install lifecycle scripts, and no native build.

## Recipe files (this directory)

| File | Role | Enters npm package? |
| --- | --- | --- |
| `patchs/0001-ohos-react-dialog-metadata.patch` | package.json release-identity diff vs the locked baseline | applied to generate `package.json` |
| `build.sh` → `electron-oh/tools/build.py` | fetch locked baseline, verify integrity, apply patch, copy package README, deterministic archive; asserts byte-equality with the frozen candidate | no (build tool) |
| `publish.sh` → `electron-oh/tools/release.py` | publish guard: disabled unless trusted CI enables it; verifies frozen bytes, recipe, device evidence, channel; uploads the **same** tgz | no |
| `electron-oh/inputs.lock.json` | baseline URL/SHA256/integrity, candidate identity/hashes, patch hash, full package inventory, validation dependency lock | no |
| `electron-oh/PACKAGE_README.md` | final package README | copied to `README.md` |
| `electron-oh/package-inventory.json` | per-file SHA256 of the candidate | no |
| `electron-oh/channel-override.json` | user channel instruction (electron-oh + latest) | no |
| `electron-oh/tools/release_channel.py` | channel policy check / guarded publish / tag-write check / final verify | no |
| `electron-oh/tests/` | host regression (`host.cjs` + shared suite + locked test deps), channel contract tests | no |
| `electron-oh/release-evidence.json` | device evidence summary + archive pointer | no |

## Build handoff vs candidate

`build.sh --output <dir>` produces `candidate.tgz` + `manifest.json` from the locked registry input. The frozen candidate verified on devices lives in the single-library project (`ohosPortingSource/react-dialog/artifacts/candidate.tgz`, SHA256 `34d3eebdea8faf4b1706464260e3b2bf5d0b8c2d190b6c82b7c9bd49741276af`). The recipe replay must reproduce those exact bytes; CI binds the artifact to the commit and recipe hashes. **Electron engines, HAPs, HNP runtimes and the DevEco SDK are validation carriers only — none of them enter the npm package.**

## Install deps vs test deps

- Install: `npm i @ohos-ports-electron/react-dialog@electron-oh` pulls the library + its normal registry dependencies; peers `react`/`react-dom` are supplied by the app.
- Test (not published): the device/host suite uses `react@19.3.0`, `react-dom@19.3.0` and the verified `@ohos-ports-electron/jsdom@31.3.0-electron-oh.0` DOM fixture. The fixture is a test dependency only. Ordinary Node 20.18.1 lacks Iterator helpers the fixture needs; Electron-OH 34's newer V8 has them (its device evidence is separate). See `electron-oh/tests/host.cjs`.

## Verification

Device matrix (two cold starts each, exact engine fingerprints in `electron-oh/release-evidence.json`): standalone OpenHarmony Node 24.13.0 (12/12), Electron-OH v34.8.6-release (13/13), 37.2.0 (13/13, reference), v40.0.1-release (13/13). Suite covers trigger/portal/ARIA wiring, focus management, Escape/outside-pointer dismiss, controlled state, modal suppression, scroll lock, SSR, cleanup, plus a real-Chromium renderer smoke on Electron. Full reports, HAPs and handoff: single-library project `ohosPortingSource/react-dialog` (evidence archive linked in `release-evidence.json`).

## Links

- Repository releasing guide: [docs/RELEASING.md](../../../docs/RELEASING.md)
- CI workflow: [.github/workflows/react-dialog-electron-oh.yml](../../../.github/workflows/react-dialog-electron-oh.yml)
- Recipe detail: [electron-oh/README.md](electron-oh/README.md)
- Publication status: tracked in `electron-oh/release-evidence.json` and the project `pr/publication-receipt.json` (not yet published at prepare time).