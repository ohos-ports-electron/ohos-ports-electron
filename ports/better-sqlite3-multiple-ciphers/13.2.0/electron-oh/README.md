# Build, validation and release

The frozen package is replayed from the exact original npm tgz and the locked
signed native archive. `inputs.lock.json` contains both integrity and SHA256;
`native-inputs.lock.json` identifies headers, node-addon-api and the SDK. Run:

```sh
bash build.sh --baseline /path/to/baseline.tgz --native /path/to/native \
  --output /path/to/new-bundle
python3 electron-oh/tools/release.py bind --bundle /path/to/new-bundle
python3 electron-oh/tools/release.py verify --bundle /path/to/new-bundle
python3 electron-oh/tools/release.py host --bundle /path/to/new-bundle
python3 electron-oh/tests/release-contract.py
```

Native rebuild: unpack the original baseline, apply patchs/0002-* with `patch
--fuzz=0 -p1`, install the locked node-addon-api 8.9.2, and supply the four locked
Node 24.20.0 C API headers and OHOS NDK 6.0.2.130:

```sh
python3 electron-oh/tools/build-native.py --source /path/to/patched-source \
 --output /path/to/new-native --ndk /path/to/openharmony/native \
 --headers /path/to/node/include/node --java /path/to/java \
 --signer /path/to/openharmony/toolchains/lib/binary-sign-tool.jar
```

Node-API 8 object holders preserve primitive values and per-environment RAII
cleanup. Electron forwards 60 imported N-API symbols through libelectron.so;
no proprietary binary shim is distributed. The independent Node addon uses
libc++_shared.so. Both builds enable ARMv8 crypto and use identical SQLite source.
A second full native build produced identical signed and unsigned output bytes;
the package recipe also reproduced the exact tgz. Build timestamp metadata is
retained from the frozen native manifest, rather than regenerated in release CI.

The recorded five-target matrix runs on an actual HarmonyOS PC, with two cold
PIDs per target. Tests cover encryption/key/rekey, SQLite operations, aggregates
(including null, undefined, string, BigInt and object seeds), errors, backup,
WAL, extensions, fd access and Worker isolation/clean exit. Original npm baselines
reproduce the missing OHOS addon; the candidate must pass every assertion. The
Electron renderer uses isolated IPC; no direct renderer native-addon support is
claimed. These are representative tests, not the full upstream suite.

Demos run --jitless. Electron34/40 framework compilation uses the API22 compiler
with API26 declarations overlaid; this is explicitly recorded in evidence, not
claimed as a full API26 SDK installation. Engine binaries are unchanged. Complete
on-device npm CLI installation is not claimed. Host CI on the observed supported
Node22/24 versions is separate from recorded OHOS Node18/20/22/24 execution.

`publish.sh` verifies only unless ENABLE_ELECTRON_OH_PUBLISH=1. Actual upload also
requires this repository, push to main, this exact workflow and npm-publish
GitHub environment. npm Trusted Publishing must authorize this package, workflow
`better-sqlite3-multiple-ciphers-electron-oh.yml`, and environment `npm-publish`;
direct publish and independent npm dist-tag privileges are separate. An existing
same-integrity version skips upload but still verifies bytes and required tags.
Only the requested previous 13.0.4-beta.0-electron-oh.0 tags may be promoted;
unknown newer tags are rejected to prevent rollback. Other tags are preserved.

The existing Pages trigger covers this workflow. Final acceptance separately
checks npm tarball bytes, latest/electron-oh, deployed catalog data and UI.
