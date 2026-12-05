# electron-screenshots 0.6.2 → Electron-OH

目标包：`@ohos-ports-electron/electron-screenshots@0.6.2-electron-oh.0`。发行通道按本次明确要求为 `electron-oh`，同时维护 `latest`；覆盖记录在 [channel-override.json](electron-oh/channel-override.json)。是否已发布以 npm registry 为准。

该适配保留截图编辑器，通过 HarmonyOS 原生屏幕采集实现截图，处理权限、保存 URI、取消与多实例 IPC 清理，并修复 dispose 与 reset 并发时的监听器泄漏。完整功能依赖 Electron；独立 Node 仅验证辅助函数和不支持 Electron 主入口的边界。

## npm 包内容（301 个文件）

精确路径和 SHA256 见 [package-inventory.json](electron-oh/package-inventory.json)。

| 分组 | 文件数 | 来源与用途 |
| --- | ---: | --- |
| lib/ | 32 | 从锁定上游源码应用四份源码补丁后编译的 JS、声明与 source maps |
| native/ | 1 | OHOS arm64 capture Node-API addon，链接锁定的 Electron-OH shim |
| node_modules/ | 262 | 打包的 debug、fs-extra、React/React DOM、依赖及源构建 react-screenshots 编辑器，保留各自许可 |
| licenses/ | 3 | Electron、OHOS NDK、LLVM 许可/notice |
| package.json、README.md、LICENSE | 3 | 目标身份、集成条件及上游许可 |

本配方 README **不进入 npm 包**。`PACKAGE_README.md`、`package-template.json`、`UPSTREAM_LICENSE` 分别复制到包根。`licenses/` 复制入包。`patchs/0001`、`0002`、`0003`、`0004` 用于源码重建；`0005` 将 npm 基线的已编译 lib/ 转换为同一源码构建输出。锁、工具、宿主测试、源码依赖锁和精简设备证据不进入包。Electron 引擎、SDK、HAP、完整测试工程均不进入包或本 port。

## 构建和验证

[构建说明](electron-oh/README.md)区分源码编译与分发重建。CI 下载锁定 npm 基线，严格应用生成物补丁并加入锁定构建输入，逐文件比较最终清单，再交接已验证的冻结 tgz，避免跨平台 gzip 重打包差异。原生构建脚本接受显式 SDK/shim 输入；无需本机固定路径。源代码是 `nashaofu/screenshots` 的 `db3f8dd69b1aa9e1d3ea7ee5fa950ced1a436803`。

适用矩阵是 Electron-OH 34、37、40 的单屏截图/编辑/保存/取消/剪贴板/生命周期，以及独立 OHOS Node 辅助函数与边界；每个目标要求两个新 PID。设备报告是冻结包历史真机证据，CI 的 Node 模拟回归不等于新的真机执行。当前没有第二块物理显示器，多屏未验收。

宿主 HAP 必须声明 CUSTOM_SCREEN_CAPTURE、READ_PASTEBOARD、WINDOW_TOPMOST，将 `.node` 放进签名 native libs，在 `buildOption.nativeLib.debugSymbol.exclude` 加入 `**/screenshots_capture.node` 以保留精确字节，并具备所需 Electron-OH 框架适配；实际引擎、框架条件和 HAP 哈希见 release-evidence。34 需要把 screenshot 权限别名映射到系统屏幕采集权限；40 需要补齐 capture 别名。37 使用绑定父窗口并处理文件 URI 的保存选择器实现。Node 以独立 HNP 的 `--jitless` 进程运行并使用锁定 syscall fallback，不能据此宣称 Node 支持截图编辑。

普通 npm 安装的 node-screenshots 是保留的可选后端，供其他平台使用；不作为 OHOS 后端。未重新认证 Windows/macOS 功能。`tests/source-pnpm-lock.yaml` 仅锁定开发构建依赖；运行依赖实际随包固定，另保留可选安装依赖。安装测试不跳过生命周期脚本。

## 发行

参见仓库 [RELEASING](../../../docs/RELEASING.md) 和 [独立工作流](../../../.github/workflows/electron-screenshots-electron-oh.yml)。`publish.sh` 默认关闭，仅允许受信任 main push，在校验源码配方、冻结字节和归档设备证据后上传同一 tgz。同版本相同字节仍检查两个标签；不同字节拒绝覆盖。
