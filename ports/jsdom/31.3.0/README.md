# jsdom 31.3.0 for Electron-OH

`@ohos-ports-electron/jsdom@31.3.0-electron-oh.0` adapts jsdom's DOM, resource, network and script APIs to Electron-OH 34/37/40 and standalone OpenHarmony Node.

The package is currently prepared for publication; registry status is authoritative. Use `npm install @ohos-ports-electron/jsdom@electron-oh` after publication. Both `latest` and `electron-oh` are the explicitly requested release channels.

The HTTP dispatcher changes only for `ohos`/`openharmony` when WebAssembly is unavailable. ESM runtime dependencies are pinned, bundled and converted to CommonJS for Node 20. Undici uses native Zstandard where present and fzstd with an 8 MiB window bound otherwise. Its internal clone-marking hook follows the upstream Undici 7 fallback when Node lacks `markAsUncloneable`; this does not implement the missing Node API. Optional Canvas integration, private Undici object cloning and the complete WPT suite are outside the validated surface. The upstream Node engine range remains intact; older runtime support is limited to the exact tested Electron-OH builds.

## Actual npm contents

The frozen tgz contains 1542 files. Every file is listed with SHA256 in [package-inventory.json](electron-oh/package-inventory.json); this is a complete grouping of that inventory:

| File or directory | Files |
| --- | ---: |
| `LICENSE.txt` | 1 |
| `README.md` | 1 |
| `lib` | 760 |
| `node_modules/@exodus/bytes` | 79 |
| `node_modules/bcp-47` | 21 |
| `node_modules/bcp-47-match` | 9 |
| `node_modules/character-entities` | 5 |
| `node_modules/data-urls` | 5 |
| `node_modules/decimal.js` | 6 |
| `node_modules/entities` | 43 |
| `node_modules/fzstd` | 8 |
| `node_modules/html-encoding-sniffer` | 4 |
| `node_modules/is-alphabetical` | 5 |
| `node_modules/is-alphanumerical` | 5 |
| `node_modules/is-decimal` | 5 |
| `node_modules/is-potential-custom-element-name` | 4 |
| `node_modules/lru-cache` | 117 |
| `node_modules/parse5` | 33 |
| `node_modules/parse5-parser-stream` | 5 |
| `node_modules/punycode` | 5 |
| `node_modules/saxes` | 5 |
| `node_modules/tldts` | 30 |
| `node_modules/tldts-core` | 89 |
| `node_modules/tough-cookie` | 9 |
| `node_modules/tr46` | 7 |
| `node_modules/undici` | 219 |
| `node_modules/w3c-xmlserializer` | 6 |
| `node_modules/webidl-conversions` | 4 |
| `node_modules/whatwg-mimetype` | 10 |
| `node_modules/whatwg-url` | 19 |
| `node_modules/xml-name-validator` | 4 |
| `node_modules/xmlchars` | 18 |
| `package.json` | 1 |

`lib/` is the upstream generated/runtime implementation plus the OHOS dispatcher. `package.json` carries the fork identity and bundled dependency list; `README.md` is generated from PACKAGE_README.md; `LICENSE.txt` retains upstream MIT terms. Each bundled dependency retains its own package metadata, license, types and distribution files. JavaScript ESM files in ESM-only dependencies are converted during the build; other files retain their upstream bytes except the explicit dependency patch. No Electron engine, SDK, HAP, Node executable or native addon is included in this npm package. Optional @napi-rs/canvas is not bundled.

## Recipe files and package boundary

| Recipe path | Responsibility / enters npm |
| --- | --- |
| README.md | This contribution guide; not included |
| patchs/0001-ohos-jsdom.patch | npm package metadata and HTTP dispatcher; modifies package.json/lib |
| patchs/0002-node20-runtime-dependencies.patch | Undici and fzstd runtime compatibility; modifies bundled dependency JS |
| build.sh | Standalone reproducible build entry; not included |
| publish.sh | Disabled by default; trusted CI publication entry; not included |
| electron-oh/inputs.lock.json | Registry sources, integrity, patch and final file hashes; not included |
| electron-oh/package-inventory.json | Exact npm file manifest; not included |
| electron-oh/PACKAGE_README.md | Copied to npm README.md |
| electron-oh/channel-override.json | User-authorized latest/electron-oh policy; not included |
| electron-oh/build-tools/ | Exact esbuild/npm build-tool lock; not included |
| electron-oh/tools/ | Source reconstruction, ESM conversion and release checks; not included |
| electron-oh/tests/ | Real host regression and publication contract tests; not included |
| electron-oh/release-evidence.json | Frozen candidate, eight device cold starts and evidence archive binding; not included |
| electron-oh/README.md | Build, validation and runtime conditions; not included |

The build output directory is a CI handoff containing `candidate.tgz`, its manifest and build/recipe identity. Only `candidate.tgz` is uploaded to npm. Registry dependency integrity locks are reconstruction inputs, while tests/package-lock.json pins installation of the exact candidate for regression.

See [build and test details](electron-oh/README.md), [repository releasing policy](../../../docs/RELEASING.md), and [jsdom workflow](../../../.github/workflows/jsdom-electron-oh.yml). Full demos, signed HAPs and raw reports remain in the delivery project; only the minimal recipe and compact evidence belong here.

Ordinary host Node 20.18.1 cannot load this package because its V8 lacks global `Iterator`; CI checks that explicit unsupported boundary. Electron-OH 34 ships newer Chromium V8 and passed the real device scenarios. This is not a claim of general Node 20 support.
