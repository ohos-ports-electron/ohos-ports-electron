# Recipe notes

- Pure-JS, zero functional patch: candidate `src/` is byte-identical to upstream `sm-crypto@0.5.9`.
- Target package: `@ohos-ports-electron/sm-crypto@0.5.9-electron-oh.0`; target repository `ports/sm-crypto/0.5.9`.
- The demo suite requires the scoped package name; `jsbn` resolves nested under the package.
- No lifecycle scripts are present. Build downloads the locked baseline, verifies hashes, stages the delivery files and packs with `npm pack`.
- Channel: `beta`; required tags `latest` and `beta`.
- CSPRNG contract preserved: `sm2` throws when no platform crypto source is available instead of silently degrading.
