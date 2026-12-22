# Electron-OH port notes — pdf-to-printer 5.8.1

This directory carries the release metadata and tools for the OpenHarmony port.
The npm tarball itself is JS-only (`dist/`); see the parent `README.md` for the
file list and per-host native payload.

## Identity

| Field | Value |
| --- | --- |
| npm package | `@ohos-ports-electron/pdf-to-printer` |
| version | `5.8.1-electron-oh.0` |
| upstream | `pdf-to-printer@5.8.1` (MIT) |
| repository.directory | `ports/pdf-to-printer/5.8.1` |
| dist-tag | `beta` (`latest` + `beta` both required) |
| candidate sha256 | see `inputs.lock.json` (frozen, device-verified bytes) |

`files/package.json` already carries the release identity
(`patchs/0004-ohos-release-identity.patch`); `patchs/ohpt-series.json` records the
ordered patch series and the upstream base commit.

## Runtime layout

The OpenHarmony print capability is provided by Print Kit (`libohprint.so`) and is
only reachable from a HAP application process that declares `ohos.permission.PRINT`.
The port therefore ships two addon variants built from `source/native/napi-print-bridge/bridge.c`:

- `--target node`: linked against the DevNode-OH 24.13.0 headers; the loader picks it
  up from the node executable directory inside the private HNP.
- `--target electron`: additionally links Electron's N-API shim (`libshim.a`) and hides
  the bundled Node/V8 symbols; the HAP places it in `libs/arm64-v8a/`.

Runtime observations that matter for consumers:

- `process.platform` is `openharmony` on DevNode-OH 24.13.0 and Electron-OH 34/37,
  but `ohos` on Electron-OH 40. Patch 0005 accepts both.
- Electron 34 reports Node 20.18.1, 37 reports 22.17.0, 40 reports 24.11.1; the JS
  bundle is only a UMD CommonJS build and works on all three.
- Electron 34/40 run with `--jitless`; the private HNP node runs with `--jitless` and
  a `libsyscall_fallback.so` `LD_PRELOAD` (io_uring/close_range fallback).
- `pages`, `subset`, `scale`, `paperKind` and `sumatraPdfPath` have no Print Kit
  equivalent and are accepted with an `unsupportedOptions` warning (no fake effect).
  `printDialog` rejects with a locatable Error because it needs a UIAbility context.
- The Electron 34/40 runtime templates do not declare `ohos.permission.PRINT` on the
  app module by default; the demo project overlays it on the template copy (recorded in
  the first-stage handoff). The kernel `ALLOW_WRITABLE_CODE_MEMORY` permission is
  omitted together with `--jitless`, keeping signing on plain debug material.

## Test dependency locks

`tests/smoke.cjs` has no npm dependencies (Node built-ins only). The CI compatibility
matrix pins the measured Node versions from the first stage: 20.18.1, 22.17.0,
24.11.1, 24.13.0. No Electron runtime archive is stored here; device evidence is
bound by the first-stage `handoff.json`.
