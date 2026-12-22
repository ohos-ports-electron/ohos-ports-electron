# pdfjs-dist

Generic build of Mozilla PDF.js (`build/pdf.js`, `build/pdf.worker.js`).

This Electron-OH/OpenHarmony port republishes upstream `pdfjs-dist@3.2.146` as `@ohos-ports-electron/pdfjs-dist` with unchanged source. The only runtime dependency is `web-streams-polyfill@^3.2.1`; `canvas` is optional. It runs on independent OpenHarmony Node and on the Node runtime embedded in Electron-OH 34/37/40.
