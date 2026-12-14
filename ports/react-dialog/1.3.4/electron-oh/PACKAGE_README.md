# @radix-ui/react-dialog for Electron-OH and OpenHarmony Node

Fork of @radix-ui/react-dialog 1.3.4. Install with `npm install @ohos-ports-electron/react-dialog@electron-oh` and use `require("@ohos-ports-electron/react-dialog")` (or the ESM export).

The package keeps the upstream Dialog API, dist/src bytes, dependencies and MIT license unchanged; only the release identity (name, version, repository, this README) differs from the upstream tarball. The unmodified upstream baseline passed the same device suite, so no functional patch is applied. Runtime dependencies (@radix-ui/* primitives, react-remove-scroll) resolve from the public registry; react/react-dom remain peer dependencies.

Device validation targets Electron-OH 34/37/40 and standalone OpenHarmony Node, two cold starts each, covering trigger/portal/ARIA wiring, focus management, Escape and outside-pointer dismiss, controlled state, modal suppression, scroll lock, SSR and cleanup, plus a real-Chromium renderer smoke on Electron. The jsdom DOM fixture used by the main-process/Node cases is the verified @ohos-ports-electron/jsdom port; it is a test dependency and is not bundled. Exact runtime fingerprints, assertions and conditions are recorded in the port's release evidence. Support is limited to the recorded runtime builds; the full upstream test suite and React versions other than the validated 19.3.0 are outside this evidence.

Source, recipe, dependency lock and verification: https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/react-dialog/1.3.4

---

# `react-dialog`

View docs [here](https://radix-ui.com/primitives/docs/components/dialog).
