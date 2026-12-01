# Frozen dist provenance

These files are the dist bundles rebuilt from the patched upstream source at
commit `991857a1b1cacf06f9531ba74a6e927a7a6398bb`:

- `lib/addon-image.mjs`, `lib/addon-image.mjs.map`: `npm run esbuild-package`
- `lib/addon-image.js`, `lib/addon-image.js.map`: addon webpack build
  (`node ../../node_modules/webpack/bin/webpack.js`, webpack 5.107.0)

Build environment: Windows host, Node 26.13.1, npm 11.20.0, xterm.js monorepo
`source/` at the commit above with `patchs/0001-*.patch` applied.

Reproducibility records:

- Before applying the patch, the rebuilt `lib/addon-image.mjs` SHA256 equals the
  published `0.10.0-beta.310` `lib/addon-image.mjs` byte-for-byte.
- The UMD `lib/addon-image.js` output embeds local source-map and loader paths, so
  the rebuilt UMD bytes differ from the published baseline even before patching.
  The patched UMD bytes used by the candidate are therefore frozen here and their
  SHA256 values are recorded in `inputs.lock.json` and `package-inventory.json`.
- The `src/` tree in the candidate is produced by applying the patch to the locked
  baseline package; the builder does this itself and does not copy source from here.

SHA256:

| File | SHA256 |
| --- | --- |
| lib/addon-image.js | `4aa4ae9f89340a7c4cedb5c792175b3c746744bfd5c49ac199574471825440c3` |
| lib/addon-image.js.map | `fa20d04909f9fc44a3c756e65815e8ebe9bb38beeaf644f26f07174001aa86f6` |
| lib/addon-image.mjs | `98d578b8fac86fcc7a61eef6f9a5be9157f4af8b93279be7eaeffecae31809d1` |
| lib/addon-image.mjs.map | `393b78e4d0e6cc50e40f34092b802ee16b958d71dd561536db1b9a499f44234e` |

Run `python3 electron-oh/tools/build.py --port . --output <dir>` and compare the
manifest with `inputs.lock.json`.