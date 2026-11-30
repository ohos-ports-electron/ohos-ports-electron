# xterm-addon-image 0.10.0-beta.310 · Electron-OH recipe

Builds **@ohos-ports-electron/xterm-addon-image@0.10.0-beta.310-electron-oh.0**
from the locked upstream `@xterm/addon-image` `0.10.0-beta.310` registry tarball
(upstream commit `991857a1b1cacf06f9531ba74a6e927a7a6398bb`).

## Why this port exists

The upstream package works unchanged on hosts with WebAssembly. Electron-OH has
no WebAssembly engine capability. The upstream `xterm-wasm-parts` modules touch
`WebAssembly` while the module graph is evaluated, so `@xterm/addon-image` fails
to import, and SIXEL/IIP/Kitty images cannot be decoded at all.

`patchs/0001-addon-image-host-adaptive-js-decoder-fallback.patch` introduces:

- `src/decoders.ts`: chooses the wasm or JS decoder at load time;
- `src/wasm-parts/*`: vendored wasm wrappers whose factory creation is guarded
  (module load no longer dereferences `WebAssembly`);
- `src/js-decoders/*`: pure JavaScript Base64, QOI and SIXEL decoders that match
  the wasm implementation byte-for-byte;
- handler wiring in IIPHandler / SixelHandler / KittyGraphicsHandler.

Wasm-capable hosts keep the original decoder and perf. Wasm-less hosts use the
JS fallback automatically.

## Build

```sh
python3 build.sh --output /tmp/xterm-addon-image-build
```

`electron-oh/tools/build.py`:

1. verifies the locked baseline tarball SHA256/SHA512;
2. extracts the package and applies `patchs/` with `git apply`;
3. overlays the frozen rebuilt `lib/` bundles produced by the upstream monorepo
   toolchain at the same commit (the only way to reproduce the exact dist bytes;
   see `electron-oh/overlay/PROVENANCE.md`);
4. rewrites npm identity/repository metadata, keeps the upstream README as
   `README.upstream.md` and installs `electron-oh/PACKAGE_README.md` as `README.md`;
5. writes a canonical deterministic tarball and per-file inventory.

## Rebuild provenance

Upstream build commands at `991857a`:

```bash
npm ci
npm run build                 # tsgo -b tsconfig.all.json
npm run esbuild-package       # lib/addon-image.mjs + maps
cd addons/addon-image
../../node_modules/.bin/tsgo -p .
node ../../node_modules/webpack/bin/webpack.js   # lib/addon-image.js + map
```

Before patching, the rebuilt `lib/addon-image.mjs` is byte-identical to the
published baseline `lib/addon-image.mjs`. The UMD `lib/addon-image.js` and source
maps depend on the local webpack/source-map-loader environment, so the exact
patched dist files are frozen in `electron-oh/overlay/lib/` and their SHA256 values
are recorded. This is stated explicitly rather than claiming a byte-identical UMD
rebuild.

## Files

The candidate npm tgz contains 29 files:

- `lib/addon-image.js`, `lib/addon-image.js.map`, `lib/addon-image.mjs`,
  `lib/addon-image.mjs.map` — rebuilt patched dist
- `typings/addon-image.d.ts`, `LICENSE` — upstream type declarations and license
- `package.json` — rewritten npm identity/repository/upstreamName, upstream peer
  `@xterm/xterm ^6.1.0-beta.315`, no install lifecycle scripts
- `README.md` (this port README), `README.upstream.md` (original upstream README)
- `src/` — 13 upstream files, 7 patched/new files
  (`decoders.ts`, `js-decoders/*`, `wasm-parts/*`)

| File | Role | In npm tgz |
| --- | --- | --- |
| README.md | This recipe explanation | Copied to README.md |
| build.sh / publish.sh | Build and guarded publication entry points | No |
| patchs/0001-*.patch | Package-layout source patch | No |
| electron-oh/inputs.lock.json | Baseline/candidate hashes, patch and repository identity | No |
| electron-oh/overlay/lib/* | Frozen rebuilt dist bundles | Yes (as lib/*) |
| electron-oh/overlay/PROVENANCE.md | Rebuild provenance | No |
| electron-oh/PACKAGE_README.md | User-facing package README | Copied to README.md |
| electron-oh/tools/build.py | Deterministic builder | No |
| electron-oh/tools/release.py | Frozen-byte, recipe, host and publication verifier | No |
| electron-oh/tools/release_channel.py | Channel/tag policy validator (same file as CI) | No |
| electron-oh/tests/ | Host regression suite and fixtures | No |
| electron-oh/package-inventory.json | Every npm file/hash | No |
| electron-oh/release-evidence.json | Device evidence pointers | No |

CI: [xterm-addon-image-electron-oh.yml](../../../.github/workflows/xterm-addon-image-electron-oh.yml)
builds once, runs the host suite against the same tgz on the exact Node versions
from the device matrix, and publishes only from a `main` push through the
`npm-publish` environment. Publication state is determined by CI/npm receipts,
not by this document.

## Recorded device verification

The baseline and this exact candidate each passed two fresh cold starts per target
on one HAD-W32 device (OpenHarmony 7.0.0.115(SP11C00E100R13P5), API 26, aarch64)
in an exclusive serial window. Baseline reports the expected import failure on
WebAssembly-less Electron-OH targets; candidate passes the same assertions with
the JS fallback. See `release-evidence.json` and the parent project `handoff.json`.