# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `lodash@4.18.1` except `package.json` identity/metadata.
- Target package: `@ohos-ports-electron/lodash@4.18.1-electron-oh.0`; target repository `ports/lodash/4.18.1`.
- The demo suite requires the scoped package name; lodash has no runtime dependencies.
- Channel: `beta`; required tags `latest` and `beta`.
