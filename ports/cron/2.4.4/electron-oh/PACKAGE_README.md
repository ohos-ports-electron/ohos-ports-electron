# cron

Cron jobs for Node.js (expression parsing, IANA timezone/UTC-offset scheduling, DST handling, CronJob lifecycle and command-type callbacks).

This Electron-OH/OpenHarmony port republishes upstream `cron@2.4.4` as `@ohos-ports-electron/cron` with `luxon@~3.3.0` as the runtime dependency. It runs on independent OpenHarmony Node and in the Node runtime embedded in Electron-OH 34/37/40 main processes. The five-case suite covers 6/5-field expressions, presets and aliases, next-run/timeout/timezone/UTC offset, Asia/Amman DST transitions, CronJob lifecycle and command-type callbacks.
