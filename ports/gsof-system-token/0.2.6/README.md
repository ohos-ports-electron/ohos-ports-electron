# gsof-system-token 0.2.6 Electron-OH / OpenHarmony port

Ports the published npm package **gsof-system-token@0.2.6** (hardware/system unique token helper; CommonJS `getSystemToken()`) to HarmonyOS PC / Electron-OH as **@ohos-ports-electron/gsof-system-token@0.2.6-electron-oh.0**.

- Upstream npm baseline: https://www.npmjs.com/package/gsof-system-token
- Locked registry tarball: https://registry.npmjs.org/gsof-system-token/-/gsof-system-token-0.2.6.tgz
- Baseline SHA256: `0a0cafa26beee44b680ff87df87623ca3c1713c6c02726a85c927e4999953c42`
- Candidate SHA256: `00acbc41b8a90e2417e6d4995a91117507b57b130d81089f38ed64ed5c883b74`
- Frozen candidate tgz: `.local/candidate/ohos-ports-electron-gsof-system-token-0.2.6-electron-oh.0.tgz` in this single-library project (not committed to the aggregate repository).

## npm package contents

Zero functional/source patches: every non-metadata file in the candidate is byte-identical to the published `gsof-system-token@0.2.6` tarball, including CRLF line endings. The only changes are `package.json` identity/metadata (`name`, `version`, `description`, repository/homepage/bugs pointing at this port, `openharmony` provenance note; patch `patchs/0001-ohos-gsof-system-token-metadata.patch`) and `README.md` (port notice prepended). The upstream package declares no install lifecycle scripts and no native addon. Runtime dependencies are pure-JavaScript npm packages.

The npm tarball contains exactly 12 files; exact paths and SHA256 values are in [electron-oh/package-inventory.json](electron-oh/package-inventory.json).

- `package.json`, `README.md`
- `lib/index.js` (CommonJS entry), `lib/index.d.ts`, `lib/index.js.map`
- `lib/dmidecode.exe` (Windows-only upstream helper binary; retained unchanged, never executed on OpenHarmony)
- `src/index.ts` (upstream source reference)
- `test/test.js`, `test/test.js.map`, `test/test.ts`, `tsconfig.json`, `tsconfig.test.json`

On OpenHarmony / HarmonyOS PC, `process.platform` is `openharmony` (Electron-OH 34/37 and DevNode-OH) or `ohos` (Electron-OH 40). The upstream `os.platform()` switch has no branch for these values, so `getSystemToken()` resolves through the upstream fallback path: `SYSTEMTOKEN` environment variable override, then persisted `~/.token/token` (truncated to the first 36 characters when longer), then `~/.token/customtoken` (existing valid value reused; missing/empty or 36-NUL content replaced with a UUID v4 and written back), with `~/.token/token` persisted. Runtime dependencies (`gsof-simple-file-async@0.2.9`, `uuid@3.4.0` and pure-JS transitive packages `mkdirp`, `minimist`, `rimraf`, `glob`, `fs.realpath`, `inflight`, `inherits`, `minimatch`, `once`, `path-is-absolute`, `brace-expansion`, `balanced-match`, `concat-map`, `wrappy`) are vendored in the demo payload tree from the public npm registry. The reference adaptation's local source was LF-normalized but logically identical; the candidate preserves the npm baseline CRLF bytes.

## Recipe and build artifact

| File | Role | In npm tgz |
| --- | --- | --- |
| `build.sh` / `electron-oh/tools/build.py` | Download/verify locked baseline, apply metadata patch, copy PACKAGE_README, deterministic archive, assert 12-file inventory and candidate hash | No |
| `publish.sh` / `electron-oh/tools/release.py` | Verify frozen bundle/evidence/channel; trusted main push publish or already-published byte/tag/catalog verification | No |
| `patchs/0001-ohos-gsof-system-token-metadata.patch` | Audited package.json metadata-only patch vs locked baseline | Applied to package.json |
| `patchs/ohpt-series.json` | Patch series/hash record | No |
| `electron-oh/inputs.lock.json` | Baseline/candidate hashes, repository identity, beta channel + required `latest`/`beta` tags, package files | No |
| `electron-oh/package-inventory.json` | Exact per-file inventory (12 files) | No |
| `electron-oh/PACKAGE_README.md` | Final package README (port notice + upstream README) | Copied to README.md |
| `electron-oh/release-evidence.json` | Compact four-target/two-cold-start device evidence summary | No |
| `electron-oh/tools/release_channel.py` | Shared beta channel/candidate policy checker | No |
| `electron-oh/tests/smoke.cjs` | Host regression after ordinary npm install of frozen tgz | No |
| `electron-oh/tests/release-contract.py`, `test_release_channel.py` | Publication guard and channel contract tests | No |

The build output `bundle/` contains `candidate.tgz` and `manifest.json`; only `candidate.tgz` is published and CI never repacks it.

## Verification

The frozen candidate was installed and executed on an OHOS device (OpenHarmony-7.0.0.109, arm64; device id `A85E9AB10C8FA8BF26E0CA06B4110242C993871816F89DC5B9E14B790A54C3ED`) across all four required targets, two independent cold starts each:

| Target | Engine | Reported Node | Cases |
| --- | --- | --- | --- |
| node-24 | DevNode-OH Node 24.13.0 | 24.13.0 | 6/6 x2 |
| electron34 | Electron-OH v34.8.6-release | 20.18.1 | 6/6 x2 |
| electron37 | Electron-OH 37.2.0 | 22.17.0 | 6/6 x2 |
| electron40 | Electron-OH v40.0.1-release | 24.11.1 | 6/6 x2 |

CASE-01..06 exercise `SYSTEMTOKEN` environment override precedence, persisted token value and 36-character truncation, UUID v4 generation and persistence on OpenHarmony fallback, existing/36-NUL/overlong custom token handling, in-process cache behaviour with file mutation and env override, and fault tolerance for blocked `~/.token` paths (no unhandled rejection, blocker preserved). The same six cases run in the standalone DevNode-OH process and Electron-OH main process; no renderer-only scenarios are claimed. Conditions: demo apps run with `--jitless` (pure JS, no JIT/WASM need; Node host supplies the libsyscall fallback shim). Electron-OH 40 reports `process.platform=ohos`; the tool's generic consistency check flags `host_platform_mismatch` for that engine, while all 6 per-case checks and the OHPTCASE summary pass on both cold starts and are recorded by actual platform. Baseline device matrix is recorded `not-run` because all 10 non-metadata package files are byte-identical to the published baseline. Full signed HAPs, raw logs and per-case reports remain in this project (`.local/ws-cand`, `.local/ws-e34`, `.local/ws-e40`, `reports/`, `handoff.json`).

## Publication

Channel is `beta` with required tags `latest` and `beta`; the website uses `beta_version`. A new package needs a maintainer-authenticated first `npm publish` and package-specific npm Trusted Publisher configuration for this workflow (`gsof-system-token-electron-oh.yml`, environment `npm-publish`, direct publish plus independent dist-tag permission) before later OIDC releases. CI publish only verifies the same frozen bytes, tags and website catalog for already-published versions; PR/fork/other-branch builds cannot upload.

See [electron-oh/README.md](electron-oh/README.md), [package README](electron-oh/PACKAGE_README.md), [repository releasing guide](../../../docs/RELEASING.md) and [workflow](../../../.github/workflows/gsof-system-token-electron-oh.yml).
