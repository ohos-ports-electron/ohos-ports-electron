# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `base64-img@1.0.4` except `package.json` identity/metadata; `base64-img.js`, `README.md`, `Gruntfile.js` and `test/` are unchanged.
- Target package: `@ohos-ports-electron/base64-img@1.0.4-electron-oh.0`; target repository `ports/base64-img/1.0.4`.
- Runtime dependencies `ajax-request@^1.2.0` and `file-system@^2.1.0` are installed from the registry as regular dependencies; they resolve to ajax-request 1.2.3, file-system 2.2.2, file-match 1.0.2 and utils-extend 1.0.8 and are not bundled into the npm package.
- The demo suite requires the scoped package name and covers nine scenarios: PNG file to data URI sync/async (CASE-01), extension-to-MIME mapping (CASE-02), missing file ENOENT (CASE-03), PNG/SVG data URI roundtrip to file (CASE-04), nested directory creation and MIME-to-extension mapping (CASE-05), invalid data URI rejection (CASE-06), destination path blocked by a regular file (CASE-07), `requestBase64` against a controlled 127.0.0.1 HTTP server (CASE-08) and connection-refused error propagation (CASE-09).
- `patchs/` is empty: `build.py` verifies the empty patch list and replaces `package.json` from `metadata/package.json`.
- Channel: `beta`; required tags `latest` and `beta`.
- Publishing: the first release is a maintainer-authenticated manual `npm publish --tag beta --access public` followed by `latest`/`beta` dist-tags; later trusted main pushes verify the frozen tgz bytes, registry tags and website `beta_version` (see `docs/RELEASING.md`).
