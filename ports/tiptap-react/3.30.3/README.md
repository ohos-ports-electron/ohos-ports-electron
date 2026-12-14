# ports/tiptap-react/3.30.3

Electron-OH / OpenHarmony PC port of `@tiptap/react@3.30.3` (MIT).

- **Upstream**: `@tiptap/react@3.30.3` — Tiptap editor extension assembly kit
  (assembles 22 built-in extensions via `StarterKit.configure`).
- **Port package**: `@ohos-ports-electron/tiptap-react@3.30.3-electron-oh.0`
- **Kind**: pure runtime JavaScript. No native addons, no lifecycle scripts.
- **Source change**: `patchs/0001-ohos-windows-pack-bundle.patch` — Windows build-host
  fix for `vp pack` `deps.neverBundle` (drive-letter absolute paths). No runtime change.

## Build

```sh
./build.sh --output <dir>            # downloads/verifies the baseline tgz, swaps in the
                                     # frozen es2022 dist, sets the scoped identity, packs
```

`electron-oh/inputs.lock.json` pins the baseline SHA256/integrity and the candidate
SHA256/integrity. `electron-oh/dist-frozen/` freezes the rebuilt dist so the tarball
is reproducible byte-for-byte across hosts (gzip OS byte is canonicalized; CI falls
back to the frozen archive on zlib DEFLATE divergence).

## Verify / publish

```sh
./publish.sh                          # verify only unless ENABLE_ELECTRON_OH_PUBLISH=1
ENABLE_ELECTRON_OH_PUBLISH=1 ./publish.sh   # OIDC-guarded npm publish + latest/beta tags
```

`electron-oh/tools/release.py` re-verifies the frozen bytes, the current recipe, and
the 4-target device evidence archive (`electron-oh/release-evidence.json`) before any
registry mutation, then publishes behind the GitHub OIDC guard with `latest`+`beta`
dist-tags.

## Verification

- 6 scenarios (CASE-01..06) on independent OpenHarmony Node 24.13.0 and Electron-OH
  34.8.6 / 37.2.0 / 40.0.1, two cold starts each, on HUAWEI MateBook Pro HAD-W32.
- device-node runs the headless document-model/command/schema/JSON-text subset;
  electron-oh runs the same scenarios in a real Chromium DOM. The union covers every
  checkpoint. device-node runs `--jitless` (no JIT/WASM requirement).
- `electron-oh/tests/suite.cjs` is the shared node suite used for host regression.
