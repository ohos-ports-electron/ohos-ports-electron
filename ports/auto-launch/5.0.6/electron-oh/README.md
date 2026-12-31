# Recipe notes

- One functional patch on the published `dist/index.js`: `patchs/0001-ohos-platform-dispatch.patch` (OpenHarmony platform dispatch to the file-based desktop entry backend `AutoLaunchLinux`, plus `OHPT_APP_PATH` fallback for Electron/NW.js auto path detection). All other `dist/*.js`, `LICENSE.md` and `README.md` are byte-identical to upstream `auto-launch@5.0.6`; only `package.json` identity/metadata is rewritten from `metadata/package.json`.
- Target package: `@ohos-ports-electron/auto-launch@5.0.6-electron-oh.0`; target repository `ports/auto-launch/5.0.6`.
- OpenHarmony behaviour is file-based desktop entry management (`<HOME>/.config/autostart/<appName>.desktop` via the Linux backend), not an OpenHarmony OS login-item API. Tests assert the real file lifecycle and error propagation; they do not claim an OS reboot autostart.
- Runtime dependencies are pure JavaScript and stay declared in package.json: `applescript@1.0.0`, `mkdirp@0.5.1`, `path-is-absolute@1.0.1`, `untildify@3.0.2`, `winreg@1.2.4`, `minimist@0.0.8` (nested under mkdirp).
- Channel: `beta`; required tags `latest` and `beta`.
- Publishing: the first release is a maintainer-authenticated manual `npm publish --tag beta --access public` followed by `latest`/`beta` dist-tags; later trusted main pushes verify the frozen tgz bytes, registry tags and website `beta_version` (see `docs/RELEASING.md`).
