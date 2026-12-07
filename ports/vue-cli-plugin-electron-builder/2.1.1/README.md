# vue-cli-plugin-electron-builder 2.1.1 for Electron-OH

Publishes `@ohos-ports-electron/vue-cli-plugin-electron-builder@2.1.1-electron-oh.0`
from the unchanged, integrity-locked upstream npm tarball plus three patches.
The OHOS launcher accepts both runtime platform names, uses typed aa Want strings,
and keeps a session alive after `aa start` exits. Stop/restart targets the actual
HAP rather than the short-lived hdc process. Spectron's Electron import is deferred
so independent Node can register the plugin commands.

Use the original name as an npm alias to preserve Vue CLI discovery and generated
imports; see [package instructions](electron-oh/PACKAGE_README.md). Full HAP
packaging needs a consumer-selected HarmonyOS electron-builder fork. Spectron UI
automation and automatic host-to-device file synchronization are not certified.

## Distributed files

The exact 42-file inventory is [package-inventory.json](electron-oh/package-inventory.json).
It comprises the upstream `index.js` and `index.d.ts`, `lib/` runtime helpers,
`generator/` code and application/test templates, `LICENSE`, upstream README and
package metadata, plus the new `lib/launchElectron.js` and `README-HarmonyOS.md`.
The inventory is checked against both the tgz and the real-device HAP payloads.
Upstream API files and templates remain present, including desktop helpers.

## Recipe files (not shipped in npm)

- `patchs/0001-reference.patch`: local reference generator and launch bridge integration.
- `patchs/0002-launch-lifecycle.patch`: both OHOS platforms, correct aa parameters,
  session lifetime, stop/error handling, and public option types.
- `patchs/0003-defer-spectron-electron.patch`: defer desktop Electron import.
- `build.sh` and `electron-oh/tools/build.py`: download/check upstream, replay patches,
  copy metadata and HarmonyOS instructions, and emit deterministic `candidate.tgz`.
- `electron-oh/package.json` becomes package.json; `PACKAGE_README.md` becomes
  README-HarmonyOS.md. This root recipe README is not part of the npm tgz.
- `inputs.lock.json`, `package-inventory.json`, `release-evidence.json`: locked input,
  exact candidate identity/inventory and independently archived physical-device evidence.
- `publish.sh`, `tools/release.py`, `tools/release_channel.py`, `channel-override.json`:
  publication gates, same-byte verification, and the user's latest/electron-oh policy.
- `tests/`: shared real-library assertions, command-fixture launcher regressions,
  release-gate tests, and a pinned npm consumer dependency lock.

The test dependency lock includes Vue CLI service, needed to load the plugin.
It is separate from consumer resolution of this library's preserved upstream
runtime dependency ranges. Optional host-native modules in the test tree are not
claimed as HarmonyOS-compatible. No dependency tree, Electron engine, Node binary,
SDK, signing material, HAP or complete demo is published in this recipe or npm.

## Reproduce and release

```
bash build.sh --output /tmp/vcpeb-bundle
python3 electron-oh/tools/release.py verify --bundle /tmp/vcpeb-bundle
python3 electron-oh/tools/release.py host --bundle /tmp/vcpeb-bundle
python3 electron-oh/tests/release-contract.py
```

Four physical-device targets (independent Node, Electron-OH 34/37/40) use the same
frozen candidate, two fresh PIDs each and 16 real-library assertions per run.
Platform helper tests pass explicit platform arguments and are labeled accordingly.
The developer-host bridge has separate real hdc/HAP parameter and lifecycle evidence.
Baseline failures remain failures; CI requires candidate passes, not fabricated
baseline success. CI does not connect a fresh device: it checks the archived,
hash-bound device evidence, then performs ordinary npm installation and host
regressions on the measured Node versions.

See [release instructions](../../../docs/RELEASING.md),
[workflow](../../../.github/workflows/vue-cli-plugin-electron-builder-electron-oh.yml),
and [port details](electron-oh/README.md). The publish job runs only for this
repository's main-branch push after all checks, and uploads the existing frozen
tgz without repacking. Existing same-byte versions are reused, with tags still
verified. npm upload and registry/catalog acceptance are recorded separately.
