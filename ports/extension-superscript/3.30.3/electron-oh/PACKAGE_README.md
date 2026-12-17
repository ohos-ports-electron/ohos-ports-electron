# @ohos-ports-electron/extension-superscript

OpenHarmony Node / Electron-OH distribution of @tiptap/extension-superscript 3.30.3 (MIT).

The JavaScript runtime is unchanged from upstream (pure-runtime port). Only the npm
identity, repository metadata and this README differ.

```sh
npm install @ohos-ports-electron/extension-superscript@beta
```

The full public API of @tiptap/extension-superscript 3.30.3 is retained. Peer dependencies resolve at the
same exact version: @tiptap/core@3.30.3, @tiptap/pm@3.30.3.

## Platform conditions

Verified with one frozen npm tarball on Electron-OH 34.8.6 / 37.2.0 / 40.0.1 (electron-only; no standalone Node target), two cold starts per target on HUAWEI MateBook
Pro HAD-W32. There are no native addons or lifecycle scripts.
