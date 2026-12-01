# @xterm/addon-image (HarmonyOS PC / Electron-OH port)

This package is the HarmonyOS PC and Electron-OH port of
[`@xterm/addon-image`](https://www.npmjs.com/package/@xterm/addon-image)
`0.10.0-beta.310` (upstream commit `991857a1b1cacf06f9531ba74a6e927a7a6398bb`).

It keeps the upstream public API (`ImageAddon`, `IImageAddonOptions`), all image
protocols (SIXEL, iTerm IIP, Kitty graphics) and the upstream ESM/UMD entries.
On hosts that provide WebAssembly the original wasm decoders are used unchanged.

## HarmonyOS / Electron-OH specific change

Electron-OH does not expose WebAssembly (the engine is built without writable
code memory; this is an engine-level capability, not a runtime flag). The upstream
decoder modules dereference `WebAssembly` at module load time, so the addon could
not even be imported, and SIXEL/IIP/Kitty images were unavailable.

The port selects a pure JavaScript decoder for Base64/QOI/SIXEL only when
`WebAssembly` is unavailable, and keeps the wasm path otherwise. Selection happens
at load time; there is no configuration switch.

- Wasm-capable hosts: identical upstream behaviour (same decoder, same pixels).
- Wasm-less hosts (Electron-OH): addon imports and decodes with the JS fallback.
- Pixel output of both paths is byte-identical; verified on the frozen baseline and
  candidate package on independent Node and Electron-OH 34/37/40.

The patch is applied to the published package `src/` and the shipped `lib/`
bundles are rebuilt with the upstream monorepo toolchain (tsgo + esbuild + webpack)
at the same upstream commit. See the recipe repository for `patchs/`, rebuild
provenance and per-file hashes.

## Compatibility

- Runtime API: `@xterm/xterm` / `@xterm/headless` `^6.1.0-beta.315`.
- No native binaries, no install scripts, no extra runtime dependencies.
- MIT license and upstream authors are retained.

## Scope of verification

Two cold starts per target on a HarmonyOS PC device (HAD-W32, OpenHarmony 7.0.0,
API 26, aarch64) for the original registry tarball and this exact candidate:

- independent Node-OH 24.13.0 (WebAssembly path)
- Electron-OH 34.8.6, 37.2.0, 40.0.1 (WebAssembly-less JS fallback)

Cases cover package identity, distributed file hashes, exports, DA1 SIXEL
capability, SIXEL decode + pixel hash, IIP/QOI decode + pixel hash, oversized-image
rejection, dispose, host-adaptive bundle markers, plus Kitty/IIP-PNG rendering in
the Electron renderer. Pixel hashes are shared between the wasm (Node) and
JavaScript (Electron-OH) paths.