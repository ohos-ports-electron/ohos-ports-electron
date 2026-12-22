# pdf-to-printer 5.8.1 — Electron-OH / OpenHarmony port

Upstream: `pdf-to-printer@5.8.1` (MIT, https://github.com/artiebits/pdf-to-printer).
Published identity built by this recipe: `@ohos-ports-electron/pdf-to-printer@5.8.1-electron-oh.0`.

The upstream library is Windows-only by design: it spawns `SumatraPDF-3.4.6-32.exe`
for silent printing and `powershell.exe` + `Get-CimInstance Win32_Printer` for printer
enumeration. On OpenHarmony the port replaces that subprocess backend with an
in-process Print Kit N-API bridge (`libohprint.so`) and keeps the public API,
argument validation, error strings and non-OpenHarmony behaviour unchanged.

## 1. What actually enters the npm tarball

`package.json` keeps upstream `"files": ["dist"]`, so the published tarball has 15
files and contains **no native binary**:

| Group | Files | Origin |
| --- | --- | --- |
| metadata | `package.json` (identity rewritten by `patchs/0004`), `README.md`, `LICENSE` | upstream + patch 0004 |
| runtime | `dist/bundle.js` (webpack UMD, rebuilt from patched `source/`) | build step below |
| types | `dist/index.d.ts`, `dist/print/*.d.ts`, `dist/get-printers/get-printers.d.ts`, `dist/get-default-printer/get-default-printer.d.ts`, `dist/utils/*.d.ts` | `tsc -p tsconfig.declarations.json` in the build step |

The tarball deliberately excludes the Windows engine (`dist/SumatraPDF-3.4.6-32.exe`):
`webpack.production.config.js` skips the CopyPlugin when `OHPT_NODE_TARGET` is set,
so no Windows PE is shipped. The full file inventory with SHA256 is frozen in
`electron-oh/package-inventory.json` and reproduced by `electron-oh/tools/build.py`.

### Native payload (not in npm, delivered per host)

Two host-specific N-API addons are compiled from `source/native/napi-print-bridge/bridge.c`:

| Host | Artifact | Destination |
| --- | --- | --- |
| standalone OpenHarmony Node (DevNode-OH 24.13.0) | `pdf_to_printer_bridge.node` (`--target node`) | next to the node executable inside the private HNP (`pkg/bin/`) |
| Electron-OH (34/37/40) | `pdf_to_printer_bridge.node` (`--target electron`, links `libshim.a`) | HAP `libs/arm64-v8a/` (sandbox `/data/storage/el1/bundle/libs/arm64`) |

The loader (`src/print/ohos-print-bridge.ts`) tries the bundle directory, the node
executable directory and the sandbox libs directory; it never guesses a version.
Their SHA256 values are recorded in the first-stage handoff (`reports/package-contents.json`).

## 2. Recipe files

| Path | Role |
| --- | --- |
| `patchs/0001-ohos-platform-guard.patch` | adds `isOpenHarmony()` and lets OpenHarmony past `throwIfUnsupportedOs()` while preserving the original `win32` check |
| `patchs/0002-ohos-print-napi-bridge.patch` | adds the Print Kit N-API bridge (`OH_Print_Init/QueryPrinterList/QueryPrinterInfo/StartPrintJob`), the target-aware build entry, the loader and the webpack platform condition |
| `patchs/0003-ohos-print-backend.patch` | routes `print` / `getPrinters` / `getDefaultPrinter` to the bridge; degrades unmapped options with a warning; rejects `printDialog` with a locatable Error |
| `patchs/0004-ohos-release-identity.patch` | rewrites `package.json` to the scoped release identity (name, version, repository, `openharmony` note); does not touch `dist` bytes |
| `patchs/0005-ohos-platform-ohos-alias.patch` | accepts `process.platform === "ohos"` as OpenHarmony too (Electron-OH 40 self-reports `ohos`; 24.13.0/34/37 report `openharmony`) |
| `patchs/ohpt-series.json` | ordered series with base commit `2bb0fcb91c856466551fbba5fcbbb7b45dbd7426` and per-patch SHA256 |
| `electron-oh/inputs.lock.json` | baseline/candidate bytes, scope, `distTag: beta`, `requiredDistTags: [latest, beta]` |
| `electron-oh/package-inventory.json` | exact npm tarball inventory (name → SHA256) |
| `electron-oh/tools/build.py` | deterministic package builder: verifies `files/` against the inventory and writes `candidate.tgz` + `manifest.json` |
| `electron-oh/tools/release.py` | verifies the bundle identity/bytes and (behind trusted-publisher guard) re-reads registry bytes and `latest`/`beta` tags |
| `electron-oh/tools/release_channel.py` | release-channel validator shared with the 02 skill |
| `electron-oh/tests/smoke.cjs` | host smoke for the installed tarball on Linux/macOS Node (API surface + platform-guard contract) |
| `files/` | the 15 final package files, byte-identical to what `build.py` packs |

`files/` is the staged delivery output, not upstream source. It is regenerated in the
first-stage project by `ohpt-agent node-library-package` (patch replay + webpack +
`tsc` + identity patch) and is byte-verified here against `package-inventory.json`.
`build.sh` does **not** reapply patches; patch order/hashes are audited in the
first-stage provenance (`handoff.json.recipe.files`, `reports/package-contents.json`).

## 3. Build, verify, publish

```sh
bash build.sh --output /tmp/pdf-to-printer-bundle
python3 electron-oh/tools/release.py verify --bundle /tmp/pdf-to-printer-bundle
ENABLE_ELECTRON_OH_PUBLISH=1 ELECTRON_OH_BUNDLE=/tmp/... bash publish.sh
```

CI (`pdf-to-printer-electron-oh.yml`):

1. `build` — download the locked baseline tarball, verify its SHA256, run `build.sh`, verify manifest/inventory.
2. `compatibility` — install the built `candidate.tgz` on pinned Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0 and run `electron-oh/tests/smoke.cjs`.
3. `publish` — only `push` to `refs/heads/main` in `ohos-ports-electron/ohos-ports-electron`, `environment: npm-publish`, OIDC (`id-token: write`); re-verifies the downloaded artifact identity and registry bytes/tags through `release.py`.

No credentials, OTP, device images, native `.node`, HAP or logs are stored in this directory.
Device evidence lives only in the first-stage handoff.

## 4. Device evidence summary

Same frozen tarball (`sha256 c3e4ec65…`) was exercised on the reference device
(`HAD-W32`, OpenHarmony-7.0.0.109, aarch64) with five scenarios (input validation/platform
guard, default-printer silent print, printer-by-name + unknown name rejection, printer
list/default shape, degraded options + `printDialog` rejection):

| Target | Engine | Result |
| --- | --- | --- |
| standalone Node | BuildNode-OH node 24.13.0 | 5/5 x2 cold starts |
| Electron-OH 34 | v34.8.6-release | 5/5 x2 cold starts |
| Electron-OH 37 (reference) | 37.2.0 | 5/5 x2 cold starts |
| Electron-OH 40 | v40.0.1-release | 5/5 x2 cold starts |

Baseline `pdf-to-printer@5.8.1` device runs are recorded as `not-run` with the reason:
the unmodified package throws the string `Operating System not supported` on any
non-win32 platform before touching its Windows backend.

## 5. Related documents

- Repository process: [`docs/RELEASING.md`](../../../docs/RELEASING.md)
- Port notes: [`electron-oh/README.md`](electron-oh/README.md)
- First-stage handoff (device logs, HAPs, full projects): `E:\p\pdf-to-printer\handoff.json`
- Upstream README (shipped in the package): [`electron-oh/PACKAGE_README.md`](electron-oh/PACKAGE_README.md)
