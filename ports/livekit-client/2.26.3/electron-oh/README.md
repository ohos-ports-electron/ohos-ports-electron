# electron-oh · livekit-client

Supporting material for the `@ohos-ports-electron/livekit-client` port. Nothing in this directory is part of the npm package except `PACKAGE_README.md`, which the build copies to `README.md`.

## Files

| Path | Purpose |
| --- | --- |
| `inputs.lock.json` | Locked baseline tarball (URL/SHA256/SHA512), candidate identity and hashes, patch hash, complete 1210-file package inventory |
| `PACKAGE_README.md` | Final package README (port notice + upstream README) |
| `package-inventory.json` | Per-file SHA256 of the candidate, compared by `release.py verify` |
| `channel-override.json` | Recorded user channel instruction: `electron-oh` dist-tag, required tags `latest` + `electron-oh`, catalog field `electron_oh_version` |
| `release-evidence.json` | Per-target device report hashes, engine versions/hashes, PIDs and the evidence archive pointer |
| `tools/build.py` | Locked-input replay and deterministic archive (byte-identical candidate) |
| `tools/release.py` | `verify` / `host` / `bind` / `publish` behind CI guards; uploads the frozen tgz, never repacks |
| `tools/release_channel.py` | Channel policy, guarded publish command, tag-write checks and final registry/catalog verify |
| `tests/host.cjs` | Host Node regression: installs the frozen candidate and runs the shared common case set |
| `tests/shared/` | Shared assertions used by the device Node demo and this host regression |
| `tests/test-plan.json` | Copy of the first-stage test plan used by the device matrix |
| `tests/release-contract.py`, `tests/test_release_channel.py` | Fail-closed contract tests for publish guards and channel policy |
| `tests/package-lock.json` | Locked test dependency (candidate tgz integrity); CI rewrites the resolved path to the built artifact |

## Reproduction (no publishing)

```sh
bash build.sh --output /tmp/livekit-bundle
python3 electron-oh/tests/release-contract.py
python3 electron-oh/tests/test_release_channel.py
```

`build.sh` asserts that the produced tgz matches `inputs.lock.json` (`8142c852…`) byte for byte. `release.py host` additionally performs an ordinary `npm ci` of that tgz and runs the shared case set in Node.

## Evidence boundary

Device evidence (HAP/HNP, engine fingerprints, cold-start reports) is produced in the single-library project and referenced by `release-evidence.json`; it is not stored in this repository. No Electron engine, HAP, HNP runtime, SDK, signing material or fixture binary enters the npm package or this directory.
