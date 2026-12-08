# Recipe notes

Zero-patch source port. Upstream package name is `sheetjs-npm-publisher` (private in upstream); the produced npm package it manages is `@e965/xlsx`. This port publishes the publisher CLI itself under the @ohos-ports-electron scope; it does not re-publish @e965/xlsx.

Runtime requirements on device-node: DevNode-OH Node 24.13.0 with `--jitless`, a private HNP containing GNU tar and the runtime npm (the publisher spawns both), and `ohos.permission.INTERNET`. Electron targets run the same JS in the embedded Node runtime; the external subprocess scenario is out of scope there.
