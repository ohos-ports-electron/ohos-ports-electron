# console 发行配方

原包来自 npm console@0.7.2，适配参考与 CJS/ESM/许可证逐字节一致。本配方保留原包全部 UMD 文件。运行代码零补丁；不建立空补丁目录。

真实设备：OpenHarmony-7.0.0.105 / arm64；两个独立 PID 冷启动分别验证基线及候选，每次 12/12。

| 角色 | 实测引擎 | 内置/独立 Node |
|---|---|---|
| node | 独立 Node | 24.13.0 |
| electron25 | 25.3.2 (官方 20250306.1) | 18.15.0 |
| electron34 | v34.8.6-release | 20.18.1 |
| electron37 | 37.2.0 | 22.17.0 |
| electron40 | v40.0.1-release | 24.11.1 |

独立 Node 使用本地参考提供的运行时与 syscall fallback，`--jitless`；本库不依赖 JIT/WASM。34/37/40 框架使用 SDK22 兼容处理，保留可选 API23 的运行时能力检查。25 使用对应官方历史框架和引擎，未套用 37 引擎；本机普通启动通过。

发布采用 user-authorized electron-oh 覆盖策略，维护 latest 与 electron-oh。工作流只允许主仓 main push，environment npm-publish；首次发包/配置 Trusted Publisher 可能需要本人 npm 认证。新上传与 already-published 分支均核对同字节和标签。
