# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `formdata-node@4.4.1` except `package.json` identity/metadata. `lib/` (CJS + ESM), `@type/`, `license` and `readme.md` are unchanged.
- Target package: `@ohos-ports-electron/formdata-node@4.4.1-electron-oh.0`; target repository `ports/formdata-node/4.4.1`.
- Runtime dependencies `node-domexception@1.0.0` and `web-streams-polyfill@4.0.0-beta.3` are installed from the registry as regular dependencies; the package is not bundled and has no native code.
- The demo suite requires the scoped package name and covers ten scenarios: FormData field management (CASE-01), Blob/File value wrapping and renaming (CASE-02), FormData `instanceof`/`toStringTag`/`util.inspect` and constructor `entries` deprecation (CASE-03), invalid append/set contract errors (CASE-04), Blob parts/slice/arrayBuffer/ReadableStream chunking (CASE-05), Blob/File duck-typing and foreign Blob parts (CASE-06), File metadata and constructor rules (CASE-07), `fileFromPath`/`fileFromPathSync` reads and FormData storage (CASE-08), `NotReadableError`/`ENOENT` failure contract (CASE-09), and the public exports/exports map/browser conditional entry (CASE-10).
- Channel: `beta`; required tags `latest` and `beta`.
- Publishing: the first release is a maintainer-authenticated manual `npm publish --tag beta --access public` followed by `latest`/`beta` dist-tags; later trusted main pushes verify the frozen tgz bytes, registry tags and website `beta_version` (see `docs/RELEASING.md`).
