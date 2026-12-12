# FFmpeg installer 1.1.0 for HarmonyOS

This port publishes `@ohos-ports-electron/ffmpeg@1.1.0-electron-oh.0`, preserving the upstream `{path, version, url}` API and host optional platform packages. HarmonyOS arm64 uses a static LGPL FFmpeg 9.1 executable. App deployments must install the exact binary through private HNP; ordinary resource-directory execution is restricted by the OS.

The explicit release policy is `latest` and `electron-oh`, recorded in [channel-override.json](electron-oh/channel-override.json). See [repository release guidance](../../../../docs/RELEASING.md), [workflow](../../../../.github/workflows/ffmpeg-electron-oh.yml), and [port notes](electron-oh/README.md). Actual publication status is established by the registry; a source checkout alone does not prove publication.

## npm contents

The exact ten-file inventory and hashes are in [inputs.lock.json](electron-oh/inputs.lock.json):

| Files | Source and purpose |
| --- | --- |
| `index.js`, `lib/verify-file.js` | Upstream resolver, with the OHOS branch in index |
| `lib/ohos.js` | arm64 and HNP path selection with binary SHA256 enforcement |
| `package.json` | Port identity and unchanged upstream host optional dependencies |
| `types/index.d.ts`, `types/lib/verify-file.d.ts` | Upstream declarations |
| `openharmony/arm64/ffmpeg` | Frozen static FFmpeg 9.1 CLI |
| `LICENSE` | FFmpeg LGPL-2.1 license; resolver retains upstream author and LGPL-2.1 metadata |
| `README.md` | Copied from `electron-oh/PACKAGE_README.md` |
| `build-ohos-ffmpeg.sh` | Native source build entry, copied into extracted FFmpeg source before use |

This root README is recipe documentation and is not included in npm. `patchs/` modifies the locked upstream npm tarball. `build.sh` and `electron-oh/tools/build.py` download hash-locked native inputs and baseline, replay patches without fuzz, and create `candidate.tgz` plus a build manifest. `publish.sh` is disabled by default. It invokes the guarded release tool to verify current recipe, device evidence and frozen bytes. `electron-oh/tests/` contains host regression, its install lock, and publication contract checks; none are npm files. Runtime helper source under `electron-oh/runtime/` is application integration material, not npm content.

The native archive contains the binary, exact upstream source archive, LGPL text and recipe. A clean native rebuild succeeded, but cross-directory binary identity is not claimed. Package replay from the frozen native input reproduces the candidate exactly. The bundle manifest is build handoff material, not an additional npm distribution. Electron engines, HarmonyOS SDK, Node runtime, HAPs, debug signing material and device reports are not shipped in the npm package or committed here.

## Reproduce

```sh
bash build.sh --output /tmp/ffmpeg-bundle
python3 electron-oh/tools/release.py bind --bundle /tmp/ffmpeg-bundle
python3 electron-oh/tools/release.py verify --bundle /tmp/ffmpeg-bundle
python3 electron-oh/tools/release.py host --bundle /tmp/ffmpeg-bundle
```

For offline replay pass `--binary /path/to/locked/ffmpeg --baseline /path/to/upstream.tgz`. The test lock is separate from the npm package's optional dependency declarations; it fixes the exact host install graph. Linux/macOS/Windows continue to use upstream platform packages. CI host tests do not represent new HarmonyOS device runs. Native rebuild instructions are inside the hash-locked native archive.
