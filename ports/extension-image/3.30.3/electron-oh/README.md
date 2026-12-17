# electron-oh recipe · @ohos-ports-electron/extension-image

Pure-JavaScript port of `@tiptap/extension-image@3.30.3`. There is no native
build, no shim and no platform branch.

## Why this port ships a source-built dist

The npm baseline `dist/index.js`/`index.cjs` (built with `vp pack`) differ from
the upstream `src/image.ts`: the packaged `renderMarkdown` lacks the
`replace(/["\\]/g, "\\$&")` escaping of the image title. On HarmonyOS this makes
the markdown round-trip scenario (CASE-03) fail. The port therefore builds
`dist` with esbuild from the same upstream source and freezes both `dist` and
`src` under `electron-oh/`. No library logic is changed.

## Flow

1. `build.py` downloads `inputs.lock.json` baseline, checks SHA256/SHA512,
   extracts `package/`, deletes `dist`/`src`, copies `dist-frozen`/`src-frozen`,
   replaces `package.json` with `metadata/package.json` and packs with
   `pack-candidate.cjs`.
2. `release.py bind` writes the recipe hash set into the bundle.
3. `release.py verify` re-checks candidate identity, integrity, archive members,
   recipe drift, evidence archive and the four required device reports.
4. `release.py host` installs the same tgz on every Node version in the
   compatibility matrix and runs `tests/suite.cjs`.
5. `publish.sh` with `ENABLE_ELECTRON_OH_PUBLISH=1` uploads the frozen tgz with
   `--tag beta` through `release_channel.py run-publish`, then writes and reads
   back `latest` and `beta`. Existing same-byte versions skip upload but still
   require both tags.

## Device matrix

| Target | Engine | Runs |
| --- | --- | --- |
| node | DevNode-OH node 24.13.0 | 2 cold starts × 5/5 |
| electron34 | Electron-OH 34.8.6 | 2 cold starts × 5/5 |
| electron37 | Electron-OH 37.2.0 (reference) | 2 cold starts × 5/5 |
| electron40 | Electron-OH 40.0.1 | 2 cold starts × 5/5 |

Host CI is not fresh device execution. See `release-evidence.json` for the bound
report hashes and the compact evidence archive.
