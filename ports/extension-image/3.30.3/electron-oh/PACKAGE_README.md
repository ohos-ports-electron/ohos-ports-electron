# @ohos-ports-electron/extension-image

OpenHarmony Node / Electron-OH distribution of `@tiptap/extension-image@3.30.3`
(MIT). The public API, types and license are preserved.

```sh
npm install @ohos-ports-electron/extension-image@beta
```

Install dependency: peer `@tiptap/core@3.30.3` only. No native addons, no
lifecycle scripts.

## Dist provenance

The npm identity, repository metadata and the port README differ from the
upstream tarball. In addition, `dist` is rebuilt with esbuild from the upstream
`src/image.ts`/`src/index.ts` and frozen: the published npm 3.30.3 `vp pack`
output omits the markdown title escaping in `renderMarkdown`, which fails the
HarmonyOS markdown round-trip scenario. Library logic is unchanged.

## Verified conditions

One frozen tarball was verified on independent DevNode-OH Node 24.13.0 and
Electron-OH 34.8.6 / 37.2.0 / 40.0.1, two cold starts per target (5/5 cases per
run), on HUAWEI MateBook Pro HAD-W32 / OpenHarmony-7.0.0.109 / API 26 /
aarch64. Electron engines, the SDK and the demo HAPs are not part of this npm
package.
