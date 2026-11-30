# xterm-addon-image inner port

This directory contains the minimal port extracted for the aggregate repository:

- `inputs.lock.json`: locked baseline bytes, patch hash, overlay dist hashes, npm identity.
- `overlay/lib/`: frozen patched dist bundles rebuilt at upstream commit `991857a`
  (see `overlay/PROVENANCE.md`).
- `package-inventory.json`: every file in the candidate npm tarball.
- `PACKAGE_README.md`: user-facing README copied into the published package.
- `release-evidence.json`: device verification summary for the frozen candidate.
- `tools/build.py`: verifies the baseline, applies `patchs/`, overlays dist,
  rewrites npm metadata and writes a deterministic tarball.

`patchs/0001-addon-image-host-adaptive-js-decoder-fallback.patch` targets the
published package root (`src/...`). It adds a host-adaptive decoder selection so
the addon imports and decodes SIXEL/IIP/Kitty on WebAssembly-less Electron-OH
hosts while keeping the original wasm path where available.

Build:

```sh
python3 build.sh --output /tmp/xterm-addon-image-build
```

The builder is deterministic: rerunning against the same baseline and overlay
produces the same candidate SHA256 recorded in `inputs.lock.json`.