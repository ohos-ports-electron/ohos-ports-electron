# Recipe notes

- Zero functional patch: candidate `build/` is byte-identical to upstream `pdfjs-dist@3.2.146`.
- Target package: `@ohos-ports-electron/pdfjs-dist@3.2.146-electron-oh.0`; target repository `ports/pdfjs-dist/3.2.146`.
- The demo suite requires the scoped package name; `web-streams-polyfill` resolves as a dependency.
- No lifecycle scripts are present. Build downloads the locked baseline, verifies hashes, stages the full package and packs with `npm pack`.
- Channel: `beta`; required tags `latest` and `beta`.
- Pure JS: no native addon in the delivery surface; `canvas` stays optional.
