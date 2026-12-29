# grunt-eslint

Grunt plugin that validates files with ESLint: the `eslint` multi-task with report formats, outputFile, fix, quiet/silent, maxWarnings and failOnError (entry tasks/eslint.js).

This Electron-OH/OpenHarmony port republishes upstream `grunt-eslint@27.0.0` as `@ohos-ports-electron/grunt-eslint`. It runs on independent OpenHarmony Node and on the Node runtime embedded in Electron-OH 34/37/40 as a grunt plugin driven in-process with its peer dependency grunt: linting with stylish, json, html and custom formatters, outputFile reports, fix rewriting the sources, quiet and silent output, maxWarnings and failOnError exit semantics, shared-config `extends`, configuration parse failures and unknown feature flags.
