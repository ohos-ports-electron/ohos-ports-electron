# @ohos-ports-electron/electron-builder

HarmonyOS PC (OpenHarmony) port of [electron-builder](https://www.npmjs.com/package/electron-builder) 27.0.0-alpha.15, the `next` channel of upstream.

The package ships the upstream programmatic API (`build`, `createTargets`, `Platform`, `Arch`, `Packager`, ...), the `electron-builder` and `install-app-deps` command line tools, and the complete production dependency tree under `node_modules/`. It installs and runs on HarmonyOS PC without resolving an unpatched dependency tree from the registry.

## Install

```sh
npm install @ohos-ports-electron/electron-builder@beta
```

## Differences from upstream

- `Platform.fromString` in `app-builder-lib` maps the HarmonyOS process platform values to Linux. DevNode-OH node and Electron-OH 34/37 report `process.platform === "openharmony"` and Electron-OH 40 reports `"ohos"`. A build without an explicit `--linux`, `--win` or `--mac` option therefore resolves a target instead of failing with `Unknown platform: openharmony`.
- The package name, version, description, repository, bugs URL and publish configuration identify the port. Every other file, including the upstream MIT `LICENSE` and the TypeScript declarations, is the published 27.0.0-alpha.15 content.

## Runtime support

| runtime | verified |
| --- | --- |
| DevNode-OH node 24.13.0 | API and command line tools |
| Electron-OH 37.2.0 (Node 22.17.0) | API |
| Electron-OH 40.0.1 (Node 24.11.1) | API |
| Electron-OH 34.8.6 (Node 20.18.1) | not supported |

electron-builder v27 is pure ESM and requires Node 22.12.0 or later. Electron-OH 34 embeds Node 20.18.1, so the package cannot be loaded there; use Electron-OH 37/40 or a standalone Node runtime. Inside an Electron-OH application `process.execPath` is the Electron binary, so run the command line tools with a standalone Node runtime such as DevNode-OH node.

## Verified scope

The device roster covers the package identity and exports, the platform mapping, `Platform.current`, configuration parsing and schema validation, ASAR pack, list and extract, `build --dir` with ASAR and unpacked files, update key generation, update manifest signing and verification, schema migration, cache directory resolution and the command line entry, help and version output.

Installer creation, code signing, native module rebuild and the publishing providers were not verified on HarmonyOS PC. They depend on platform binaries and toolchains that the port does not provide.

The port recipe and the device evidence are published in [ohos-ports-electron/ohos-ports-electron](https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/electron-builder/27.0.0-alpha.15). Upstream documentation: https://www.electron.build.
