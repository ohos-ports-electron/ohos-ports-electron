# @univerjs/design for Electron-OH and OpenHarmony

Port of `@univerjs/design@0.25.2` as `@ohos-ports-electron/design@0.25.2-electron-oh.0`. Install with `npm install @ohos-ports-electron/design@0.25.2-electron-oh.0` (or `@beta`) and use the normal ESM/CJS `exports` (`import ... from '@ohos-ports-electron/design'`, `import '@ohos-ports-electron/design/lib/index.css'`, locale subpaths such as `@ohos-ports-electron/design/locale/en-US`).

The package keeps the upstream compiled `lib/` bytes (`lib/es`, `lib/cjs`, `lib/umd`, `lib/types`, `lib/locale`, `lib/index.css`), public API, dependencies, peer dependencies and Apache-2.0 license unchanged. Only the release identity (name, version, description, repository/homepage/bugs metadata, `openharmony` note and this README) differs from the upstream tarball; no functional or source patch is applied.

Runtime dependencies (`@radix-ui/*` primitives, `@univerjs/icons`, `class-variance-authority`, `clsx`, `react-transition-group`, `sonner`, `tailwind-merge` and their transitive dependencies) resolve from the public npm registry. `react` and `react-dom` remain peer dependencies (React 16.9+ through 19, validated with 19.2.6). The delivery is pure JavaScript with no native addons, install lifecycle scripts or platform-specific binaries; the original Node `--jitless` harness mode is a test setting, not a library requirement.

Device validation (two cold starts each): standalone DevNode-OH Node 24.13.0 and Electron-OH 34.8.6 / 37.2.0 / 40.0.1 on OpenHarmony arm64. The Electron renderer suite exercises ConfigProvider/Panel/FormLayout/Separator/ResizeObserver, toolbar/inputs/InputNumber/Textarea/Switch/Checkbox/RadioGroup, Calendar/TimeInput/DatePicker/DateRangePicker/ColorPicker/GradientColorPicker, Dialog/Confirm/Dropdown/DropdownMenu/Select/MultipleSelect/HoverCard/Tooltip/Popup/Messager/Toaster/Gallery, Tree/Segmented/SelectList/CascaderList/Badge/Avatar/Accordion/Pager/DraggableList and all 19 locale resources. The main-process and standalone Node suite covers ESM root loading and export surface, CJS locale subpath loading, class-name/style-class utilities, tree helper functions, locale resource structure and React element/server-render checks that do not require a browser DOM. Browser-DOM scenarios are not applicable on the standalone Node host (no `window`/`document`).

Known upstream dependency note: the CJS root entry (`exports.require` -> `./lib/cjs/index.js`) loads successfully until `require("@univerjs/icons")`; the published `@univerjs/icons@1.4.0` package maps its own `exports.require` to `./dist/cjs/index.js` while shipping only `dist/cjs/index.cjs`. The ESM entry (used by bundled renderer apps and validated above) is unaffected. The same metadata mismatch exists in the unmodified upstream tarball; no dependency bytes are renamed or patched here.

Source, recipe and reproduction: https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/design/0.25.2

---

# @univerjs/design

[![npm version](https://img.shields.io/npm/v/@univerjs/design?style=flat-square)](https://npmjs.com/package/@univerjs/design)
[![license](https://img.shields.io/npm/l/@univerjs/design?style=flat-square)](https://npmjs.com/package/@univerjs/design)
[![downloads](https://img.shields.io/npm/dm/@univerjs/design?style=flat-square)](https://npmjs.com/package/@univerjs/design)

`@univerjs/design` contains the shared React design components, tokens, styles, and locale resources used by Univer UI packages.

## Package Overview

| Package | UMD global | CSS | Locales | Facade entry |
| --- | --- | :---: | :---: | :---: |
| `@univerjs/design` | `UniverDesign` | Yes | Yes | No |

## Installation

```sh
pnpm add @univerjs/design
# or
npm install @univerjs/design
```

Keep all `@univerjs/*` packages on the same version.

## Usage

```ts
import '@univerjs/design/lib/index.css';
import DesignEnUS from '@univerjs/design/locale/en-US';
```

## Resources

- [Documentation](https://docs.univer.ai)
- [NPM package](https://npmjs.com/package/@univerjs/design)
- [GitHub repository](https://github.com/dream-num/univer)
