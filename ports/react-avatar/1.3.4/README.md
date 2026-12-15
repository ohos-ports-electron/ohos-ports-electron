# react-avatar 1.3.4 → @ohos-ports-electron/react-avatar

Electron-OH / OpenHarmony port of [`@radix-ui/react-avatar`](https://www.npmjs.com/package/@radix-ui/react-avatar) 1.3.4 (Radix UI Primitives monorepo, `packages/react/avatar`).

Release identity: `@ohos-ports-electron/react-avatar@1.3.4-electron-oh.0`, default channel `beta` (required tags `latest` + `beta`).

## What is in the npm package (17 files)

The candidate is a **release-identity repack of the upstream tarball**: every upstream byte is preserved except `package.json` (name/version/repository/bugs/homepage) and `README.md` (port notice prepended). The library source is unmodified (`no_adaptation`), so no functional patch is applied.

| Package path | Source / role |
| --- | --- |
| `package.json` | upstream manifest + release identity (patch `0001`) |
| `README.md` | port notice + upstream README (`electron-oh/PACKAGE_README.md`) |
| `LICENSE` | upstream MIT license, unchanged |
| `dist/index.js`, `dist/index.mjs` (+ `.map`) | upstream built CJS / ESM entry, unchanged |
| `dist/avatar.d.ts`, `dist/avatar.d.mts`, `dist/index.d.ts`, `dist/index.d.mts` (+ `.map`) | upstream type declarations, unchanged |
| `src/avatar.tsx`, `src/index.ts` | upstream TS source shipped by the published package, unchanged |

Runtime dependencies (`@radix-ui/react-context`, `@radix-ui/react-primitive`, `@radix-ui/react-use-callback-ref`, `@radix-ui/react-use-is-hydrated`, `@radix-ui/react-use-layout-effect`, `@radix-ui/utils`) are **not bundled**; they resolve from the public registry exactly as upstream. `react` / `react-dom` remain peer dependencies. There are no platform-specific binaries, no install lifecycle scripts, and no native build.

## Recipe files (this directory)

| File | Role | Enters npm package? |
| --- | --- | --- |
| `patchs/0001-ohos-react-avatar-metadata.patch` | package.json release-identity diff vs the locked baseline | applied to generate `package.json` |
| `build.sh` → `electron-oh/tools/build.py` | fetch locked baseline, verify integrity, apply patch, copy package README, deterministic archive; asserts byte-equality with the frozen candidate | no (build tool) |
| `publish.sh` → `electron-oh/tools/release.py` | publish guard: disabled unless trusted CI enables it; verifies frozen bytes, recipe, device evidence, channel; uploads the **same** tgz | no |
| `electron-oh/inputs.lock.json` | baseline URL/SHA256/integrity, candidate identity/hashes, patch hash, full package inventory, validation dependency lock | no |
| `electron-oh/PACKAGE_README.md` | final package README | copied to `README.md` |
| `electron-oh/package-inventory.json` | per-file SHA256 of the candidate | no |
| `electron-oh/tools/release_channel.py` | channel policy check / guarded publish / tag-write check / final verify | no |
| `electron-oh/tests/` | host regression (`host.cjs` + locked test deps), channel contract tests | no |
| `electron-oh/release-evidence.json` | device evidence summary + blockers | no |

## Build handoff vs candidate

`build.sh --output <dir>` produces `candidate.tgz` + `manifest.json` from the locked registry input. The frozen candidate is `989b772b621658b01bc003d384a53b625b5e3f3a4cdb2e5b79ba81386efa8f92`; a local replay reproduced it byte-for-byte. **Electron engines, HAPs, HNP runtimes and the DevEco SDK are validation carriers only — none of them enter the npm package.**

## Install deps vs test deps

- Install: `npm i @ohos-ports-electron/react-avatar@beta` pulls the library + its normal registry dependencies; peers `react`/`react-dom` are supplied by the app.
- Test (not published): the host suite uses `react@19.3.0`, `react-dom@19.3.0` and the verified `@ohos-ports-electron/jsdom@31.3.0-electron-oh.0` DOM fixture.

## Verification status

Host regression: 8/8 passed locally (package exports, image load/fallback, error sources, `delayMs`, source change/removal, `asChild`/root props, multiple-image warning, SSR).

Device matrix: **candidate and baseline 7/7 on standalone Node 24.13.0 and Electron-OH 34/37/40, two cold starts each** (real HarmonyOS PC; report archive SHA256 `ac159f55db9224429349b7b3285778511e3dea1b6938c81165fc5a2d428e63b7`). The development-only multiple-image warning is covered by the host suite and the earlier Node 8/8 run, but is not part of the 7-case release plan. The evidence archive is uploaded to the release asset URL recorded in `release-evidence.json`; the four-target device evidence gate passes. npm publication remains pending.

## Links

- Repository releasing guide: [docs/RELEASING.md](../../../docs/RELEASING.md)
- CI workflow: [.github/workflows/react-avatar-electron-oh.yml](../../../.github/workflows/react-avatar-electron-oh.yml)
- Recipe detail: [electron-oh/README.md](electron-oh/README.md)
