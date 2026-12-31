# @ohos-ports-electron/auto-launch

Launch node applications or executables at login (Mac, Windows, Linux), republished from `auto-launch@5.0.6` for Electron-OH / OpenHarmony with an OpenHarmony platform dispatch patch. On OpenHarmony the library uses the existing file-based desktop entry backend (`<HOME>/.config/autostart/<appName>.desktop`), and allows `OHPT_APP_PATH` to override Electron/NW.js path auto-detection. Runtime dependencies: `applescript@^1.0.0`, `mkdirp@^0.5.1`, `path-is-absolute@^1.0.0`, `untildify@^3.0.2`, `winreg@1.2.4`.
