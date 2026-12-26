# @univerjs/engine-formula for Electron-OH and OpenHarmony

Port of `@univerjs/engine-formula@0.25.2` as `@ohos-ports-electron/engine-formula@0.25.2-electron-oh.0`. Install with `npm install @ohos-ports-electron/engine-formula@0.25.2-electron-oh.0` (or `@beta`) and use the normal ESM/CJS `exports` (`import ... from '@ohos-ports-electron/engine-formula'`, `require('@ohos-ports-electron/engine-formula')`, `@ohos-ports-electron/engine-formula/facade`).

The package keeps the upstream compiled `lib/` bytes (`lib/es`, `lib/cjs`, `lib/umd`, `lib/types`, `lib/index.js`, `lib/facade.js`), public API, runtime dependencies, peer dependencies and Apache-2.0 license unchanged. Only the release identity (name, version, description, repository/homepage/bugs metadata, `openharmony` note and this README) differs from the upstream tarball; no functional or source patch is applied. The reference source-workspace build entry patch (`0001-ohos-build-entry-ohos-engine-formula.patch`) was only needed to compile `lib/es`, `lib/cjs` and `lib/types` from the Univer monorepo source; the published npm tarball already ships those built files.

Runtime dependencies (`@univerjs/core@0.25.2`, `@univerjs/rpc@0.25.2`, `@flatten-js/interval-tree@1.1.3`, `decimal.js@^10.6.0`, their transitive dependencies and the `rxjs>=7.0.0` peer dependency) resolve from the public npm registry. The delivery is pure JavaScript with no native addons, install lifecycle scripts or platform-specific binaries. The original `--jitless` harness mode is a test setting, not a library requirement.

Device validation (two cold starts each, OpenHarmony-7.0.0.109 aarch64): standalone DevNode-OH Node 24.13.0 and Electron-OH 34.8.6 / 37.2.0 / 40.0.1. The same 28 functional scenarios execute on the standalone Node host and in the Electron main process, covering formula lexing/parsing/AST, reference serialization (A1/R1C1/cross-workbook/structured), value objects and precision helpers, formula calculation and dependency propagation, registry/arithmetic/statistics/text/lookup/date-time/financial/engineering/information/logical/database/compatibility/array/web function families, custom and async custom functions, defined names, super tables, hyperlinks, row filtering, other formulas, feature calculation, and the Facade `FFormula` API (expression tree, calculation control, batch evaluation and dependency-tree queries).

Source, recipe and reproduction: https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/engine-formula/0.25.2

---

# @univerjs/engine-formula

`@univerjs/engine-formula` is Univer's formula engine. It parses formulas, manages dependencies, calculates results, and exposes services used by sheet formula packages.

## Installation

```sh
pnpm add @univerjs/engine-formula
# or
npm install @univerjs/engine-formula
```

Keep all `@univerjs/*` packages on the same version.

## Usage

```ts
import { UniverFormulaEnginePlugin } from '@univerjs/engine-formula';

univer.registerPlugin(UniverFormulaEnginePlugin);
```

## Resources

- [Documentation](https://docs.univer.ai)
- [NPM package](https://npmjs.com/package/@univerjs/engine-formula)
- [GitHub repository](https://github.com/dream-num/univer)
