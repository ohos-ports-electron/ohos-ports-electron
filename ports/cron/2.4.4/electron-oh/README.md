# Recipe notes

- Pure-JS, zero functional patch: candidate files are byte-identical to upstream `cron@2.4.4` except `package.json` identity/metadata. `lib/`, `types/`, `CHANGELOG.md`, `LICENSE` and `README.md` are unchanged.
- Target package: `@ohos-ports-electron/cron@2.4.4-electron-oh.0`; target repository `ports/cron/2.4.4`.
- Runtime dependency `luxon@~3.3.0` (with `@types/luxon@~3.3.0`) is installed from the registry as a regular dependency; the package is not bundled and has no native code.
- The demo suite requires the scoped package name and covers five scenarios: expression parsing/validation (CASE-01), next-run/timeout/timezone/UTC offset (CASE-02), Asia/Amman DST transitions (CASE-03), CronJob lifecycle/timers/unref (CASE-04) and command-type child_process.spawn callbacks (CASE-05).
- Channel: `beta`; required tags `latest` and `beta`.
- Publishing: the first release is a maintainer-authenticated manual `npm publish --tag beta --access public` followed by `latest`/`beta` dist-tags; later trusted main pushes verify the frozen tgz bytes, registry tags and website `beta_version` (see `docs/RELEASING.md`).
