# sheetjs-npm-publisher 1.0.0 - Electron-OH recipe

Builds **@ohos-ports-electron/sheetjs-npm-publisher@1.0.0-electron-oh.0** from the locked upstream source commit 2b9a6bb4d697ee9b8d7a99aee6d37c7c183525ad (https://github.com/e965/sheetjs-npm-publisher).

The port is zero functional patch: `source/index.ts` is compiled to `index.js` (same statements, types erased) so Electron-OH 34 (Node 20) can execute it; `package.json` identity/engines/repository are rewritten. `index.js` is byte-identical in baseline and candidate.

- `files/` are the vendored distributed files (index.js, README.md, LICENSE, package.json).
- `electron-oh/inputs.lock.json` records the frozen baseline and candidate hashes and the target npm identity.
- `electron-oh/tools/build.py` stages `files/` and produces the npm tarball.
- `patchs/` is empty; no source patch is required.

Device verification (2 cold starts per target): independent Node 24.13.0 = 4/4, Electron-OH 34.8.6 = 3/3, 37.2.0 = 3/3, 40.0.1 = 3/3. CASE-03 (external tar/npm subprocess) is node-only; see the full project handoff for evidence.

```sh
bash build.sh --output /tmp/sjp-build
```

Publication is disabled by default; `publish.sh` requires `ENABLE_ELECTRON_OH_PUBLISH=1` and writes both `latest` and `beta` dist-tags (beta is the @ohos-ports-electron channel).
