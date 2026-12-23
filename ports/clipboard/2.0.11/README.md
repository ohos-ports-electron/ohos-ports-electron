# clipboard 2.0.11 - Electron-OH / OpenHarmony port

Ports **clipboard@2.0.11** to OpenHarmony PC as **@ohos-ports-electron/clipboard@2.0.11-electron-oh.0**.

- Upstream: https://github.com/zenorocha/clipboard.js
- Locked registry tarball: https://registry.npmjs.org/clipboard/-/clipboard-2.0.11.tgz
- Baseline SHA256: `735f1b1e9ac7266401ed5f72728738007599ce6e1f3b14e490dab8b0fd1b653f`
- Candidate SHA256: `183e84f2116efbdd49eb819ce9e280e3f81029ac1a75d47de92c3e85cb021b65`
- Frozen candidate: single-library project `E:\b\clipboard` (`.local/.local/candidate/ohos-ports-electron-clipboard-2.0.11-electron-oh.0.tgz`); not committed to this repository.

## npm package contents

The tarball contains exactly the published upstream files: .babelrc.json, .editorconfig, .eslintignore, .eslintrc.json, .github/ISSUE_TEMPLATE/bug_report.md, .github/ISSUE_TEMPLATE/documentation.md, .github/ISSUE_TEMPLATE/proposal.md, .github/PULL_REQUEST_TEMPLATE.md, .github/stale.yml, .github/workflows/publish.yml, .github/workflows/test.js.yml, .husky/pre-commit, .nvmrc, .prettierignore, .prettierrc.json, LICENSE, bower.json, composer.json, contributing.md, demo/constructor-node.html, demo/constructor-nodelist.html, demo/constructor-selector.html, demo/function-target.html, demo/function-text.html, demo/target-div.html, demo/target-input-number.html, demo/target-input.html, demo/target-programmatic-copy.html, demo/target-programmatic-cut.html, demo/target-textarea.html, demo/text-programmatic-copy.html, dist/clipboard.js, dist/clipboard.min.js, karma.conf.js, package.js, package.json, readme.md, src/actions/copy.js, src/actions/cut.js, src/actions/default.js, src/clipboard.d.ts, src/clipboard.js, src/clipboard.test-d.ts, src/common/command.js, src/common/create-fake-element.js, test/actions/copy.js, test/actions/cut.js, test/actions/default.js, test/clipboard.js, test/common/command.js, test/common/create-fake-element.js, webpack.config.js. Every file except `package.json` is byte-identical in content to clipboard@2.0.11; `package.json` changes only name, version, description, keywords and repository (see `patchs/0001-package-identity.patch`). One file mode differs from upstream: the upstream git hook `.husky/pre-commit` is executable in the registry tarball, while the published candidate stores it as `0644` because the candidate was frozen on Windows. `build.py` sets this mode explicitly so that a build on Linux reproduces the published bytes; the hook is development tooling and is not executed by consumers of the library.  Runtime dependencies resolve from the npm registry as declared upstream: `good-listener` (^1.2.2, verified with 1.2.2), `select` (^1.1.2, verified with 1.1.2), `tiny-emitter` (^2.0.0, verified with 2.1.0).
`electron-oh/package-inventory.json` is the per-file inventory and is checked by `build.py`.

## Recipe files

- `build.sh` / `electron-oh/tools/build.py`: download or accept the locked baseline, verify SHA256/SHA512, apply `patchs/` in order, check the result equals `electron-oh/metadata/package.json`, normalise the `.husky/pre-commit` mode to `0644`, and pack the candidate.
- `publish.sh` / `electron-oh/tools/release.py`: verify the built candidate, and on trusted main pushes confirm the already-published registry bytes and `latest`/`beta` tags (manual `npm publish` happens before merge).
- `electron-oh/inputs.lock.json`: baseline and frozen candidate identity, hashes, integrity, channel (`beta`, with required `latest` and `beta`).
- `electron-oh/tools/release_channel.py`: shared channel policy and candidate preflight.
- `electron-oh/tests/smoke.cjs`: host regression on the installed candidate (not device evidence).
- `electron-oh/tests/release-contract.py`: channel and publication guard rejection checks.
- `electron-oh/release-evidence.json`: device verification summary.

Electron engines, HAPs, SDKs and device runtimes are not part of this npm package.

## Verification

Device verification used the single frozen candidate with two cold starts per target:

| Target | Engine | Cases |
| --- | --- | --- |
| electron34 | Electron-OH v34.8.6 | 8/8 x2 |
| electron37 | Electron-OH v37.2.0 | 8/8 x2 |
| electron40 | Electron-OH v40.0.1 | 8/8 x2 |

Signed HAPs, raw logs and full reports stay in the single-library project and are bound by `handoff.json`.

See [electron-oh/README.md](electron-oh/README.md) and the repository [docs/RELEASING.md](../../../docs/RELEASING.md).
