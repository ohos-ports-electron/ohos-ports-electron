# Validation and release

The exact package identity and frozen hash are in inputs.lock.json. The user
explicitly selected `latest` and `electron-oh`; channel-override.json records this
instruction. Every upload/tag operation is checked by release_channel.py.

Normal host npm install was run with scripts enabled. Device tests stage that
locked dependency tree; npm CLI installation on the device itself is not claimed.
The library has no install lifecycle script. Independent Node uses --jitless and
the verified syscall fallback runtime from the local reference HNP. Electron uses
the matching 34/37/40 engines, with actual self-reported versions retained in evidence.

A trusted publisher, if configured, must match owner/repository
`ohos-ports-electron/ohos-ports-electron`, workflow
`vue-cli-plugin-electron-builder-electron-oh.yml`, and environment `npm-publish`.
Direct publish and dist-tag rights are independent. The user's local npm session
may perform first upload of the exact verified tgz; an already-published CI run
does not prove OIDC upload. Never copy local credentials into CI or the recipe.

Read the root README for package/recipe boundaries and PACKAGE_README.md for
consumer integration requirements and unsupported full-application scenarios.
