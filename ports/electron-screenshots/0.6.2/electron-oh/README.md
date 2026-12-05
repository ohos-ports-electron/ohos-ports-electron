# 构建、设备证据和发布

```sh
bash build.sh --output /tmp/screenshots-bundle
python3 electron-oh/tools/release.py bind --bundle /tmp/screenshots-bundle
python3 electron-oh/tools/release.py host --bundle /tmp/screenshots-bundle
```

构建输入地址和全部哈希由 inputs.lock.json 固定。可用 `--inputs <目录>` 指定预下载的 built-payload.tar.gz / candidate.tgz，`--baseline` 指定准确 npm 基线。built-payload 包含源码构建的 native/、React 编辑器和固定运行依赖；它不是源码替代品。独立源码重建如下：

```sh
python3 electron-oh/tools/rebuild-source.py   --sdk "$DEVECO_SDK_HOME" --napi-library "$ELECTRON_NAPI_LIBRARY"   --output /tmp/screenshots-source
```

SDK 需包含 `default/openharmony/native`；本次使用 HarmonyOS 6.0.2.130 API 22 的 OHOS clang 15 工具链。shim 及 headers 严格匹配 native-inputs.lock.json，许可随包提供。源码补丁和 pnpm 10.27.0 开发依赖锁均校验，编译后逐个比较 source-output-inventory.json。开发依赖 bootstrap 明确忽略源码仓的自动 postinstall，随后显式构建；消费者普通安装测试不使用 ignore-scripts。

包重建逐文件校验完整输入，最终输出冻结 tgz 的原始字节，未在发布阶段重新 npm pack。包与构建输入、设备证据分别锁定。source-output 清单覆盖 C addon、JS/类型声明、编辑器；React/debug/fs-extra 等原始依赖的许可保留。

release.py 校验每个目标的专属必需用例、两个不同 PID/runId、同包哈希、设备平台和签名证据。独立 Node 为 4 项，Electron 为 17 项（16 个单屏功能用例加公共 helper）。原版 npm 库不支持这套 OHOS 原生截图后端，基线限制明确记录为 blocked，不能把这一结论计入候选通过数。

CI 只允许本仓库 main push 发布，环境 `npm-publish`，工作流文件 `electron-screenshots-electron-oh.yml`。未来 OIDC 需要在 npm 的该包设置中授权准确 owner/repo/workflow/environment，直接发布与 dist-tag 为独立权限。本次可复用本机 npm 认证 bootstrap；这不证明后续 OIDC 已验证。`bootstrap` 入口仅在显式 ENABLE_LOCAL_BOOTSTRAP=1 且完整证据门禁通过后执行。
