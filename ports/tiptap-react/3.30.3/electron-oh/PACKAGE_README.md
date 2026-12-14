# @ohos-ports-electron/tiptap-react

OpenHarmony Node / Electron-OH distribution of @tiptap/react 3.30.3 (MIT).

The JavaScript runtime is unchanged from upstream (pure-runtime port). The only source
change is a Windows build-host fix so `pnpm build` produces a self-contained `dist/`
on Windows (the published dist is functionally identical to the upstream npm dist;
only downlevel optional-chaining syntax differs). This distribution changes the npm
identity, repository metadata and this README (upstream readme preserved as
`README.upstream.md`).

```sh
npm install @ohos-ports-electron/tiptap-react@beta
```

```js
import StarterKit from '@ohos-ports-electron/tiptap-react'
import { Editor } from '@tiptap/core'

const editor = new Editor({ extensions: [StarterKit.configure({})], content: '<p>hi</p>' })
```

The full public API of @tiptap/react 3.30.3 is retained: the `StarterKit`
extension (default and named export) that assembles the 22 built-in extensions
(bold, italic, strike, underline, code, link, blockquote, bullet/ordered lists,
codeBlock, document, hardBreak, heading, horizontalRule, paragraph, text, plus the
plugin-only dropCursor, gapCursor, undoRedo, trailingNode and listKeymap), with
`StarterKit.configure(options)` passthrough. The 20 `@tiptap/*` runtime
dependencies resolve from the npm registry at exactly `3.30.3`; they are not
vendored into this tarball.

## Platform conditions

The device verification project targets independent OpenHarmony Node and
Electron-OH 34, 37 and 40 using one frozen npm tarball. The roster is the
6-scenario upstream-derived suite (CASE-01..06): device-node runs the headless
document-model/command/schema/JSON-text subset; electron-oh (34/37/40) runs the
same scenarios in a real Chromium DOM (HTML export, view DOM, link click,
keymaps, Markdown input rules). The union covers every checkpoint, with two cold
starts per target. Exact runtime hashes, installation scope, results and
limitations are recorded in the contribution's release evidence.

On the device, independent Node reports `process.platform === "openharmony"`;
Electron-OH 40 self-reports `"ohos"` (34/37 report `"openharmony"`). tiptap-react
has no platform-specific branch, so all roster assertions run the same
platform-independent code paths as upstream CI. device-node runs `--jitless`
(tiptap-react is pure JS with no JIT/WASM requirement).

## Contents and provenance

The package contains the upstream distribution: `dist/` (cjs + esm + type
declarations), `src/`, LICENSE.md, package.json, this README and
README.upstream.md. There are no native addons, lifecycle scripts, Electron
engines, HAPs, test projects or signing materials inside this package.

Upstream documentation: README.upstream.md and https://github.com/ueberdosis/tiptap
Reproducible contribution recipe:
https://github.com/ohos-ports-electron/ohos-ports-electron/tree/main/ports/tiptap-react/3.30.3
