# Vue CLI Electron builder for Electron-OH

Based on MIT-licensed `vue-cli-plugin-electron-builder@2.1.1` by Noah Klayman.
This package retains the Vue CLI plugin and generator APIs and adds an opt-in
HarmonyOS development launcher. See the upstream README for the desktop APIs.

Install with the original package name as an npm alias so Vue CLI discovery and
existing imports keep working:

```
npm install -D vue-cli-plugin-electron-builder@npm:@ohos-ports-electron/vue-cli-plugin-electron-builder@electron-oh
```

Declare `pluginOptions.electronBuilder.ohos` with `bundleName` (or `appId`),
`abilityName` (default `EntryAbility`), `hdcPath`, optional `targetDevice`, and
optional `commandTimeout` in milliseconds (default 15000). The launch branch
requires a real `ohos` or `openharmony` process and the bundle identity. Other
platforms retain the upstream Electron launch path.

The launcher uses an installed, authorized `hdc` client. `aa start` sends typed
Want strings named `outputDir` and `argv` (JSON argument array). The target HAP
must implement consumption of these parameters and have access to the relevant
application files. This library does not transfer a host filesystem directory to
the device, modify the Electron framework, or grant HAP sandbox permissions.
An ordinary application sandbox generally cannot operate hdc; the launcher is a
developer-host integration, separate from using pure JS helpers inside a HAP.

A successful short-lived `aa start` request keeps the dev-server session alive.
Stop/restart calls `aa force-stop` for the configured bundle and emits exit only
after successful stop. This is a forced HAP stop, not POSIX graceful shutdown of
the Electron process. Closing the remote window is not monitored by this bridge.
Timeouts, nonzero command exits and aa error text are reported as failures.

The generator skips `electron-builder install-app-deps` only for explicit OHOS
configuration. Existing application hooks remain the consumer's responsibility.
Desktop generator behavior is retained.

## Build integration and verification limits

The upstream `electron-builder@22` dependency does not implement HAP packaging.
A consumer that builds HAPs must configure its dependency override/alias to a
compatible HarmonyOS builder, such as `@electron-ohos/electron-builder@26.8.8`,
and supply SDK, matching Electron-OH template, and legal signing configuration.
This adaptation does not claim that upstream electron-builder can produce HAPs.
Spectron/WebDriver UI automation is not certified on HarmonyOS.

Device tests cover the real generator, filesystem output, command registration,
webpack configuration, builder skip path, and launch argument helpers. Host
launcher regressions use explicit command fixtures; the release evidence must
separately record real hdc/HAP lifecycle checks and four-runtime cold starts.
No runtime, SDK, credentials, dependency tree, or HAP is included in this npm tgz.
