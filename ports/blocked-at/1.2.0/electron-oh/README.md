# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `blocked-at@1.2.0` except `package.json` identity/metadata; `index.js`, `LICENSE`, `README.md`, `CONTRIBUTING.md`, `.travis.yml` and `test/` are unchanged.
- Target package: `@ohos-ports-electron/blocked-at@1.2.0-electron-oh.0`; target repository `ports/blocked-at/1.2.0`.
- No runtime dependencies: the library only uses Node core `async_hooks`, `process.hrtime()`, `Error.captureStackTrace` and `process._rawDebug`.
- The device suite requires the scoped package name and covers six scenarios: default options returning `{stop}` with clean string stack, `time > 20ms`, `details.type=Timeout`, `details.resource=undefined` and stop suppression (CASE-01); custom `threshold=50ms` (CASE-02); `trimFalsePositives=true` with a nested user `AsyncResource` (CASE-03); `resourcesCap=2` resource retention and undefined fallback (CASE-04); `stop()` lifecycle (CASE-05); `options.debug` init/before/after/stack output on and off (CASE-06; device-node uses a real child process while Electron-OH uses the documented in-process fresh-load equivalent with stdout/_rawDebug tee because `process.execPath` is `/system/bin/appspawn` there).
- OpenHarmony runtime note: Electron-OH 40 reports `platform=ohos` while node-24 / electron34 / electron37 report `openharmony`; all six cases passed on both cold starts for every target.
- `patchs/` is absent/empty: `build.py` verifies the empty patch list and replaces `package.json` from `metadata/package.json`.
- Channel: `beta`; required tags `latest` and `beta`.
- Publishing: the first release is a maintainer-authenticated manual `npm publish --tag beta --access public` followed by `latest`/`beta` dist-tags; later trusted main pushes verify the frozen tgz bytes, registry tags and website `beta_version` (see `docs/RELEASING.md`).
