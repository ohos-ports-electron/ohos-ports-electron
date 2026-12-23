# Recipe notes

- One source patch (patchs/source/0001-ohos-background-daemon-fork.patch) adds an OpenHarmony branch to the background daemon fork, covering process.platform=openharmony (Electron-OH 34/37) and ohos (Electron-OH 40); its compiled effect on dist/node-cron.js and dist/node-cron.cjs is delivered as a dist patch.
- Target package: `@ohos-ports-electron/node-cron@4.6.0-electron-oh.0`; target repository `ports/node-cron/4.6.0`.
- Channel: `beta`; required tags `latest` and `beta`.
- No lifecycle scripts are required. Build downloads the locked baseline, verifies hashes, applies the identity patch and packs with `npm pack`.
