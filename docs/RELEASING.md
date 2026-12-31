# 构建与自动发布

Electron OH 专用 npm 标签统一为 `beta`，原先维护 `latest` 和 `electron-oh` 的流程改为维护 `latest` 和 `beta`。默认自动发布不得创建 `electron-oh` dist-tag；明确的单库用户覆盖须带可审查通道记录（本次 console 例外见下文）。已有旧标签仅在指向当前已校验候选时迁移并删除。冻结 tgz 中历史 publishConfig.tag 与版本号的 electron-oh 后缀保持原字节，原先使用旧标签的发布入口显式改为 `--tag beta`，避免重新打包已发布版本。

本仓库发布 scope 为 **@ohos-ports-electron**。当前自动发行接入 vscode-deviceid 和下文的 onnxruntime-node 独立流程；继承的其他上游 ports 保留为构建检查，不自动向任何 scope 发布。将它们迁入新 scope 前还需各自的 Electron 验证、包名/依赖审查和 npm Trusted Publisher 配置。

## conf

`conf-electron-oh.yml` builds the locked pure-JavaScript candidate once,
checks the archived five-target device reports and runs the conf API suite
for their exact Node versions. The 18.15.0 role uses upstream host Electron
25.3.2 RUN_AS_NODE for its newer V8; standalone Node 18 is unsupported. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/conf/16.0.0/README.md).

## 两阶段与触发条件

1. PR 中或本地做适配：更新准确基线上的补丁、输入锁、构建脚本和精简验证证据。完整 demo/报告放单库仓库；不提交运行时缓存、私钥、签名 profile 或 HAP。
2. `.github/workflows/npm-publish.yml` 先构建一次，再由 Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0 作业安装同一 tgz 并验证。构建产物通过 Actions artifact 交接，发布作业重新核验哈希与仓库配方。
3. 只有本仓库 **push 到 refs/heads/main**，构建和全部兼容检查通过后，进入 `npm-publish` environment，执行直接 `npm publish --tag latest --provenance`。合入 PR 属于 main 的 push；PR、其他分支、Fork 和手动 workflow_dispatch 都不能发布。
4. 发布脚本再检查事件、仓库、分支、工作流路径和 checkout SHA；默认本地包装器不开启发布。没有 NPM_TOKEN，使用 GitHub-hosted runner 的短时 OIDC 身份。
5. 同版本同字节已在 registry 中时跳过上传；不同字节拒绝覆盖；除 404 外的 registry 错误一律失败。新版本发布后读取 registry 核对 integrity。

`latest` 是本自动流程唯一更新的通道，保证默认 npm install 获取新版本；历史 `electron-oh` 标签不自动维护。版本号仍使用 `0.1.5-electron-oh.N`。npm 包内的 publishConfig 保留历史 electron-oh 默认值，自动流程显式 CLI `--tag latest` 覆盖它，避免为仅调整发布策略而改变已验证的 tgz。

## 一次性配置

GitHub：创建 environment `npm-publish`，deployment branch policy 仅允许 `main`，不设置 required reviewers（否则每次发布需人工批准）。workflow 发布 job 单独授予 `id-token: write`、`contents: read`，构建及 PR job 仅只读权限。建议另外启用 main 分支保护和必需的 CI 检查。

npm 包 Settings → Trusted publishers：

| 字段 | 值 |
| --- | --- |
| Provider | GitHub Actions |
| Organization/user | ohos-ports-electron |
| Repository | ohos-ports-electron |
| Workflow filename | npm-publish.yml |
| Environment | npm-publish |
| Allowed action | npm publish（直接发布，而非仅 stage publish） |

也可使用支持 Trusted Publishing 的 npm CLI：

```sh
npm trust github @ohos-ports-electron/vscode-deviceid \
  --repository ohos-ports-electron/ohos-ports-electron \
  --file npm-publish.yml --environment npm-publish --allow-publish --yes
```

此项是 npm 账号权限配置，普通代码提交本身无法创建；包维护者需完成 npm 二次认证。不要把本机 token 搬入 GitHub。参考 [npm 官方 Trusted Publishing 文档](https://docs.npmjs.com/trusted-publishers/)。
使用锁定的 Node 24.13.0 / npm 11.21.0；不要在 Harmony 容器或 self-hosted runner 中假设支持该 OIDC 身份。

首次合入 `.1` 时，若复现已发布字节，输出 already-published 是正常结果，不生成新的来源证明。首次真实的新版本上传才能验证端到端 OIDC 权限。npm 当前要求新 Trusted Publisher 配置在两天内完成首次发布；若超期需重新配置，因此应在已准备好新修订号和设备证据、临近合入时启用。不能以 PR 通过或跳过旧版本代替“自动上传已验证”。

## 发布新修订

更新该 port 的 0002 分发补丁版本、inputs.lock.json 的版本及补丁 SHA256；重新构建并验证真实 Node / Electron 环境。把对应候选 SHA256 和精简设备报告更新到 release-evidence.json，并更新测试依赖锁中的版本/integrity。不同版本或不同候选不得套用旧报告。

提交 PR → CI 构建/兼容检查 → 审查合入 main → CI OIDC 自动发布 latest → registry integrity 验证。发布失败可重跑同一个 main 提交，已有同字节版本会幂等跳过；不需要离线打包上传。变更分发文件或 npm pack 字节时必须递增版本。

## onnxruntime-node 的独立原生流程

`ports/onnxruntime-node/1.27.0` 使用独立工作流 `onnxruntime-node-electron-oh.yml`，不改变 vscode-deviceid 的 npm-publish.yml。候选为 `@ohos-ports-electron/onnxruntime-node@1.27.0-electron-oh.1`；environment 为 `npm-publish`，通道为 `latest`。

PR 运行托管静态/信任边界、同包构建和五版本宿主兼容检查，不接触发布 Secret。main push 或 main 手动运行也在 Ubuntu 24.04 托管机下载 `ONNXRUNTIME_NATIVE_URL`，用 native-artifact.lock.json 校验归档和三个成员，再组合锁定基线生成同一 tgz；不需要自建 runner，不在 CI 重编原生库。构建一次后交接给 Node **18.15.0 / 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0** 宿主矩阵。手动运行仅构建验证；发布仅允许可信 main push，等待全部兼容作业与 release ready。

功能证据覆盖 Electron-OH **25、34、37、40、独立 Node**。独立 Node 官方归档来源和设备 npm CLI 补充结果见精简证据。完整证据及冻结原生归档已 HTTPS 托管并回下载校验，实际 URL/SHA256 已绑定。首次 bootstrap CI 上传已于 2026-10-28 完成，latest 为 `1.27.0-electron-oh.1`，公开 registry 的 integrity、回下载 tgz 及全部 72 文件与设备冻结候选相符。PR/main 的五版本宿主矩阵均已实际运行，每版本 20/20；无 fresh device CI，不能把 Linux 宿主矩阵当作设备重测。首次 Token 上传与后续 OIDC 授权验证分开记录。

### 首次 CI 自动发包

若 npm 包确实尚未创建，可使用一次性 bootstrap 模式。拥有 scope 创建/发布权限的维护者在 npm 网站创建短期 Granular Access Token，允许目标 scope/package 的 Read and write，并启用 Bypass 2FA；只添加组织管理权限不足以发布包。将 Token 存入 GitHub **npm-publish environment Secret `NPM_BOOTSTRAP_TOKEN`**，将仓库变量 **`ONNXRUNTIME_PUBLISH_MODE=bootstrap`**。不在聊天、源码或制品里传 Token。

核对证据归档与原生归档在线可下载，填写证据 URL/SHA，仓库变量 **`ONNXRUNTIME_NATIVE_URL`** 指向锁定原生归档。完成本地门禁和审查后，由 main 的可信 push 触发 build → 五版本 compatibility → publish。发布脚本再次认证查询包不存在；若包已存在则 bootstrap 拒绝。同版本同 integrity 已发布会幂等跳过，不能用跳过上传证明认证已验证。

首发成功后核对 registry integrity 和 latest，删除 `NPM_BOOTSTRAP_TOKEN`，将 `ONNXRUNTIME_PUBLISH_MODE` 改回 `oidc`。Token 首发和后续 OIDC 是两种独立认证；Token 不能代替后续 Trusted Publisher 的实际上传验证。

### 后续 OIDC

本包 Trusted Publisher 单独配置：owner **ohos-ports-electron**、repository **ohos-ports-electron**、workflow filename **onnxruntime-node-electron-oh.yml**、environment **npm-publish**，显式允许 direct `npm publish`。已有 vscode-deviceid 授权不会自动授权本包。该包已存在后，由包维护者完成账户 2FA：

```sh
npm trust github @ohos-ports-electron/onnxruntime-node \
  --repository ohos-ports-electron/ohos-ports-electron \
  --file onnxruntime-node-electron-oh.yml --environment npm-publish --allow-publish
```

按 [npm Trusted Publishing 文档](https://docs.npmjs.com/trusted-publishers/)，使用 GitHub 托管 runner，Node >=22.14.0 / npm >=11.5.1；`npm trust` 命令要求 npm >=11.15.0。本流程固定 Node 24.13.0 / npm 11.21.0。新配置应在两天内完成首次真实发布，临近下一个已验证新修订才创建；PR 静态检查或跳过旧版本不能证明 OIDC 上传成功。首发 Token 官方依据：[创建 Token](https://docs.npmjs.com/creating-and-viewing-access-tokens/)、[CI 中使用 Token](https://docs.npmjs.com/using-private-packages-in-a-ci-cd-workflow/)。

线上核查已确认 `npm-publish` environment 存在且部署分支为 main，维护者已配置首发 Secret 并完成首次上传；Token 不进入 Git。后续新修订仍需本包独立的 Trusted Publisher 授权及首次 OIDC 真实上传验收；同版本跳过不能代替这项验证。线上执行状态以对应 PR/Actions 和 registry 验收为准。详见 [ONNX 配方 README](../ports/onnxruntime-node/1.27.0/README.md) 与 [构建步骤](../ports/onnxruntime-node/1.27.0/electron-oh/README.md)。

## napi-rs-canvas 的独立流程

`ports/napi-rs-canvas/1.0.2` 使用独立的 `napi-rs-canvas-electron-oh-checks.yml` 和 `napi-rs-canvas-electron-oh.yml`。legacy ci.yml 排除此库，保留其他库路由。目标候选为 `@ohos-ports-electron/napi-rs-canvas@1.0.2-electron-oh.5`，发布身份为 main / npm-publish / latest。

Node 和 Electron addon 均从锁定 Canvas 1.0.2、Skia、Cargo 和项目 C shim 源码重建。已修复 drawImage 参数作用域、OHOS 系统字体和 Lottie recorder；176 份依赖通知材料随包分发。准确编译与包文件哈希见配方输入锁和 native receipt。

同一候选在独立 Node 24.13.0 及 Electron-OH 25/34/37/40 上各完成两次 65/65，包含主线程、Worker 与正常退出。37/40 仍以 hash-guarded 项目引擎修复为前提。设备证据是锁定的归档结果；CI 不声称执行 fresh device 测试，也不声称 API 穷举、网络/JIT/WASM 或资源压力验收。

main push 或 main 手动构建从 `NAPI_RS_CANVAS_NATIVE_URL` 获取逐成员锁定的 native，在托管 Ubuntu 上用 Node 24.20.0 / npm 11.19.0 组合一次相同 tgz。构建交接绑定当前 checkout SHA 和配方文件清单，并重新下载、检查完整设备证据归档。随后 Node 18.15.0 / 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0 普通安装、检查每个包文件并执行真实 JS geometry 与模拟 loader 路由。Node 18 使用 npm 9.5.0。

发布 job 只允许 main push、全部检查通过、源码/设备验收 ready，且变量 `NAPI_RS_CANVAS_PUBLISH_MODE=oidc`。脚本还检查仓库、workflow、environment、checkout SHA、冻结 artifact 与当前配方；上传已验证的同一 tgz，不重新 pack。发布机固定 Node 24.13.0 / npm 11.21.0，使用 GitHub-hosted runner 和最小 OIDC 权限。

npm Trusted Publisher 必须属于本包：owner/repo `ohos-ports-electron/ohos-ports-electron`，workflow `napi-rs-canvas-electron-oh.yml`，environment `npm-publish`，明确允许 direct publish。其他包的授权不能复用。首次发布使用独立 bootstrap staging 版本创建公开包身份，再配置本包的 Trusted Publisher；不预占正式候选的版本号。账号配置未完成时保持 publish mode disabled；建立授权后按 [npm 官方要求](https://docs.npmjs.com/trusted-publishers/) 在有效期内完成首次成功发布。

environment 限 main 分支；native 和脱敏设备证据使用固定 GitHub Release 资产 URL。PR 同样从公开锁定归档重建相同 tgz、验证设备证据并运行五版本宿主矩阵，不接触发布凭据。正式上传仅由可信 main push 执行 OIDC，并回读 registry 校验 integrity。生产发布成功后清理独立 bootstrap stage，不批准它成为正式版本。

文件职责、准确包清单和可复现命令见 [配方 README](../ports/napi-rs-canvas/1.0.2/README.md) 与 [构建说明](../ports/napi-rs-canvas/1.0.2/electron-oh/README.md)。完整 demo、HAP、签名材料和原始日志留在单库工程，不能纳入 ports 提交。

## fs-extra

`fs-extra-electron-oh.yml` builds the locked pure-JavaScript candidate once,
checks the archived five-target device reports and runs the filesystem suite
on the exact Node versions recorded by those targets. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/fs-extra/11.4.1/README.md).

## tar

`tar-electron-oh.yml` builds the locked pure-JavaScript candidate once,
checks the archived five-target device reports and runs the filesystem suite
on the exact Node versions recorded by those targets. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/tar/7.5.22/README.md).

## 7zip-bin

`7zip-bin-electron-oh.yml` builds the locked candidate once (baseline
`@ohos-ports/7zip-bin@5.2.0-beta.0` plus the single `ohos` platform-routing
patch 0001), checks the archived four-target device reports and runs the 7zip-bin
suite on the exact Node versions recorded by those targets. Host CI does not run
a fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/7zip-bin/5.2.0/README.md).

## vscode-oniguruma

`vscode-oniguruma-electron-oh.yml` builds the locked WASM and asm.js candidate once,
checks the archived five-target device reports and runs the regex suite
on the exact Node versions recorded by those targets. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/vscode-oniguruma/2.0.1/README.md).

## vuex-electron

`vuex-electron-electron-oh.yml` builds the locked pure-JavaScript electron-only candidate
once, checks the archived three-target device reports (electron34/37/40; node role is
electron-only not-applicable and electron25 is excluded), and runs the host identity/hash
contract on the exact Node versions recorded by those targets. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/vuex-electron/1.0.3/README.md).

## electron-context-menu

`electron-context-menu-electron-oh.yml` builds the locked pure-JavaScript electron-only ESM candidate
once, checks the archived three-target device reports (electron34/37/40; node role is
electron-only not-applicable and electron25 is not in the default matrix), and runs the host identity/hash
contract on the exact Node versions recorded by those targets (20.18.1 / 22.17.0 / 24.11.1). Host CI does not
run a fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same frozen tgz, npm OIDC,
and verifies both `latest` and `beta`. Configure the package trusted publisher for this exact workflow
with direct publish and independent dist-tag permissions. See [the port](../ports/electron-context-menu/5.1.0/README.md).

## axios

`axios-electron-oh.yml` builds the locked pure-JavaScript candidate once,
checks the archived five-target device reports and runs the axios API suite
on the exact Node versions recorded by those targets. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/axios/1.21.0/README.md).

Axios uses the same beta channel as the other ports. A matching legacy
`electron-oh` tag is removed after beta is written. The existing npm tgz,
version suffix and historical pack metadata remain byte-identical.

## vscode-ripgrep

`vscode-ripgrep-electron-oh.yml` reconstructs the locked @vscode/ripgrep 1.18.0
wrapper plus matching unchanged upstream static arm64 musl binary, binds one
frozen tgz and checks the archived five-target two-cold-start device evidence.
Each candidate start has 24 real rgPath/search/Worker assertions. Original
OHOS platform loading fails; its dependent searches are recorded as not-run.
CI separately runs host native search/Worker and explicitly simulated routing
on the five actual Node versions; it has no fresh device runner.

Only a trusted main push may upload the same frozen candidate via GitHub-hosted
OIDC in npm-publish. The package-specific trusted publisher must name this exact
workflow and independently allow direct publish and dist-tag maintenance.
Both latest and beta are verified even when same-byte upload is skipped.
First account/package creation and later OIDC validation are separate facts.
The official prebuilt release label v15.0.1 contains core ripgrep 15.0.0; the
binary's actual version and MIT provenance are preserved in the recipe.
See [the port](../ports/vscode-ripgrep/1.18.0/README.md).

## prebuild-install

`prebuild-install-electron-oh.yml` builds the locked pure-JavaScript candidate once,
checks the archived four-target device reports and runs the host-safe prebuild-install
suite on the exact Node versions recorded by those targets (20.18.1 / 22.17.0 /
24.11.1 / 24.13.0). Host CI does not run a fresh HarmonyOS device job. Main push
publication uses `npm-publish`, the same frozen tgz, npm OIDC, and verifies both
`latest` and `beta`. Configure the package trusted publisher for this exact workflow
with direct publish and independent dist-tag permissions. See [the port](../ports/prebuild-install/7.1.3/README.md).

## open

`open-electron-oh.yml` builds `@ohos-ports-electron/open@11.0.4-electron-oh.0` once from the locked registry baseline, validates its exact 12-file inventory and recorded five-target/two-cold-start evidence, then runs 36 host protocol model regressions on the device-observed Node versions. Host CI is not fresh HarmonyOS execution. Node 18.15 uses Electron 25.3.2 RUN_AS_NODE for its newer V8. The consuming HAP integrates the supplied Ability bridge and optional signed private HNP launcher; arbitrary app-process-exit waiting and browser privacy mode are explicitly outside support.

Only trusted main pushes enter npm-publish. Configure the exact package's Trusted Publisher for repository ohos-ports-electron/ohos-ports-electron, workflow open-electron-oh.yml, environment npm-publish, with both direct publish and independent dist-tag management permissions. Hosted Node 24.20.0 / npm 12.2.1 publish the same frozen tgz with --tag beta and verify latest/beta; no legacy electron-oh tag is added or updated. The initial npm staging placeholder may be advanced to this formal release; newer release tags are never rolled back. PR/fork/manual builds cannot upload. [Port and reproduction](../ports/open/11.0.4/README.md).


## node-machine-id

`node-machine-id-electron-oh.yml` builds `@ohos-ports-electron/node-machine-id@1.1.12-electron-oh.0` once from the locked published baseline, checks its 16-file inventory and recorded five-target/two-cold-start device evidence, and runs 13 host filesystem/crypto regressions on the actual observed Node versions. Host platform/error injection is labeled and is not fresh device execution. The fallback ID is scoped to application installation storage, with atomic persistence and explicit errors for invalid/unwritable caches.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository ohos-ports-electron/ohos-ports-electron, workflow node-machine-id-electron-oh.yml and environment npm-publish, with independent direct publish and dist-tag permissions. Hosted Node 24.20.0 / npm 12.2.1 uploads the same frozen tgz using beta, authenticates latest/beta writes and verifies public bytes. Existing newer tags are never rolled back. PR/fork/manual builds cannot publish. The successful release workflow refreshes Pages. [Port and reproduction](../ports/node-machine-id/1.1.12/README.md).

## jimp

`jimp-electron-oh.yml` builds `@ohos-ports-electron/jimp@1.6.1-electron-oh.0` once from the locked published baseline (pure-JS, zero functional patch; only npm identity/repository metadata and README are rewritten), checks its 32-file inventory and recorded four-target/two-cold-start device evidence (independent Node 24.13.0 plus Electron-OH 34.8.6/37.2.0/40.0.1, 45-case roster each), and runs an 11-assertion host regression on the actual observed Node versions. Host CI replays the candidate through npm install; it is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository ohos-ports-electron/ohos-ports-electron, workflow jimp-electron-oh.yml and environment npm-publish, with independent direct publish and dist-tag permissions. Hosted Node 24.20.0 / npm 12.2.1 uploads the same frozen tgz using beta, authenticates latest/beta writes and verifies public bytes. Existing newer tags are never rolled back. PR/fork/manual builds cannot publish. The successful release workflow refreshes Pages. [Port and reproduction](../ports/jimp/1.6.1/README.md).

## rxjs

`rxjs-electron-oh.yml` builds the locked pure-JavaScript candidate once,
checks the archived five-target device reports and runs the rxjs API suite
on the exact Node versions recorded by those targets. Host CI does not run a
fresh HarmonyOS device job. Main push publication uses `npm-publish`, the same
frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure the
package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. See [the port](../ports/rxjs/7.8.2/README.md).

## typeorm

`typeorm-electron-oh.yml` builds the locked pure-JavaScript candidate once
(zero patches; only npm identity/repository metadata and README are rewritten),
checks the archived three-target device reports and runs the typeorm host suite
on the engines' Node versions (22.17.0 / 24.11.1 / 24.13.0). Host CI does not
run a fresh HarmonyOS device job. Main push publication uses `npm-publish`,
the same frozen tgz, npm OIDC, and verifies both `latest` and `beta`. Configure
the package trusted publisher for this exact workflow with direct publish and
independent dist-tag permissions. electron34 is intentionally outside the
verified matrix: typeorm 1.1.2 requires Node ^20.19.0 (the require(esm)
backport) while Electron 34 bundles Node 20.18.x, so its ESM-only runtime
dependencies cannot load on that engine family. See
[the port](../ports/typeorm/1.1.2/README.md).

## console 0.7.2 通道例外

本次用户明确要求 latest 和 electron-oh，已记录在 [channel-override.json](../ports/console/0.7.2/electron-oh/channel-override.json)。该例外仅适用于 @ohos-ports-electron/console@0.7.2-electron-oh.0；所有本地/CI 上传、标签写入和验收共用 release_channel.py。独立 workflow 为 console-electron-oh.yml，environment 为 npm-publish，发布条件为主仓 main push。Trusted Publisher 需 direct publish 和独立 dist-tag 权限。

该工作流构建一次，5 个准确宿主 Node 版本运行同一 tgz，核对归档的 5 目标双冷启动真机证据。未配置 fresh device runner；网站按已注册成功发布事件刷新 npm 数据，展示 latest 固定版本、4 个 Electron 主版本以及主进程标记，electron-oh 标签同时保留在公开数据中。

## native-keymap 3.4.0 独立流程

`native-keymap-electron-oh.yml` 构建锁定基线 `native-keymap@3.4.0` + 三份补丁 + 锁定原生归档
（`native-keymap-native-3.4.0-electron-oh.0.tar.gz`，sha256 `a73f8619c0fe19bc1f2b7d89b37e781a8d17f8e4dd551ed8b1156b0b143aa885`），产出
`@ohos-ports-electron/native-keymap@3.4.0-electron-oh.0`；同一冻结 tgz 在独立 Node 24.13.0 与
Electron-OH 34.8.6 / 37.2.0 / 40.0.1 上各两次冷启动（10/10，主线程 + Worker 线程）。宿主 CI 在四个
设备的实际 Node 版本（20.18.1 / 22.17.0 / 24.11.1 / 24.13.0）普通安装同一 tgz 并做身份回归；CI 不做
fresh device 执行。只有可信 main push 进入 `npm-publish` environment，使用 npm OIDC 上传同一冻结
tgz（`--tag beta`），并核验 `latest` 与 `beta`。该包需单独配置 Trusted Publisher（owner/repo
`ohos-ports-electron/ohos-ports-electron`，workflow `native-keymap-electron-oh.yml`，environment
`npm-publish`，direct publish + 独立 dist-tag 权限）。设备验证中未打补丁的基线为 3/10（源码分发
N-API 插件在设备上无法 node-gyp 构建）。完整证据见 [port](../ports/native-keymap/3.4.0/README.md)
与单库工程 `E:\jsAdaptPublish\native-keymap-3.4.0\`。

## electron-builder

`electron-builder-electron-oh.yml` builds `@ohos-ports-electron/electron-builder@27.0.0-alpha.15-electron-oh.0`
once from the locked upstream tarball plus the 211-package registry closure of
`electron-oh/closure.lock.json` and the B-01 platform-mapping patch on `app-builder-lib`, then verifies the
frozen bytes, the bound recipe hashes and the device evidence archive. Host compatibility installs the same tgz on
Node 22.17.0 / 24.11.1 / 24.13.0 and runs 14 host cases; host CI is not fresh device execution. Main push
publication uses `npm-publish`, the same frozen tgz, npm OIDC with `--tag beta`, and verifies both `latest`
and `beta`. Configure the package Trusted Publisher for this exact workflow with direct publish and independent
dist-tag permissions.

The required device matrix is the standalone DevNode-OH node 24.13.0 (16/16 x2) plus Electron-OH 37.2.0 and
40.0.1 (8/8 x2 each). Electron-OH 34.8.6 is intentionally outside the matrix: electron-builder v27 is pure ESM and
requires Node >= 22.12.0 while Electron-OH 34 embeds Node 20.18.1, which fails identically on the unpatched
baseline (3/8 x2) - the same engines boundary as typeorm 1.1.2. The first publication of the package needs the
maintainer's browser-authenticated upload; later runs use OIDC. See
[the port](../ports/electron-builder/27.0.0-alpha.15/README.md).

## FFmpeg installer

[ffmpeg/1.1.0](../ports/ffmpeg/1.1.0/README.md) is an explicit single-package channel exception: maintain `latest` and `electron-oh`, as recorded in its channel-override.json. The `ffmpeg-electron-oh.yml` workflow replays a hash-locked native archive, validates archived standalone Node and Electron-OH 34/37/40 device evidence, then runs real host FFmpeg regressions under the measured Node versions. Host jobs do not perform fresh device tests. The publish job is restricted to this repository's main push and `npm-publish` environment. Configure npm Trusted Publishing for this workflow with direct publish and independent dist-tag permissions before new OIDC releases. This release also permits the user's existing local npm authentication; that path does not validate OIDC upload authority. Same-byte existing versions are verified and never uploaded again.


## react-avatar

`react-avatar-electron-oh.yml` builds `@ohos-ports-electron/react-avatar@1.3.4-electron-oh.0` once from the locked upstream tarball (pure-JS, zero functional patch; only npm identity/repository metadata and README are rewritten), then replays the 17-file inventory and runs the host Avatar suite on the measured Node versions. The archived device evidence must cover standalone OpenHarmony Node 24.13.0 and Electron-OH 34/37/40, two cold starts each, bound to the same candidate. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository ohos-ports-electron/ohos-ports-electron, workflow react-avatar-electron-oh.yml and environment npm-publish, with independent direct publish and dist-tag permissions. Hosted Node 24.20.0 / npm 12.2.1 uploads the same frozen tgz using beta, authenticates latest/beta writes and verifies public bytes. Until the four-target device evidence exists, `release-evidence.json` stays blocked and the build job fails closed. Existing newer tags are never rolled back. PR/fork/manual builds cannot publish. See [the port](../ports/react-avatar/1.3.4/README.md).

## xlsx

`xlsx-electron-oh.yml` builds `@ohos-ports-electron/xlsx@0.20.3-electron-oh.0` once from the locked published `@e965/xlsx@0.20.3` npm tarball (pure-JS SheetJS, zero functional patch; only package.json identity/repository metadata and openharmony note are rewritten, with upstream dev scripts/devDependencies removed). It verifies the exact 26-file inventory and four-target/two-cold-start device evidence (standalone DevNode-OH Node 24.13.0 14/14 x2; Electron-OH 34.8.6 / 37.2.0 / 40.0.1 15/15 x2 each, CASE-15 DOM import in the real renderer), and runs a host SheetJS regression on the observed Node versions 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository ohos-ports-electron/ohos-ports-electron, workflow xlsx-electron-oh.yml and environment npm-publish, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz bytes and the latest/beta tags and the website beta_version. The successful release workflow refreshes Pages. See [the port](../ports/xlsx/0.20.3/README.md).

## design

`design-electron-oh.yml` builds `@ohos-ports-electron/design@0.25.2-electron-oh.0` once from the locked published `@univerjs/design@0.25.2` npm tarball (pure-JS React design system, zero functional patch; only package.json identity/repository metadata and README are rewritten), asserts the exact 206-file inventory and four-target/two-cold-start device evidence (standalone DevNode-OH Node 24.13.0 3/3 x2; Electron-OH 34.8.6 / 37.2.0 / 40.0.1 8/8 x2 each, CASE-01..05 DOM in the real renderer and CASE-06..08 API/locale/SSR in Node/main), and runs a host smoke on the observed Node versions 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `design-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs upload or verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/design/0.25.2/README.md).

## engine-formula

`engine-formula-electron-oh.yml` builds `@ohos-ports-electron/engine-formula@0.25.2-electron-oh.0` once from the locked published `@univerjs/engine-formula@0.25.2` npm tarball (pure-JS formula engine, 644 files; package identity and mandatory internal self-import/plugin packageName rewrites, engine logic and function implementations unchanged), asserts the exact 644-file inventory and four-target/two-cold-start device evidence (standalone DevNode-OH Node 24.13.0 6/6 x2; Electron-OH 34.8.6 / 37.2.0 / 40.0.1 6/6 x2 each, 92 checkpoints), and runs a host smoke on the observed Node versions 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `engine-formula-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs upload or verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/engine-formula/0.25.2/README.md).

## gsof-system-token

`gsof-system-token-electron-oh.yml` builds `@ohos-ports-electron/gsof-system-token@0.2.6-electron-oh.0` once from the locked published `gsof-system-token@0.2.6` npm tarball (pure-JS system token helper, 12 files; package metadata and README only, all lib/src/test/tsconfig bytes including CRLF unchanged), asserts the exact 12-file inventory and four-target/two-cold-start device evidence (standalone DevNode-OH Node 24.13.0 6/6 x2; Electron-OH 34.8.6 / 37.2.0 / 40.0.1 main-process 6/6 x2 each), and runs a host smoke on the observed Node versions 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `gsof-system-token-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs upload or verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/gsof-system-token/0.2.6/README.md).

## lodash

`lodash-electron-oh.yml` builds `@ohos-ports-electron/lodash@4.18.1-electron-oh.0` once from the locked published `lodash@4.18.1` npm tarball (1051 files; Zero-patch pure-runtime port. Upstream files ship unchanged; only npm identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differ.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 31/31 x2、electron34 31/31 x2、electron37 31/31 x2、electron40 31/31 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `lodash-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/lodash/4.18.1/README.md).

## qrcode

`qrcode-electron-oh.yml` builds `@ohos-ports-electron/qrcode@1.5.4-electron-oh.0` once from the locked published `qrcode@1.5.4` npm tarball (41 files; Zero-patch pure-runtime port. Upstream files (lib, helper, bin/qrcode) ship unchanged; only npm identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differ. The runtime dependencies dijkstrajs, pngjs and yargs stay regular npm dependencies installed from the registry.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 10/10 x2、electron34 10/10 x2、electron37 10/10 x2、electron40 10/10 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `qrcode-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/qrcode/1.5.4/README.md).

## grunt-compare-size

`grunt-compare-size-electron-oh.yml` builds `@ohos-ports-electron/grunt-compare-size@0.4.2-electron-oh.0` once from the locked published `grunt-compare-size@0.4.2` npm tarball (10 files; Zero-patch pure-runtime port. Upstream files ship unchanged; only npm identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differ. `lodash` stays a regular npm dependency installed from the registry and `grunt` (>=0.4.0) stays a peer dependency supplied by the consuming project; neither is vendored into the candidate.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 10/10 x2、electron34 10/10 x2、electron37 10/10 x2、electron40 10/10 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `grunt-compare-size-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/grunt-compare-size/0.4.2/README.md).

## grunt-eslint

`grunt-eslint-electron-oh.yml` builds `@ohos-ports-electron/grunt-eslint@27.0.0-electron-oh.0` once from the locked published `grunt-eslint@27.0.0` npm tarball (4 files; Pure-runtime port with one audited source change in `tasks/eslint.js`, the chalk ESM interop fix the reference adaptation proved (`0001-ohos-chalk-esm-interop`): chalk@6 is ESM-only and `require('chalk')` on OpenHarmony hosts returns the module namespace, so the task's `chalk.magenta(...)` call would throw. The port loads chalk lazily in that branch with a dynamic `import('chalk')` and uses its default export, which works on hosts without `require(esm)` (Node 20.18.1 embedded in Electron-OH 34) as well as on hosts where `require('chalk')` only yields the module namespace. All other files ship unchanged; only npm identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differ. `chalk` and `eslint` stay regular npm dependencies and `grunt` (>=1) a peer dependency installed from the registry; nothing is vendored.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 13/13 x2、electron34 13/13 x2、electron37 13/13 x2、electron40 13/13 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `grunt-eslint-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/grunt-eslint/27.0.0/README.md).

## core

`core-electron-oh.yml` builds `@ohos-ports-electron/core@0.25.2-electron-oh.0` once from the locked published `@univerjs/core@0.25.2` npm tarball (206 files; Pure-runtime port with the four audited DOM-boundary guards the reference adaptation proved, applied to the published bundles as literal rewrites (`0002-ohos-core-identity-runtime-guards.patch`): `ImageCacheMap.getImage` returns null when the host has no DOM `Image`; `Tools.getSystemType`/`getBrowserType`/`isTablet`/`isIPhone` return their Unknown/false results when `navigator` is missing and recognise OpenHarmony (platform or UA) and the ArkWeb browser before Chrome/Safari; `delayAnimationFrame` falls back to a 16 ms timer when `requestAnimationFrame` is missing; `codeToBlob` falls back from `window.URL` to the global `URL.createObjectURL` or an empty string. The same patch carries the mandatory identity rewrites: the facade entries import/require the package by its port name (Node package self-reference follows `package.json#name`), the inlined `Plugin.packageName` is the port name and the ten facade declaration files import from it; the inlined plugin `version` stays `0.25.2` because the plugin service compares it with sibling packages. Every other file is byte-identical; only package.json identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differs. The runtime dependencies (`@wendellhu/redi`, `async-lock`, `fast-diff`, `kdbush`, `lodash-es`, `nanoid`, `numfmt`, `ot-json1`, `rbush`, `@univerjs/protocol`, `@univerjs/themes`) and the `rxjs` (>=7.0.0) peer dependency stay regular npm dependencies installed from the registry; nothing is vendored.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 12/12 x2、electron34 12/12 x2、electron37 12/12 x2、electron40 12/12 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `core-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/core/0.25.2/README.md).

## sheets

`sheets-electron-oh.yml` builds `@ohos-ports-electron/sheets@0.25.2-electron-oh.0` once from the locked published `@univerjs/sheets@0.25.2` npm tarball (377 files; Pure-runtime port with the one audited source change the reference adaptation proved (`0001-ohos-get-url-host-guard`): `FWorkbook.getUrl()` returns an empty string when the host has no `location` global instead of throwing a ReferenceError; with a `location` it still returns `location.href`. It is applied to the published ESM, CommonJS and UMD facade builds as a literal rewrite together with the mandatory identity rewrites (`0002-ohos-sheets-identity-get-url-guard.patch`): the facade entries import/require the package by its port name (Node package self-reference follows `package.json#name`), the inlined `UniverSheetsPlugin.packageName` is the port name in the three index builds and the eleven facade declaration files import from it; the inlined plugin `version` stays `0.25.2` because the plugin service compares it with sibling packages. Every other file is byte-identical; only package.json identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differs. The runtime dependencies (`@univerjs/core`, `@univerjs/engine-formula`, `@univerjs/engine-render`, `@univerjs/protocol`, `@univerjs/rpc`, all 0.25.2) stay regular npm dependencies under their upstream names, exactly as upstream `@univerjs/sheets` declares them, and the `rxjs` (>=7.0.0) peer dependency is installed from the registry; nothing is vendored.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 10/10 x2、electron34 10/10 x2、electron37 10/10 x2、electron40 10/10 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `sheets-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/sheets/0.25.2/README.md).

## sentry-electron

`sentry-electron-electron-oh.yml` builds `@ohos-ports-electron/sentry-electron@8.5.0-electron-oh.0` once from the locked published `@sentry/electron@8.5.0` npm tarball (517 files; Electron-only port with the four audited OpenHarmony guards the reference adaptation proved, transcribed from its source patches onto the published CommonJS and ESM builds as literal rewrites (`0002` to `0005`, two files each): `getAppMemory` tolerates empty, partial or failing `app.getAppMetrics()` results; `setPreload` falls back to `getPreloads`/`setPreloads` when the session has no `registerPreloadScript`; the renderer event-loop-block integration merges the `enable-features` switch instead of overwriting it; `childProcessIntegration.setup` forwards the abnormal exit of `utilityProcess.fork` children through the same message and breadcrumb generation point. Each guard is a platform-gated branch that keeps the upstream expression for every other platform; the reference gates on `openharmony` only and the port widens the gate to `openharmony` or `ohos` because Electron-OH 40 reports `process.platform === "ohos"` while 34 and 37 report `openharmony`. The optional peer dependency `@sentry/node-native` (the SDK's only native component, a separate npm package that is not part of the published tarball) is neither vendored nor cross-compiled, exactly as in the reference: the `/native` entry stays exported and raises a module-not-found error for it. Every other file is byte-identical; only package.json identity/metadata (name, version, description, repository, homepage, bugs, openharmony note) differs.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (electron34 32/32 x2、electron37 32/32 x2、electron40 32/32 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `sentry-electron-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/sentry-electron/8.5.0/README.md).

## engine-render

`engine-render-electron-oh.yml` builds `@ohos-ports-electron/engine-render@0.25.2-electron-oh.0` once from the locked published `@univerjs/engine-render@0.25.2` npm tarball (388 files; Electron-only, zero-patch port: the reference adaptation proved that the library needs no source change on Electron-OH (its two patches only add the HarmonyOS build entry and align the publishConfig exports of the monorepo workspace, which the published tarball already carries), so every published file is kept byte-identical except `package.json` (identity/metadata) and the mandatory identity rewrite (`0002-ohos-engine-render-identity.patch`): the inlined `UniverRenderEnginePlugin.packageName` is the port name in the ESM, CommonJS and UMD builds; the inlined plugin `version` stays `0.25.2` because the plugin service compares it with sibling packages. Every public entry needs the browser DOM and Canvas 2D at construction (`document.createElement('canvas')`, `getContext('2d')`, `navigator`, `window.matchMedia`, `ResizeObserver`, `requestAnimationFrame`), so the library runs in the Electron-OH Chromium renderer process and has no standalone Node usage. The runtime dependencies (`@floating-ui/dom`, `@floating-ui/utils`, `cjk-regex`, `franc-min`, `opentype.js`, `@univerjs/core` 0.25.2) and the `rxjs` (>=7.0.0) peer dependency stay regular npm dependencies installed from the registry; nothing is vendored.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (electron34 6/6 x2、electron37 6/6 x2、electron40 6/6 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `engine-render-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/engine-render/0.25.2/README.md).

## ui

`ui-electron-oh.yml` builds `@ohos-ports-electron/ui@0.25.2-electron-oh.0` once from the locked published `@univerjs/ui@0.25.2` npm tarball (237 files; Electron-only, zero-patch port: the reference adaptation proved that the library needs no source change on Electron-OH (its only patch adds the HarmonyOS build entry and the type-declaration config of the monorepo workspace, which the published tarball already carries), so every published file is kept byte-identical except `package.json` (identity/metadata) and the mandatory identity rewrites (`0002-ohos-ui-identity.patch`): the facade entries import/require the package by its port name in the ESM, CommonJS and UMD builds (Node package self-reference follows `package.json#name`), the inlined `UniverUIPlugin.packageName` is the port name in the four index builds, and the five declaration files that import from or augment the package name it; the inlined plugin `version` stays `0.25.2` because the plugin service compares it with sibling packages. The library is the React-based DOM/UI layer of Univer (workbench bootstrap through `react-dom/client`, `window`/`document`/`ResizeObserver`/`requestAnimationFrame`/`navigator.clipboard`/Canvas 2D text measurement/IndexedDB in its controllers and services), so it runs in the Electron-OH Chromium renderer process and has no standalone Node usage. The runtime dependencies (`@univerjs/core`, `@univerjs/design`, `@univerjs/engine-render`, `@univerjs/icons`, `@wendellhu/redi`, `localforage`) keep their upstream names and stay regular npm dependencies installed from the registry; the `react`, `react-dom` and `rxjs` (>=7.0.0) peer dependencies are installed by npm; nothing is vendored.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (electron34 7/7 x2、electron37 7/7 x2、electron40 7/7 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `ui-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/ui/0.25.2/README.md).

## docs-ui

`docs-ui-electron-oh.yml` builds `@ohos-ports-electron/docs-ui@0.25.2-electron-oh.0` once from the locked published `@univerjs/docs-ui@0.25.2` npm tarball (252 files; Electron-only, zero-patch port: the reference adaptation proved that the library needs no source change on Electron-OH (its only patch adds the HarmonyOS build entry and the type-declaration config of the monorepo workspace, which serve a rebuild only, so nothing is transcribed onto the published build), so every published file is kept byte-identical except `package.json` (identity/metadata) and the mandatory identity rewrites (`0002-ohos-docs-ui-identity.patch`): the facade entries import/require the package by its port name in the ESM, CommonJS and UMD builds (Node package self-reference follows `package.json#name`) and the inlined `UniverDocsUIPlugin.packageName` is the port name in the four index builds; the inlined plugin `version` stays `0.25.2` because the plugin service compares it with sibling packages. The library is the React-based document editor UI layer of Univer (the entry imports the global stylesheet, the selection render service creates a hidden contentEditable input container and listens to DOM events, the rich-text editor is a React component, and the selection and clipboard rendering use HTMLCanvasElement), so it runs in the Electron-OH Chromium renderer process and has no standalone Node usage. The runtime dependencies (`@univerjs/core`, `@univerjs/docs`, `@univerjs/engine-render`, `@univerjs/ui`, `@univerjs/drawing`, `@univerjs/design`, `@univerjs/icons`) keep their upstream names and stay regular npm dependencies installed from the registry; the `react` and `rxjs` (>=7.0.0) peer dependencies are installed by npm; nothing is vendored.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (electron34 6/6 x2、electron37 6/6 x2、electron40 6/6 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `docs-ui-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/docs-ui/0.25.2/README.md).

## remote

`remote-electron-oh.yml` builds `@ohos-ports-electron/remote@2.1.4-electron-oh.0` once from the locked published `@electron/remote@2.1.4` npm tarball (28 files; Electron-only port with zero runtime patches: the reference adaptation workspace is the same source as the published 2.1.4 (reference commit 4c3d221 is two dependabot-only commits ahead of the v2.1.4 tag and its own tsc build output is byte-identical to the published files) and it needed no library change; its single source patch only adds a HarmonyOS build entry for the upstream `tsc` prepack build that the published tarball already is. The sendToFrame senderId tolerance it verified on Electron-OH 37.2.0 is upstream code (`hasSenderId` in the renderer message handler) and is kept unchanged. Every published file is byte-identical to upstream `@electron/remote@2.1.4`; only `package.json` (identity/metadata: name, version, description, repository, homepage, bugs, openharmony note) differs, and the literal messages that name `@electron/remote` are upstream text.), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (electron34 5/5 x2、electron37 5/5 x2、electron40 5/5 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `remote-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/remote/2.1.4/README.md).

## formdata-node

`formdata-node-electron-oh.yml` builds `@ohos-ports-electron/formdata-node@4.4.1-electron-oh.0` once from the locked published `formdata-node@4.4.1` npm tarball (45 files; pure-JS zero-patch port: every published file is byte-identical to upstream `formdata-node@4.4.1` except `package.json` identity/metadata; runtime dependencies `node-domexception@1.0.0` and `web-streams-polyfill@4.0.0-beta.3` stay regular npm dependencies installed from the registry), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 10/10 x2、electron34 10/10 x2、electron37 10/10 x2、electron40 10/10 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `formdata-node-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/formdata-node/4.4.1/README.md).

## cron

`cron-electron-oh.yml` builds `@ohos-ports-electron/cron@2.4.4-electron-oh.0` once from the locked published `cron@2.4.4` npm tarball (9 files; pure-JS zero-patch port: every published file is byte-identical to upstream `cron@2.4.4` except `package.json` identity/metadata; runtime dependencies `luxon@~3.3.0` and `@types/luxon@~3.3.0` stay regular npm dependencies installed from the registry), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 5/5 x2、electron34 5/5 x2、electron37 5/5 x2、electron40 5/5 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `cron-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/cron/2.4.4/README.md).

## auto-launch

`auto-launch-electron-oh.yml` builds `@ohos-ports-electron/auto-launch@5.0.6-electron-oh.0` once from the locked published `auto-launch@5.0.6` npm tarball (8 files; one functional patch `0001-ohos-platform-dispatch.patch` on the published compiled `dist/index.js`: OpenHarmony platform dispatch to the existing file-based desktop entry backend `AutoLaunchLinux`, plus `OHPT_APP_PATH` fallback for Electron/NW.js auto path detection; `dist/AutoLaunchLinux.js`, `dist/AutoLaunchMac.js`, `dist/AutoLaunchWindows.js`, `dist/fileBasedUtilities.js`, `LICENSE.md` and `README.md` are byte-identical to upstream and only `package.json` identity/metadata is rewritten; runtime dependencies `applescript@^1.0.0`, `mkdirp@^0.5.1`, `path-is-absolute@^1.0.0`, `untildify@^3.0.2` and `winreg@1.2.4` stay regular npm dependencies installed from the registry; on OpenHarmony the library manages `<HOME>/.config/autostart/<appName>.desktop` through its existing file-based backend, which is not an OS-level login-item or reboot autostart API), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 9/9 x2、electron34 9/9 x2、electron37 9/9 x2、electron40 9/9 x2; node-24 baseline 2/9 x2 fails with `Unsupported platform`, Electron-OH 34/37/40 baselines recorded not-run), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `auto-launch-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/auto-launch/5.0.6/README.md).

## base64-img

`base64-img-electron-oh.yml` builds `@ohos-ports-electron/base64-img@1.0.4-electron-oh.0` once from the locked published `base64-img@1.0.4` npm tarball (7 packed files; pure-JS zero-patch port: every published file is byte-identical to upstream `base64-img@1.0.4` except `package.json` identity/metadata, and the baseline `.npmignore` is not packed; runtime dependencies `ajax-request@^1.2.0` and `file-system@^2.1.0` stay regular npm dependencies installed from the registry and resolve to ajax-request 1.2.3, file-system 2.2.2, file-match 1.0.2 and utils-extend 1.0.8), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 9/9 x2、electron34 9/9 x2、electron37 9/9 x2、electron40 9/9 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `base64-img-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/base64-img/1.0.4/README.md).

## jsonwebtoken

`jsonwebtoken-electron-oh.yml` builds `@ohos-ports-electron/jsonwebtoken@9.0.2-electron-oh.0` once from the locked published `jsonwebtoken@9.0.2` npm tarball (15 packed files; pure-JS zero-patch port: every published file is byte-identical to upstream `jsonwebtoken@9.0.2` except `package.json` identity/metadata; runtime dependencies `jws@^3.2.2`, `lodash.includes@^4.3.0`, `lodash.isboolean@^3.0.3`, `lodash.isinteger@^4.0.4`, `lodash.isnumber@^3.0.3`, `lodash.isplainobject@^4.0.6`, `lodash.isstring@^4.0.1`, `lodash.once@^4.0.0`, `ms@^2.1.1` and `semver@^7.5.4` stay regular npm dependencies installed from the registry and resolve to jws 3.2.3, jwa 1.4.2, safe-buffer 5.2.1, buffer-equal-constant-time 1.0.1, ecdsa-sig-formatter 1.0.11, lodash.includes 4.3.0, lodash.isboolean 3.0.3, lodash.isinteger 4.0.4, lodash.isnumber 3.0.3, lodash.isplainobject 4.0.6, lodash.isstring 4.0.1, lodash.once 4.1.1, ms 2.1.3 and semver 7.8.6), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 6/6 x2、electron34 6/6 x2、electron37 6/6 x2、electron40 6/6 x2; 319 assertion checks per run), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `jsonwebtoken-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/jsonwebtoken/9.0.2/README.md).

## blocked-at

`blocked-at-electron-oh.yml` builds `@ohos-ports-electron/blocked-at@1.2.0-electron-oh.0` once from the locked published `blocked-at@1.2.0` npm tarball (16 packed files; pure-JS zero-patch port: every published file is byte-identical to upstream `blocked-at@1.2.0` except `package.json` identity/metadata; no runtime dependencies, only Node core `async_hooks`, `process.hrtime()`, `Error.captureStackTrace` and `process._rawDebug`), asserts the exact file inventory and the device evidence recorded in `release-evidence.json` (node-24 6/6 x2、electron34 6/6 x2、electron37 6/6 x2、electron40 6/6 x2), and runs a host smoke on Node 20.18.1 / 22.17.0 / 24.11.1 / 24.13.0. Host CI is not fresh device execution.

Only trusted main pushes enter npm-publish. The package-specific Trusted Publisher must name repository `ohos-ports-electron/ohos-ports-electron`, workflow `blocked-at-electron-oh.yml` and environment `npm-publish`, with direct publish and independent dist-tag permissions. The first release is a maintainer-authenticated manual npm publish (beta plus latest); later CI runs verify the same frozen tgz and check `latest`/`beta` plus the website `beta_version`. The successful release workflow refreshes Pages. See [the port](../ports/blocked-at/1.2.0/README.md).
