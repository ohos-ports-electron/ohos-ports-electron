# sheetjs-npm-publisher

Automatically reads the latest stable SheetJS version from https://cdn.sheetjs.com/xlsx.lst, compares it with the `@e965/xlsx` npm `dist-tags.latest`, and when the CDN is ahead downloads the tarball, extracts it with GNU tar, copies this README, rewrites `name`/`repository.url` with npm, and reports `@e965/xlsx@<version> is ready in sheetjs/`.

Electron-OH port notes: the distributed `index.js` is the type-erased build of upstream `index.ts`; it runs on the Node runtime embedded in Electron-OH 34/37/40 and on independent OpenHarmony Node 24.13.0. The publisher intentionally exits with code 1 when no publish is needed (CI treats that as "skip publish").
