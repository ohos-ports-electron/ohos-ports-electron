# grunt-compare-size

Grunt plugin that measures file sizes, compares them with saved size records and manages those records (entry tasks/compare-size.js, launcher bin/grunt-compare-size).

This Electron-OH/OpenHarmony port republishes upstream `grunt-compare-size@0.4.2` as `@ohos-ports-electron/grunt-compare-size`. It runs on independent OpenHarmony Node and on the Node runtime embedded in Electron-OH 34/37/40 as a grunt plugin driven in-process with its peer dependency grunt: task registration, size measurement with raw and custom compressor columns, comparison against saved size records (+n / -n / = / ?), size cache read, write and 0.3-to-0.4 upgrade, record management (list, add, remove, prune, empty) and the bundled launcher's failure exit. Detecting a branch tip needs an external git executable, which the OpenHarmony app sandbox does not provide; there the task takes its built-in warning path (no "Saved as" record) and every other feature works.
