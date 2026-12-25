# design 0.25.2 (@univerjs/design) — Electron-OH / OpenHarmony port

Ports the published npm package **@univerjs/design@0.25.2** (Univer React design system: shared components, styles and 19 locale resources) to HarmonyOS PC / Electron-OH as **@ohos-ports-electron/design@0.25.2-electron-oh.0**.

- Upstream npm baseline: https://www.npmjs.com/package/@univerjs/design
- Locked registry tarball: https://registry.npmjs.org/@univerjs/design/-/design-0.25.2.tgz
- Baseline SHA256: `e3c5db32b6ab5774252958ec6524765c8bda91865d659c90a6125f0f4d891497`
- Candidate SHA256: `243e0a3c3077736cbfa1b85207f4ab0f7da7b22178f74c605e94db7899245abb`
- Frozen candidate tgz: single-library project `E:\p\design` (`.local/candidate/ohos-ports-electron-design-0.25.2-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

Zero functional/source patches: every `lib/**` and `LICENSE` file in the candidate is byte-identical to the published `@univerjs/design@0.25.2` tarball. The only changes are `package.json` identity/metadata (name, version, description port suffix, homepage/repository/bugs pointing at this port, `openharmony` note; patch `0001-ohos-design-metadata.patch`) and `README.md` (port notice prepended). The upstream package declares no lifecycle scripts and no native addons; runtime dependencies are pure JavaScript npm packages.

The npm tarball contains exactly 206 files; exact paths and SHA256 values are in [electron-oh/package-inventory.json](electron-oh/package-inventory.json).

- `package.json`, `README.md`, `LICENSE`
- `lib/es/index.js` (ESM entry; bundled component code) and `lib/es/locale/*.js` (19 ESM locale modules)
- `lib/cjs/index.js` (CJS entry) and `lib/cjs/locale/*.js` (19 CJS locale modules)
- `lib/umd/index.js`, `lib/umd/locale/*.js`, `lib/locale/*.js`
- `lib/index.css` (Tailwind-generated stylesheet), `lib/index.js`
- `lib/types/**` (TypeScript declarations)

The reference source adaptation's patches `0001-ohos-design-build-entry.patch` (source build entry + dependency metadata normalization) and `0002-ohos-design-publish-exports.patch` (align package exports with lib output) were needed only to build from the Univer source workspace; the published npm baseline already ships the aligned `lib/{es,cjs,umd,types,index.css}` layout and `exports`/`main`/`types` fields, so no source or functional patch is applied here.

Runtime dependencies (`@radix-ui/*` primitives, `@univerjs/icons@1.4.0`, `class-variance-authority`, `clsx`, `react-transition-group`, `sonner`, `tailwind-merge`) resolve from the public npm registry; `react`/`react-dom` remain peer dependencies (validated with 19.2.6). No Electron engine, HAP, SDK, runtime shim or signing material is part of this npm package.

## Recipe and build artifact

| File | Role | In npm tgz |
| --- | --- | --- |
| `build.sh` / `electron-oh/tools/build.py` | Download/verify locked baseline, apply metadata patch, copy PACKAGE_README, deterministic archive, assert 206-file inventory and candidate hash | No |
| `publish.sh` / `electron-oh/tools/release.py` | Verify frozen bundle/evidence/channel; trusted main push publish or already-published byte/tag/catalog verification | No |
| `patchs/0001-ohos-design-metadata.patch` | Audited package.json metadata-only patch vs locked baseline | Applied to package.json |
| `patchs/ohpt-series.json` | Patch series/hash record | No |
| `electron-oh/inputs.lock.json` | Baseline/candidate hashes, repository identity, beta channel + required `latest`/`beta` tags, package files | No |
| `electron-oh/package-inventory.json` | Exact per-file inventory (206 files) | No |
| `electron-oh/PACKAGE_README.md` | Final package README (port notice + upstream README) | Copied to README.md |
| `electron-oh/release-evidence.json` | Compact four-target/two-cold-start device evidence summary | No |
| `electron-oh/tools/release_channel.py` | Shared beta channel/candidate policy checker | No |
| `electron-oh/tests/smoke.cjs` | Host regression after ordinary npm install of frozen tgz + react/react-dom | No |
| `electron-oh/tests/release-contract.py`, `test_release_channel.py` | Publication guard and channel contract tests | No |

The build output `bundle/` contains `candidate.tgz` and `manifest.json`; only `candidate.tgz` is published and CI never repacks it.

## Verification

The frozen candidate was installed and executed on an OHOS device (OpenHarmony-7.0.0.109, aarch64; device id `A85E9AB10C8FA8BF26E0CA06B4110242C993871816F89DC5B9E14B790A54C3ED`) across all four required targets, two independent cold starts each:

| Target | Engine | Reported Node | Cases |
| --- | --- | --- | --- |
| node-24 | DevNode-OH Node 24.13.0 | 24.13.0 | 3/3 x2 |
| electron34 | Electron-OH v34.8.6-release | 20.18.1 | 8/8 x2 |
| electron37 | Electron-OH 37.2.0 | 22.17.0 | 8/8 x2 |
| electron40 | Electron-OH v40.0.1-release | 24.11.1 | 8/8 x2 |

CASE-01..05 exercise ConfigProvider/Panel/FormLayout/Separator/ResizeObserver, Button/Input/InputNumber/Textarea/Switch/Checkbox/RadioGroup, Calendar/TimeInput/DatePicker/DateRangePicker/ColorPicker/GradientColorPicker, Dialog/Confirm/Dropdown/DropdownMenu/Select/MultipleSelect/HoverCard/Tooltip/Popup/Messager/Toaster/Gallery, Tree/Segmented/SelectList/CascaderList/Badge/Avatar/Accordion/Pager/DraggableList and all 19 locale resources in the real Electron-OH renderer (Chromium DOM), and are optional on standalone Node (no DOM). CASE-06..08 run on standalone Node and in Electron main: package identity/exports/files, ESM root export surface (69 exports), CJS locale subpaths, class/style utilities, tree helpers, 19 locales and ReactDOMServer SSR of 18 components and 45 component type checks.

Conditions: demo apps run with `--jitless` (pure JS; no JIT/WASM requirement). Electron-OH 34 embeds Node 20.18.1, which does not auto-detect ESM in the upstream type-less `lib/es/*.js`; on that target only the Electron main-process harness loads a byte-identical copy of candidate `lib/es` under an app-owned package with `{"type":"module"}` and its resolved dependency copy so CASE-06..08 execute the same ESM source. Node 24 and Electron 37/40 load the canonical `@ohos-ports-electron/design` ESM exports directly. Electron-OH 40 reports `process.platform=ohos`; the report records the actual platform. Upstream `@univerjs/icons@1.4.0` has broken published CJS metadata/files; payload dependency metadata is normalized only during demo production packaging (recorded in dependency locks) and candidate package bytes stay untouched, so ESM is the supported entry. Baseline device matrix is recorded `not-run` because all candidate `lib/**` bytes are identical to the published baseline. Full signed HAPs, raw logs and per-case reports remain in `E:\p\design`.

## Publication

Channel is `beta` with required tags `latest` and `beta`; the website uses `beta_version`. A new package needs a maintainer-authenticated first `npm publish` and package-specific npm Trusted Publisher configuration for this workflow (`design-electron-oh.yml`, environment `npm-publish`, direct publish plus independent dist-tag permission) before later OIDC releases. CI publish only verifies the same frozen bytes, tags and website catalog for already-published versions; PR/fork/other-branch builds cannot upload. This preparation does not itself claim publication; actual state is determined by npm/CI receipts.

See [electron-oh/README.md](electron-oh/README.md), [package README](electron-oh/PACKAGE_README.md), [repository releasing guide](../../../docs/RELEASING.md) and [workflow](../../../.github/workflows/design-electron-oh.yml).
