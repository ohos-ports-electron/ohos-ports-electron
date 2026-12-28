# ping 0.4.0 Electron-OH / OpenHarmony port

Ports the published npm package **ping@0.4.0** (Node wrapper for the system `ping`) to HarmonyOS PC / Electron-OH as **@ohos-ports-electron/ping@0.4.0-electron-oh.0**.

- Upstream npm baseline: https://www.npmjs.com/package/ping/v/0.4.0
- Locked registry tarball: https://registry.npmjs.org/ping/-/ping-0.4.0.tgz
- Upstream source commit: `danielzzz/node-ping` @ `575d0a8e7b38c01d94ce3dc412f6f0898e098999`
- Baseline SHA256: `907557ae06591b3bc5e9fe223b01c4c9df27adaa5ec14d64a60f186cbec6f307`
- Candidate SHA256: `8e363dab99782b6782709db24449d4ec811e434842c48ef3f749bf861209369d`

## Why a patch is needed

`ping` selects its argument builder and output parser from `os.platform()`. HarmonyOS runtimes report:

- `openharmony` on standalone DevNode-OH and Electron-OH 34/37
- `ohos` on **Electron-OH 40**

Upstream only whitelists `aix/android/linux`. Patch `patchs/0001` adds **both** `openharmony` and `ohos` to the shared `isLinux` check; the Linux builder and `LinuxParser` are reused unchanged. Without `ohos`, Electron-OH 40 throws `Platform |ohos| is not support` before spawning ping. Patch `patchs/0002` only rewrites npm identity/metadata.

Baseline vs candidate differs in exactly two files: `lib/builder/factory.js` and `package.json`; no files are added or removed.

## npm package contents

The candidate tarball has 46 files, byte-identical to the upstream tarball except the two patched files. Exact paths and SHA256 values are in [electron-oh/package-inventory.json](electron-oh/package-inventory.json).

- `index.js`, `lib/**` (CommonJS runtime)
- `examples/**`, `test/**`, `Gruntfile.js`, `.eslintrc.json`, `.gitattributes`, `.travis.yml`, `CONTRIBUTING.md`
- `package.json`, `README.md`, `LICENSE`

Runtime dependencies are the pure-JS packages `q@1.x` and `underscore@^1.12.0`.

The Linux branch spawns `ping`/`ping6` from `PATH`. On a HarmonyOS app domain only signed ELF inside a private HNP can be executed, so the device demos ship aarch64-ohos iputils `ping`/`ping6` plus an `LD_PRELOAD` shim (setuid/setgid same-value short-circuit; io_uring/close_range ENOSYS; loopback bind fallback). Those are HAP/demo assets, not npm package content.

## Device verification

Real device (HAD-W32 / OpenHarmony-7.0.0.109 / arm64), two cold starts per target, CASE-01..CASE-10 each:

| Runtime | Engine | Result |
|---|---|---|
| standalone Node | DevNode-OH node 24.13.0 (`--jitless`) | 10/10 |
| Electron-OH 34 | v34.8.6-release | 10/10 |
| Electron-OH 37 | 37.2.0 | 10/10 |
| Electron-OH 40 | v40.0.1-release | 10/10 |

Summary evidence: [electron-oh/release-evidence.json](electron-oh/release-evidence.json). Full HAPs/logs stay in the single-library project (`E:\p\node-ping-0.4.0`).

## Build / publish

```sh
bash build.sh --output <bundle-dir> [--archive <baseline.tgz>]
ELECTRON_OH_BUNDLE=<bundle-dir> bash publish.sh
```

`build.sh` fetches the locked baseline, verifies SHA256/SHA512, applies both patches with `patch --fuzz=0` (or `git apply`), and writes a deterministic PAX tar (sorted, mtime=0, gzip level 9). If local zlib bytes differ from the frozen candidate, it falls back to the locked `candidate.archiveUrl` (the published npm tarball) after verifying SHA256/SHA512 and the 46-file inventory. `publish.sh` without `ENABLE_ELECTRON_OH_PUBLISH=1` only verifies the frozen bundle, beta channel and device evidence; trusted main-push CI performs the idempotent publish/tag/catalog check. The package is already published at `0.4.0-electron-oh.0`.