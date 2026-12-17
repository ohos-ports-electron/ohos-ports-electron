# ports/extension-list/3.30.3

Electron-OH / OpenHarmony PC port of `@tiptap/extension-list@3.30.3` (MIT).

- **Upstream**: `@tiptap/extension-list@3.30.3`
- **Port package**: `@ohos-ports-electron/extension-list@3.30.3-electron-oh.0`
- **Kind**: pure runtime JavaScript. No native addons, no lifecycle scripts.
- **Source change**: none in library logic. The published npm baseline is re-packed with the scoped
  identity, repository metadata and this port README.
- **Dist provenance**: Reference source-built dist (list 32/32); npm 3.30.3 dist differs and fails CASE-09/CASE-10 on Harmony..


## Build

```sh
./build.sh --output <dir>
```

`electron-oh/inputs.lock.json` pins the baseline SHA256/integrity and the candidate
SHA256/integrity.

## Verify / publish

```sh
./publish.sh
ENABLE_ELECTRON_OH_PUBLISH=1 ./publish.sh
```

Four-target device evidence is recorded in `electron-oh/release-evidence.json`.
