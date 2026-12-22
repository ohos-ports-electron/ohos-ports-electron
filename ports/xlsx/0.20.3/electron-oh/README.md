# xlsx build and release

The root recipe README lists the exact 26-file npm inventory and every recipe role. `build.py` downloads
or accepts the locked @e965/xlsx@0.20.3 tarball, verifies SHA256/SHA512, applies the audited
`0001-package-identity.patch` to `package.json`, checks byte equality with
`electron-oh/metadata/package.json`, packs with `npm pack --ignore-scripts` and validates the exact
candidate SHA256/integrity and file inventory. The pinned build job uses Node 26.13.1 / npm 11.20.0, the
same toolchain that froze `becd8e15aaf3b10e8d1b5fd883f81e7bd67e4f76a659b25cc0229d07c0a9f220`.

`release.py verify` checks the frozen bundle, metadata, repository identity and four-target release
evidence. `publish.sh` is verify-only by default; on trusted main pushes it additionally re-verifies the
published registry tarball bytes and invokes the shared `release_channel.py verify` against registry and
website catalog data, requiring `latest` and `beta` to point at `0.20.3-electron-oh.0` and the catalog
`beta_version` to match.

Host integration tests install the exact candidate tgz and run `tests/smoke.cjs` on Node
20.18.1/22.17.0/24.11.1/24.13.0 (the Node versions embedded in the four device targets). Host CI is not
fresh HarmonyOS device execution; device evidence is archived from the single-library project and bound by
candidate SHA256. No baseline pass is claimed because candidate runtime files equal the baseline bytes.

First publication is a manual maintainer npm action. The package-specific Trusted Publisher must name
repository `ohos-ports-electron/ohos-ports-electron`, workflow `xlsx-electron-oh.yml`, environment
`npm-publish`, with direct publish and independent dist-tag permissions. A manual first upload does not
prove later OIDC upload authority. PR/fork/other-branch builds cannot publish.
