# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `grunt-compare-size@0.4.2` except `package.json` identity/metadata. `lodash` is a regular npm dependency installed from the registry; `grunt` is a peer dependency (>=0.4.0) that the consuming project supplies (npm 7+ installs it automatically); neither is vendored into the candidate.
- Target package: `@ohos-ports-electron/grunt-compare-size@0.4.2-electron-oh.0`; target repository `ports/grunt-compare-size/0.4.2`.
- The demo suite loads the scoped package name and drives the real peer dependency grunt in-process; audited literal rewrites point the installed-package lookup, the per-case package copy, the generated Gruntfile's `grunt.loadNpmTasks(...)` and the CASE-10 consumer `require` at `@ohos-ports-electron/grunt-compare-size`. It needs the reference-authored `fixtures/` beside `suite.cjs` (sample-a.js, sample-b.js), which are copied unchanged.
- Channel: `beta`; required tags `latest` and `beta`.
