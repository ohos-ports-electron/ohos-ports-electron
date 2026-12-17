# @radix-ui/react-avatar for Electron-OH and OpenHarmony

Fork of @radix-ui/react-avatar 1.3.4. Install with `npm install @ohos-ports-electron/react-avatar@beta` and use `require("@ohos-ports-electron/react-avatar")` (or the ESM export).

The package keeps the upstream Avatar API, dist/src bytes, dependencies and MIT license unchanged; only the release identity (name, version, repository, this README) differs from the upstream tarball. Runtime dependencies (`@radix-ui/*` primitives and `@radix-ui/utils`) resolve from the public registry; `react` / `react-dom` remain peer dependencies.

The library is pure JavaScript/TypeScript with no native binaries, install lifecycle scripts or platform-specific files. The adapted library was verified on HarmonyOS PC through a signed ArkWeb HAP (6/6 avatar scenarios: image load, fallback, delay, source change, cache hit, loading state, `asChild`, multiple-image warning). Electron-OH 34/37/40 and standalone OpenHarmony Node device evidence is still required before publication; the exact status and remaining blockers are recorded in the port's `release-evidence.json`.

Source, recipe, dependency lock and verification: https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/react-avatar/1.3.4

---

# `react-avatar`

View docs [here](https://radix-ui.com/primitives/docs/components/avatar).
