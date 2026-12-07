# console 0.7.2 → Electron-OH

发布目标：`@ohos-ports-electron/console@0.7.2-electron-oh.0`。本次用户明确要求 `latest` 和 `electron-oh`，策略见 [覆盖记录](electron-oh/channel-override.json)。当前发布状态以 npm registry 为准。

纯 JavaScript；无运行时依赖、无原生绑定、无安装生命周期脚本。无需功能补丁。只修改发行身份、repository/bugs 和 README；原 CJS、ESM、UMD 与 MIT 许可证不变。`require('console')` 会得到 Node 内建模块，使用 scoped 包名或准确文件路径加载本包。

## npm 包实际文件

- `LICENSE`
- `README.md`
- `README.upstream.markdown`
- `es/index.js`
- `lib/index.js`
- `package.json`
- `umd/console.js`
- `umd/console.min.js`
- `umd/console.min.js.map`

`README.md` 来自 `electron-oh/PACKAGE_README.md`；原文保留为 README.upstream.markdown。package.json 在暂存目录修改，其他文件由锁定的 npm 基线提供。上面 9 个文件是全部分发清单；本配方根 README 不入包。

## 配方与验证

- `build.sh` / `electron-oh/tools/build.py`：锁定下载、校验、安全展开和确定性打包，生成 candidate.tgz / manifest.json。
- `publish.sh` / `electron-oh/tools/release.py`：默认禁发；验证当前 checkout、同一候选、完整归档证据及 CI 身份；发布后回下载与标签验收。
- `electron-oh/tools/release_channel.py` 与 `channel-override.json`：本地和 CI 共用的通道门禁。
- `electron-oh/inputs.lock.json`、`package-inventory.json`：原包、候选及每个文件的准确哈希。
- `electron-oh/tests/`：12 项功能断言及发行门禁回归；全部不入包。
- `electron-oh/release-evidence.json`：精简五目标设备证据和可下载归档；不入包。

构建交接目录不是 npm 包；发布对象仅为冻结 candidate.tgz。Electron 引擎、独立 Node、SDK、完整 demo 与 HAP 均不进入 npm 或本 port。宿主兼容 CI 使用准确 Node 18.15.0 / 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0；设备证据由已归档的真机执行提供，不称为实时设备 CI。

依赖安装使用普通 npm install；包没有运行依赖。测试安装锁属于验证载体，不是新增库依赖。设备未运行完整 npm CLI 安装；实际载荷逐文件与冻结 tgz 核对。ESM 字节通过 data URL 执行，保持上游 bundler 入口语义，不声称原 `.js` 是 Node 原生 ESM 入口。

```sh
bash build.sh --output /tmp/console-build
python3 electron-oh/tools/release.py host --bundle /tmp/console-build
python3 electron-oh/tests/release-contract.py
```

参见 [配方说明](electron-oh/README.md)、[仓库发行说明](../../../docs/RELEASING.md) 和 [本库 CI](../../../.github/workflows/console-electron-oh.yml)。
