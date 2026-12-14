# ports/extension-superscript/3.30.3

Electron-OH / OpenHarmony PC port of `@tiptap/extension-superscript@3.30.3` (MIT).

- **Upstream**: `@tiptap/extension-superscript@3.30.3`
- **Port package**: `@ohos-ports-electron/extension-superscript@3.30.3-electron-oh.0`
- **Kind**: pure runtime JavaScript. No native addons, no lifecycle scripts.
- **Source change**: none. The published npm baseline is re-packed with the scoped
  identity, repository metadata and this port README.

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

Three-target Electron device evidence is recorded in `electron-oh/release-evidence.json`.
