# Changelog

本文件记录 `@dan-ai-studio/dshopencodego` 插件的所有重要变更。

## [0.7.2] - 2026-12-28

### 🔧 兼容性

- **DSH 兼容范围放宽到 `1.0.0` 之前**：`engines.dsh` 与全部 20 个 `@deepseek-ai/dsh-*` peer 从 `>=0.4.0-alpha.1 <0.5.0-0` 改为 `>=0.4.0-alpha.1 <1.0.0-0`，`0.5.x`–`0.9.x`（含预发布与正式版）均在声明范围内；`@deepseek-ai/cordis` 放宽为 `>=4.3.0 <5.0.0-0`。验证基线仍为 `0.4.0-rc.1`，范围内的新版本尚未逐个实测；`1.0.0` 线（含预发布）由 `<1.0.0-0` 明确拒绝。
- 两份 README 的兼容性说明与 `tests/peer-coverage.spec.ts` 的版本带断言同步更新。

## [0.7.1] - 2026-12-28

按代码评审结果落地的一批正确性、性能与可访问性修复。没有行为级的对外契约变更。

### 🐛 修复

- **会话内请求日志底部被输入区遮挡**：`.pageLoose .foot` 改用 `bottom: var(--dsh-composer-height, 152px)`，避开 DSH 0.4 的 sticky composer（z-index 9）。
- **样式注入可更新**：客户端 CSS Modules 改由 DSH 模块元数据 `meta().stylesheets` 发布，`<style>` 的安装/替换/卸载交给渲染器，不再“存在即跳过”。
- **流超时/中途失败日志状态正确**：请求日志只在完成或错误分类后写入终态；空闲超时记 `TIMEOUT`，不再是 `ABORTED`。
- **固定 IP 回退不再重发可能已送达的推理 POST**：`ECONNRESET`/`EPIPE`/`UND_ERR_SOCKET`/`ETIMEDOUT` 仅对 GET/HEAD 回退；POST 仅对连接建立前的失败重试。
- **目录 `recommended` 透传**：设置页默认勾选与 Host 的默认启用规则一致。
- **目录刷新与快照**：强制刷新不再复用进行中的后台构建；取消信号覆盖 listing 与 metadata 重试；快照写入并校验 `baseURL`；GitHub 发现保留冷却时间并采用有界流式读取；未知模型探测加全局节流。
- **凭据时序与空变量**：`syncRoute` 异步结果按 generation 生效；空字符串环境变量不再注册路由。
- **更新/桌面检查缓存**：失败结果只缓存 30 秒，不再占用 6 小时成功缓存。
- **日志字节口径**：请求体大小在 gzip 前测量，文本字节不再因压缩出现负数/归零。

### 🔧 优化

- **对齐 OpenCode 最新客户端**：子会话通过祖先会话派生 `x-opencode-session` / `x-session-affinity` / `X-Session-Id`，并发送 `x-opencode-session-id` 与父会话头；网关遥测解析 `opencode.estimated` 与 `opencode.tokens`，用量面板标注“估算”并显示网关计费 token。
- **客户端**：`RequestRow` 移到模块顶层保持组件身份；请求日志轮询一次只允许一个在途请求并在后台标签暂停；设置写入失败统一进入 `writeFailure`，`act` 不再产生未处理拒绝；数字设置改为失焦/回车提交的本地 draft；模型列表计算 `useMemo` 化；补充焦点可见样式与主题适配的 shimmer/阴影。
- **开发**：构建脚本的平台模块注释刷新到 DSH `0.4.0-rc.1` 基线。

### 🧪 验证

- 三套 typecheck、oxlint、build、全量 70 文件 / 639 用例通过；覆盖率 85.31 / 79.72 / 79.11 / 89.29（statements / branches / functions / lines）。

## [0.7.0] - 2026-12-27

适配 DSH `0.4.0` 系列（`0.4.0-alpha.1` 起，已按 `0.4.0-rc.1` 验证）。

### 🔧 适配

- **版本带**：`engines.dsh` 与全部 20 个 `@deepseek-ai/dsh-*` peer 声明从 `>=0.3.0-alpha.1 <0.4.0-0` 改为 `>=0.4.0-alpha.1 <0.5.0-0`；`@deepseek-ai/cordis` 改为 `>=4.3.0 <4.4.0-0`。`0.3.x` 线不再受支持。
- **开发依赖基线**：20 个 `@deepseek-ai/dsh-*` 包升级到 `0.4.0-rc.1`，`cordis` 升到 `4.3.0`、`cordis-plugin-loader` 升到 `1.3.0`、`schemastery` 升到 `~3.21.0`，`package-lock.json` 重建。
- **Cordis 关联服务键**：按 DSH `0.4.0-alpha.1` 升级指南，客户端 `inject` 中的 `remote.*` 全部迁移为 `remote:*`（`ctx.remote.*` 属性访问写法不变），覆盖 `opencodeGoCatalog`、`opencodeGoUpdate`、`opencodeGoNetwork`、`opencodeGoRequestLog`、`credentials`、`pluginManager`、`opencodeGoUsage`、`session`。
- **文档与测试**：两份 README 的兼容性表与说明、`tests/peer-coverage.spec.ts`、`tests/inject-declarations.spec.ts`、`tests/client-index.spec.ts` 同步到新版本带与服务键。

### 🧪 验证

- 三套 typecheck、oxlint、build 全过；离线全量 70 文件 / 631 用例通过。
- 桌面端 `0.4.0-rc.1` 的 `list_bundles` 兼容门禁已放行 `@dan-ai-studio/dshopencodego`。

## [0.6.3] - 2026-12-23

清理重复的 Remote codec、从未被读回的快照协议表与重复的测试配置，并刷新内置目录。没有行为变化。

### 🧹 清理

- **一个共享的 Remote codec**：五个 contract 各自实现（其中两份逐字相同）的 `codec` 合并为 `src/remote-codec.ts` 的 `remoteCodec(typeSymbol, parse)`。
- **快照缓存不再保存 protocols**：磁盘缓存与内置种子一直写入厂商文档的协议表，但 `presentRemembered` 只读 facts 与 quotas，这份数据从未被读回（协议已随 facts 落盘，文档协议由 `go-doc-cache` 单独负责）。写入与解析一并移除。
- **测试配置工厂去重**：8 个测试文件里复制了完整的 `OpencodeGoConfig` 字面量，公共默认值提取到 `tests/helpers/config.ts`，7 个文件改用 `testConfig(baseURL, overrides)`。`metadata-cache` 那份是有意的最小局部配置，保留。

### 🔧 目录

- **内置种子刷新**：重新生成后为 **33 个模型**（2026-12-23），不再带协议表，种子年龄归零。相对上一版新增 `muse-ember-1.1`、`deepseek-v4.1-flash-fast`、`glm-5.3-fast`、`kimi-k3.1-pro-fast`、`kimi-k3.2-flash`，移除 `muse-spark-1.2-contributor`、`muse-spark-1.3-contributor`、`muse-ember-1.1-free`。

### 🧪 验证

- 三套 typecheck、oxlint、build、`check:seed`（0 天）全过；离线全量 69 文件 / 629 用例通过；覆盖率 86.21 / 80.71 / 79.75 / 90.13，高于 83 / 78 / 76 / 87 的阈值。
- `tests/verify-scripts.spec.ts` 中真实子进程那条用例加一次重试：子进程要自行联网构建目录，与整套并行时两次偶发没有打印 FAILED（隔离运行与连续三次全量运行均通过）。断言仍是严格的，真正的退出码回归两次都会失败。

## [0.6.2] - 2026-12-22

清理不再有任何引用的文件与开发依赖。没有行为变化。

### 🧹 清理

- **删除重复的 models.dev 夹具**：`tests/fixtures/models-dev-api.json`（46.6 KB）与 `tests/fixtures/models-dev.ts` 是同一份数据的两种形式，JSON 副本从未被导入。
- **删除一次性探针脚本**：`tools/probes/` 下 6 个 `.mjs` 写死了 pi-ai `0.87.1` 与旧的 `zen/go/v1` 端点，零引用。
- **删除未使用的开发依赖**：`@deepseek-ai/cordis-plugin-include`、`dsh-error`、`dsh-sandbox`、`dsh-scope`、`dsh-session`、`dsh-settings` 在源码、测试、脚本与配置中都没有导入，也不是本插件的 peer；`node_modules` 因此少 22 个包，锁文件减 518 行。
- **删除恒等包装**：`piApiOf` 只原样返回参数，除自己的测试外无人使用，函数与断言一并移除。

### 🧪 验证

- 三套 typecheck、oxlint、build 与离线全量 69 文件 / 629 用例在删除后全部通过。
- `tests/verify-scripts.spec.ts` 的子进程预算从 60 秒放宽到 120 秒：每个子进程都要自行联网构建目录，与整套用例并行时，60 秒会偶发杀掉一个本来正常的探针，失败看起来像"少了 FAILED 输出"而不是超时。

## [0.6.1] - 2026-12-22

参考 OpenCode 的 Rust 实现（`packages/ai-rs` 的 SSE 传输与桌面端有界读取）加固遥测解析，并让大请求压缩更省 CPU。

### 🔧 变更

- **SSE 遥测解析加固**（`src/gateway-usage.ts`）：网关实报费用来自响应流，解析器现在按事件流语法增量扫描，而不是简单地按行切分。它正确处理跨块的 UTF-8 码点与 CRLF、BOM、注释行，以及同一事件里多行 `data:` 的合并；content-type 缺失或被代理改写时，按开头字节判断是否 SSE，短前缀会等待更多数据而不是误判。单行、单事件与非流式正文分别设有 1 MiB / 1 MiB / 8 MiB 上限，超限只丢弃该项，内存不随流增长。
- **大请求 gzip 使用快速档**（`src/request-encoding.ts`）：超过 2 MiB 的请求体改用 level 1 压缩，与 OpenCode 自己的取舍一致——多 MB 回合要的是带宽而不是压缩率，压缩仍走异步 `node:zlib`，不阻塞事件循环。

### 🧪 验证

- 三套 typecheck、oxlint、build 全过；离线全量 69 文件 / 629 用例通过；覆盖率 86.12 / 80.69 / 79.37 / 90.04，高于 83 / 78 / 76 / 87 的阈值。
- 新增用例覆盖 BOM、多行 data、逐字节 CRLF 与 UTF-8 拆分、超长行/事件/正文、无 content-type 时的 SSE 与 JSON 判定，以及大请求压缩往返。

## [0.6.0] - 2026-12-22

对齐最新 OpenCode Go 契约（协议化推理基址、三档套餐、网关实报费用），并跟进全部可选能力。

### ✨ 新增 / 变更

- **协议化推理基址**：OpenCode 现在把每个协议放在自己的入口下（`/inference/go/openai/v1`、`/inference/go/anthropic`、`/inference/go/google/v1beta`），pi-ai 1.11 内置目录与 Harness 文档同样如此。本插件的推理地址不再固定为控制面 `/inference/go/v1`：网关 `/models` 每个协议条目声明的 `base_url` 优先，其次 pi-ai 内置条目，最后才回落到规范化基址；`/models` 与 `/usage` 仍在配置的 `baseURL` 上。自定义网关（非 `opencode.ai`）完全保持原样，广告地址永远不能把凭证引向别的域名。
- **Go / Go Plus / Go Teams**：网关 `go.monthly_usage` 现在同时给出 `go`、`go-plus`、`go-teams`，插件三者都保留。新增 `goPlan` 配置（默认 `go`）决定设置页显示的额度、额度排序与默认启用的模型集合；Go Plus 下 `hy4`、`longcat-2.5`、`muse-ember-1.1` 等模型的额度远高于 Go 档，旧行为会把它们排错。
- **原生协议模型的兼容回退**：`gemini-4-argon` 这类只声明 Gemini 原生协议的模型，以前整条从列表里消失。网关会把每个文本模型翻译到 OpenAI/Anthropic 兼容入口，因此现在用 Chat Completions 兼容路由列出它并标注「协议为推断」，而不是让它不可用。
- **请求体 gzip**：新增 `requestGzip`（默认开启）。只对官方 `opencode.ai` HTTPS 端点、且请求体至少 1 KB 时压缩；压缩失败或代理不接受时自动回落明文，`content-length` 会一并去掉。
- **网关实报费用**：响应最终 usage 事件里的 `usage.cost`、`opencode.list_cost`、`opencode.allowance` 与 `billing_source` 现在会被读出（被动克隆响应流，不改变 pi-ai 读到的内容），并累计进进程级计量与用量面板。Go 内的请求 `cost` 为 0 是 `cost 0` 而不是"没上报"；`billing_source` 还能反过来说明请求实际走的是哪一档。
- **`@earendil-works/pi-ai` `^1.9.0` → `^1.11.0`**：锁定 1.11.0（12-21 发布）。其 opencode-go 内置目录覆盖当前网关全部 32 个聊天模型，含各自的协议与规范基址。

### 🧪 验证

- 三套 typecheck、oxlint、build、`check:seed`、全量离线用例与 `npm audit`（0 漏洞）全过。
- 新增用例：协议基址映射与网关 `base_url` 解析、官方域名限制、gzip 往返与不可压缩输入、三种协议的 usage 扩展字段解析、计量聚合与线协议往返、套餐感知的默认集合与排序、配置默认值与校验。
- 实时失败用例：`tests/go-doc-url.spec.ts` 中两个外部文档 URL 的 200 检查在本机 Node `fetch` 上 `ECONNRESET`（同期 `curl` 访问 GitHub raw 返回 200）；该文件里基于文档表的解析用例通过。

## [0.5.3] - 2026-12-22

跟进 DSH `0.3.0-rc.4`。宿主接口零改动，这一跳只更新开发依赖、锁文件与文档。

### 🔧 变更

- **开发依赖 `0.3.0-rc.4`**：25 个 `@deepseek-ai/*` 从 `0.3.0-rc.3` 升到 `0.3.0-rc.4`。rc.3 → rc.4 含 2 个非合并提交 / 462 个文件（+526 / −488）：发布提交只改 450 个 `package.json` 的版本号；另一个 `fix(bash): backport optional runtime descriptions to DSH 0.3.0` 只改 `packages/shell/tool-bash`、`packages/client/ui-tool` 及各自文档/测试与会话快照。插件依赖的 25 个包除版本号外无任何源码变化；没有 `!:` 破坏性提交，包没有增删，`engines.dsh` 与 peer 范围不变。vendor 也原地不动：`cordis` `4.2.1`、`schemastery` `3.20.1`、loader/include `1.2.1`。
- **锁文件重新解析**：从干净安装重建，`@earendil-works/pi-ai` 的声明仍与宿主一致为 `^1.9.0`，本次解析到 12-21 发布的 `1.11.0`（`pi-schema` / `pi-telemetry` 同步到 `1.11.0`），因此打进 `lib/` 的 pi-ai 由 `1.10.0` 变为 `1.11.0`。其余直接依赖范围未改；锁文件同时带入范围内的补丁更新（`typescript` `7.0.2` → `7.1.2`、`oxlint` `1.98.0` → `1.99.0`、`rolldown` / `vite` 与若干 AWS SDK 传递依赖等）。
- **文档**：中英 README 补上 `0.3.0-rc.4` 支持列表，把验证基线与打包 pi-ai 版本改为 `0.3.0-rc.4` / `1.11.0`。

### 🧪 验证

- 三套 typecheck、oxlint、build、`check:seed`（7 天，31 个模型，上限 30 天）与 `npm audit`（0 漏洞）全过；25 个 DSH 开发依赖实测均为 `0.3.0-rc.4`，`npm ls --all` 无 invalid / missing peer。
- 66 个离线测试文件 / 605 个用例全过；`tests/go-doc-url.spec.ts` 中基于文档表解析的用例通过。唯一失败的是实时请求两个外部文档 URL 的 200 检查：本机 Node `fetch` 对 GitHub raw 与 jsDelivr 均报 `ECONNRESET`（同一时刻 `curl` 访问 GitHub raw 返回 200），属外部链路问题，与本次依赖升级无关。

## [0.5.2] - 2026-12-16

跟进 DSH `0.3.0-rc.3`。宿主接口零改动，这一跳只动了 vendor 版本号。

### 🔧 变更

- **开发依赖 `0.3.0-rc.3`**：25 个 `@deepseek-ai/*` 从 `0.3.0-rc.2` 升到 `0.3.0-rc.3`（98 个提交 / 713 文件，其中 84 个非合并提交）。
- **vendor 再转一个小版本**：`cordis` `4.2.0` → `4.2.1`、`schemastery` `3.20.0` → `3.20.1`、`cordis-plugin-loader`/`-include` `1.2.0` → `1.2.1`。`engines.dsh` 与 `cordis` peer 范围**保持不变**：`>=4.2.0-alpha.4 <4.3.0-0` 已经覆盖 `4.2.1`，`~3.20.0` 也覆盖 `3.20.1`，只有精确钉死的 loader/include 需要改。

### 🧪 验证

- rc.2 → rc.3 对插件导入的 24 个包零源码改动：每个包都只有 `package.json` 的一行版本号变化。没有 `!:` 破坏性提交，包没有增删，`pi-ai` 仍声明 `^1.9.0`。
- 三套 typecheck、lint、build、`check:seed` 与 67 文件 / 607 用例全过。

## [0.5.1] - 2026-12-15

依赖与文档收尾，无行为变化。

### 🔧 维护

- **`@types/react` 19.3.3 → 19.3.4**（`~19.3.4`，与宿主 `~19.3.2` 同一条 patch 线）。`@types/node` 保持在 24.19.5——它已是对齐 `engines.node ^24.22.3` 的 24.x 最新，26.x 是有意不升。
- **README 中英补全支持版本**：「前提」「支持」两处把 `0.3.0-rc.1` 补成 `0.3.0-rc.1`、`0.3.0-rc.2`。

### 🧪 验证

- 三套 typecheck、lint、build、`check:seed`（0 天）与 67 文件 / 607 用例全过；`npm audit` 0 漏洞；覆盖率 85.77 / 80.41 / 79.28 / 89.70，高于 83 / 78 / 76 / 87 的阈值。

## [0.5.0] - 2026-12-15

请求日志默认留得更久，模型列表只保留聊天模型，并跟到 DSH `0.3.0-rc.2`。

### ✨ 新增 / 变更

- **请求日志默认 500 条、上限 2000**：原来默认 200、上限 500。一次长回合就能产生几十行（每个工具轮次与重试各占一行），200 条撑不过几个会话，而先被丢掉的恰好是最能解释"这一轮怎么开始"的最旧几行。500 条按每行 2–4 KB 算是几 MB，且只有打开日志时才分配。上限抬到 2000，是因为停在 500 会让默认值同时当天花板，想留更多的人无处可调。设置页与 README 的取值区间同步改为 50 ～ 2000。
- **日志只在内存**：README 中英把这点写明——不写盘、不分片，进程退出即清空。保留条数管的是"能回看多少条"，不是"能回看多久"：切会话不会清空（记录器是进程级的），关掉总开关也不会清空已记录的行。

### 🐛 修复

- **模型列表只保留聊天模型**：网关 `/models` 现在同时返回 `embedding`（3 个）与 `decision`（3 个）行，它们的 `recommended_api` 是 `embeddings` / `systemone`——本插件驱动不了，协议源也没有描述，于是 `inferFamily` 会给它们猜一个聊天协议，选择器列出每个请求都必然失败的模型。`readModelIds` 现在按 `type` 过滤，只留 `chat`；没有 `type` 字段的旧格式照常解析。新增用例覆盖这一过滤。
- **`npm run seed` 的竞态**：目录把缓存写入交给文件系统异步完成，脚本却用 `readFileSync` 立刻读，构建成功也会撞上 `ENOENT`。改用 `readCacheFileSync`（能读到尚未落盘的内容），并在此刻真的没有快照时给出明确错误。

### 🔧 依赖

- **DSH `0.3.0-rc.2`**：全部 `@deepseek-ai/*` 开发依赖从 `0.3.0-rc.1` 升到 `0.3.0-rc.2`。`engines.dsh` 与 peer 范围不变——rc.2 对插件依赖的 24 个包只改了 README 与版本号，唯一的源码改动是 `ui-settings` 删掉一行注释。
- **内置目录刷新**：种子从 11-17 的 32 个模型更新到 31 个。新增 `longcat-2.5`、`step-5`、`hy4-flash`、`beam-contributor`、`glm-5.4`、`minimax-m4`、`subq-savant-1.4-free`、`muse-ember-1.1-free`；移除 `glm-5.2`、`hy3`、`hy4-preview`、`kimi-k2.7-code`、`longcat-2.0`、`step-5-preview`、`beam-free`、`longcat-2.5-free`、`hy4-flash-free`。

### 🧪 验证

- 三套 typecheck、lint、build、`check:seed`（0 天）与 67 文件 / 607 用例全过。

## [0.4.2] - 2026-12-13

把 README 里停在 `0.2.3` 的兼容性叙述与 `0.3.0-rc.1` 对齐，并清掉本地历史产物。没有代码改动。

### 📝 文档

- **前提与兼容性**：中英 README 的「前提」「桌面端版本带」「支持」三处仍写着 `0.2.3` 系列与 `>=0.2.3-alpha.3 <0.3.0`，与 `0.4.0` 起实际声明的 `>=0.3.0-alpha.1 <0.4.0-0` 不符——读者按它判断会以为装不上 `0.3.0-rc.1`，而实际装得上。三处一并改为 `0.3.0` 系列（含 `0.3.0-rc.1`），并注明开发依赖与验证基线是 `0.3.0-rc.1`。
- **安装示例**：示例版本 `0.1.11` → `0.4.1`。
- **刻意保留的历史叙述**：`0.2.3` 起 `maxImageBytes`/`imageTargetBytes` 分开、`pi-ai` 对 `partial-json` 的具名导入、`0.1.92` 的命名空间事故——这些解释的是当前代码为什么长这样，不是对支持范围的声明，原样保留。

### 🧹 清理

- 删除仓库根目录 9 个 `0.1.x` 历史 tarball（6.5 MB）与 `.trial/` 中 11 月的 17 个临时文件；本轮升级的两份 `package.json` 备份保留。

## [0.4.1] - 2026-12-13

跟进 DSH `0.3.0-rc.1`。宿主侧只需动一处声明，其余是版本跟齐与文档同步。

### 🔧 变更

- **vendor 转正**：`@deepseek-ai/cordis` `4.2.0-alpha.4` → `>=4.2.0-alpha.4 <4.3.0-0`、`@deepseek-ai/schemastery` `~3.20.0-alpha.4` → `~3.20.0`、`cordis-plugin-loader` 与 `-include` `1.2.0-alpha.4` → `1.2.0`。DSH `0.3.0-rc.1` 的 `release(vendor)` 把这批依赖从预发布转正，宿主实际携带 `cordis 4.2.0`；原先精确钉的 `4.2.0-alpha.4` 会让 `0.3.0-rc.1` 上的 peer 解析失败。改成范围后，`0.3.0-alpha.1`（`4.2.0-alpha.4`）与 `0.3.0-rc.1`（`4.2.0`）两端都能装。
- **开发依赖与验证基线**：全部 `@deepseek-ai/*` `0.3.0-alpha.1` → `0.3.0-rc.1`。`engines.dsh` 下界**保持不变**（`>=0.3.0-alpha.1`）——`0.3.0-alpha.1` 到 `rc.1` 之间插件源码无需改动，没有理由把 `0.4.1` 从 alpha.1 用户手里拿走。

### 🧪 验证

- `0.3.0-rc.1` 的破坏性变更只有一条：`remove @deepseek-ai/dsh-client-ui-rewind`。本插件不引用 rewind（源码 grep 零命中），其余提交集中在 CUA 动画、app-cast、插件列表排序与测试。
- 插件用到的 24 个宿主包在 `rc.1` 全部存在、路径未动、`package.json` 的 `exports` 键逐个比对一致；`sidebar.panellist`、`conversation.view`、`settings.section`、`conversation.input.right` 四个注入点的引用数与 `0.3.0-alpha.1` 完全相同。
- 三套 typecheck 在 `rc.1` 类型 + React 19 类型下**源码零改动**全部通过；全量 67 文件 / 606 用例通过；`npm run build` 正常。

## [0.4.0] - 2026-12-12

跟进 DSH `0.3.0-alpha.1`，把支持范围整条抬到 0.3.0 线，并纠正一处一直存在的 React 类型错配。

### ✨ 新增

- **支持 DSH `0.3.0-alpha.1`**：`engines.dsh` 与 20 个 `@deepseek-ai/dsh-*` peer 范围统一为 `>=0.3.0-alpha.1 <0.4.0-0`。上界仍按预发布语义写成 `-0` 形式，封住整条 `0.4.0` 线。`0.2.3` 线从此不在声明范围内——这是有意的收窄，不是遗漏。

### 🔧 变更

- **框架依赖跟宿主**：`@deepseek-ai/cordis` `4.2.0-alpha.3` → `4.2.0-alpha.4`、`@deepseek-ai/schemastery` `~3.20.0-alpha.3` → `~3.20.0-alpha.4`、`@deepseek-ai/cordis-plugin-loader` 与 `-include` `1.2.0-alpha.3` → `1.2.0-alpha.4`。这四个包的 npm `latest` 标签比宿主实际携带的版本更旧（cordis `latest` 是 4.1.0），版本只能以宿主 vendor 为准，不能按 `latest` 升。
- **`@earendil-works/pi-ai` `1.8.0` → `^1.9.0`**：与宿主自己声明的范围一致，打包时解析为 `1.10.0`。1.9.0 与 1.10.0 的导出符号与 `api/*`、`providers/*`、`utils/*`、`models` 子路径对本插件用到的 23 个名字完全一致，无需改代码。
- **`protocolSource` 可能显示为 `builtin`**：pi-ai 从 1.9 起把 opencode-go 的模型目录打包进 `dist/providers/data/opencode-go.json`，因此原先要靠在线拉 models.dev 才知道协议的模型（如 `subq-savant-1.4-free`）现在命中内置目录。协议本身仍来自 models.dev 的数据，只有传输路径从线上变成内置；`api` 结果不变。

### 🐛 修复

- **React 类型对齐宿主**：`react`/`react-dom` `^18.3.1` → `^19.3.1`，`@types/react` `~18.3.32` → `~19.3.2`，`@types/react-dom` `~18.3.0` → `~19.3.0`。此前 0.3.12 的说明写着「DSH client 的 peer 是 React 18」，实测 DSH `0.2.3-alpha.4` 与 `0.3.0-alpha.1` 的 `apps/web` 与全部 `packages/client/*` 都声明 `react ^19.3.1`；client 构建又把 react 标记为 external，等于**按 18 的类型编译、跑在 19 的运行时**。插件只用到 `useState`/`useEffect`/`useMemo`/`useRef`/`useCallback`/`useSyncExternalStore`，没有 React 19 移除的 `ReactDOM.render`/`hydrate`/`unmountComponentAtNode`/`propTypes`/`defaultProps`，所以升级只动类型不动代码。

### 🧪 验证

- 三套 typecheck（host / client / tests）在 `0.3.0-alpha.1` 类型 + React 19 类型下全部通过，源码零改动。
- 全量 67 文件 / 606 用例通过；`npm run build` 产出 `lib/` 正常。
- 顺带修掉 `README.md` 中文版与 `README.en.md` 关于打包 pi 版本的一处既有不一致（中文写 `1.8.0`、英文写 `1.5.0`），两处统一为实际打包的 `1.10.0`。

## [0.3.12] - 2026-12-07

依赖新鲜度检查恢复可用，并按声明范围升级开发依赖。

### 🔧 变更

- **开发依赖**：`vitest` 与 `@vitest/coverage-v8` 5.1.1 → 5.1.2；`oxlint` 1.94.0 → 1.96.0；`@types/node` 22.20.5 → 24.19.4（与 `engines.node` 的下界对齐）；`@types/react` 18.3.31 → 18.3.32；`undici` 8.12.4 → 8.14.1（保持 `~` 精确到 patch）。
- **Node 版本策略不变**：`engines.node` 仍是 `^24.22.3 || >=26.13.1`，与官方 DSH 完全一致；CI 以 Node 24 为基线并加测 26。本机是 26.13.1，在允许范围内，不做“全面转向 26”。
- **未升级的主版本**：`react`/`react-dom` 仍为 18（DSH client 的 peer 是 React 18），`@types/react`/`@types/react-dom` 因此也不能单独升到 19。

### 🧪 验证

- `npm outdated`：声明范围内无更新；`npm audit`：0 漏洞。
- 全量 67 文件 / 606 用例、三套 typecheck、lint、build 全通过。

## [0.3.11] - 2026-12-07

连接超时变成可配置，并把持续集成与代码质量的门禁补齐。

### ✨ 新增

- **`connectTimeoutMs`**：建立一次 TCP 连接的最长等待，默认 `10000`（undici 的默认值），上限 `2147483647`。它被传给固定地址连接池的 `connect.timeout`，并进入连接池 key，所以改配置会重建池。超时仍按“该地址失效”处理：标记 pin 已失效，改用系统解析重试。设置页新增“连接超时（秒）”输入，README 中英同步。

### 🔧 变更

- **CI 矩阵**：`[22, 24]` → `[24, 26]`，覆盖 `engines.node` 声明的两端；不再测试包本身拒绝安装的 Node 22。
- **`@deepseek-ai/cordis` peer 版本**：`4.2.0-alpha.2` → `4.2.0-alpha.3`，与开发依赖及 README 一致。
- **覆盖率阈值**：`75/70/70/80` → `83/78/76/87`，仍低于当前读数（85.76/80.33/79.36/89.69），但真实的覆盖下滑会被 CI 挡住。

### 🧹 清理

- **`src` 启用更严格的 lint**：`no-shadow` 与 `preserve-caught-error` 只对 `src/**` 生效（`overrides`），并修完全部告警：`catalog/index.ts` 的内层 `signal` 重命名、重试错误补 `cause`；`RequestLogPage.tsx` 的 `percent`/`Row` 重命名、三个函数提到模块级、`map` 内的对象展开改为 `Object.assign`；`UsagePill.tsx` 的 `failure`/`label` 重命名；`pinning.ts` 的 `current` 重命名；`replay.ts` 的 `value` 重命名。
- **补测三个 0% 文件**：`network/service.ts`、`request-log/service.ts`、`RequestLogPanelIcon.tsx`。

### 🧪 验证

- 全量 67 文件 / 606 用例、三套 typecheck、lint、build 全通过；覆盖率 statements 85.76%、branches 80.33%、functions 79.36%、lines 89.69%。

## [0.3.10] - 2026-12-07

补齐 0.3.7 没覆盖到的一条路径：`prepareCall` 仍把 catalog 输出上限当作请求默认值，导致 `output == context` 的模型（如 `subq-savant-1.4-free`）把整个上下文窗口都算成完成预留，DSH compaction 没有消息预算。

### 🐛 修复

- **`prepareCall` 与 `resolveModel` 对齐**：`src/adapter.ts` 的 `prepareCall` 调用 `modelInfo(model)` 时没有传第二个参数，默认参数取 `model.maxTokens`（catalog 的 output 上限）。`subq-savant-1.4-free` 的上游声明是 `4194304/4194304`，于是 host 收到 `defaultMaxTokens = 4194304`，与 `contextWindow` 相等；`compaction-basic` 计算 `messageBudgetTokens = contextWindow - reservedCompletionTokens` 得到 0，上下文到达阈值时只会抛 `TargetPressureConfigError`，不会压缩。现在 `prepareCall` 只暴露显式配置的 `modelLimits[model].maxTokens`，未配置时不写 `defaultMaxTokens`。
- **输出上限装配只取显式配置**：`generate` 里传给 `resolveFittedMaxTokens` 的 `routeMaxTokens` 也从 catalog 输出值改为显式配置值，避免调用方没有点名上限时用上游自称的能力值装配请求。catalog 输出值仍作为模型能力描述保留，不再变成每次请求的预留。

### 🧪 验证

- 新增回归：`prepareCall` 对普通 catalog 上限不暴露 `defaultMaxTokens`；`output == context` 的模型同样不暴露；显式 `modelLimits` 仍原样暴露。
- 全量 66 文件 / 601 用例、typecheck、lint、build 全通过。

## [0.3.9] - 2026-12-07

修复 `SubQ Savant 1.4 Free` 带历史工具结果时返回 400 的问题：协议决策改为「实时网关 / models.dev 优先于旧文档表」，让该模型走它真实声明的 Responses API。

### 🐛 修复

- **协议优先级**：`src/catalog/index.ts` 此前把 provider 文档里的 endpoint table 覆盖到 gateway `recommended_api` 与 models.dev `provider.npm` 之上。`subq-savant-1.4-free` 的上游文档仍写 `chat/completions` + `@ai-sdk/openai-compatible`，但实时 `/models` 与 models.dev 都声明 Responses。结果旧会话历史里一旦有工具结果，插件就用 Chat Completions 发送这些结果，网关返回 `input/N/output` 校验错误。现在顺序为：配置 override、installed catalog、gateway `recommended_api`、models.dev SDK hint、文档 endpoint table、family inference；文档表只填补前两者没有声明的 id。实测同一工具结果在 `/responses` 返回 200，在 `/chat/completions` 返回同款 400，修复后协议选择与该结果一致。

### 🧪 验证

- 新增回归：gateway 声明不被过期文档表覆盖；models.dev 在线声明不被过期文档表覆盖；文档表仍能填补无声明模型。全量 66 文件 / 599 用例、typecheck、lint、build 全通过。

## [0.3.8] - 2026-12-07

移除模型选择器里的上下文/输入类型悬停提示，恢复为只显示模型名，插件保持最小与稳定。

### 🧹 移除

- **删除共享选择器 badge/tooltip 接管**：`listModels` 不再附带 provider badge，`conversation.input.model.label` slot 与 `ModelLabel` 客户端组件、纯函数、相关测试一并移除。0.3.5/0.3.6 为显示上下文与输入类型加入的这条展示链路完全撤回；插件设置页原有的模型徽标不受影响。
- **保留 0.3.7 的稳定性修复**：`resolveModel` 仍只把显式配置的 `modelLimits[model].maxTokens` 暴露为 `defaultMaxTokens`，避免 `output == context` 模型导致 DSH compaction 无消息预算。

### 🧪 验证

- 全量 66 个测试文件、typecheck、lint、build 全通过。

## [0.3.7] - 2026-12-07

修复 `SubQ Savant 1.4 Free` 一类把最大输出声明成整个上下文窗口的模型：切换模型不再因压缩预算为零而失败。

### 🐛 修复

- **catalog 输出上限不再自动成为请求默认**：`resolveModel` 现在只把用户在 `modelLimits[model].maxTokens` 显式配置的输出上限暴露成 `defaultMaxTokens`，与 DSH 自带 `llm-pi-ai` 的语义一致——catalog 的 `maxTokens` 只描述模型能力，不表示每次请求固定预留。此前网关声明 `limit.output === limit.context`（如 `subq-savant-1.4-free` 的 `4194304/4194304`）时，compaction 按 `contextWindow - reservedCompletionTokens` 得到零消息预算，切换模型直接失败；现在没有显式 cap 时 reserved 回落为零，模型可以正常切换，请求侧仍由现有 context-fit 按输入占用收缩输出。显式配置 per-model cap 时仍会暴露 `defaultMaxTokens`，用户可主动恢复该行为。

### 🧪 验证

- 回归测试覆盖 `output == context` 模型、普通 catalog 上限不再暴露、显式 per-model cap 仍暴露；全量 68 文件 / 603 用例、typecheck、lint、build 全通过。

## [0.3.6] - 2026-12-06

上下文与输入类型从行内徽标改为**悬停提示**：模型列表只显示名字，悬停某模型才提示「上下文 · 输入类型」。

### 🔧 变更

- **模型选择器标签**：0.3.5 把 badge 渲染成常驻行内标签，列表显得拥挤。现在通过 `conversation.input.model.label` slot 接管标签渲染：行内只有模型名，badge 文本按当前语言放进 `title`，悬停才显示。badge 仍是唯一把上下文与模态带进选择器的通道（DSH 的目录模型没有这两个字段），数据链路不变，只改展示形式；没有 badge 的其他 provider 模型回退到名字提示，不受影响。

### 🧪 验证

- 新增组件测试覆盖 tooltip 文本、语言选择、无 badge 回退；全量 68 文件、typecheck、lint、build 全通过。

## [0.3.5] - 2026-12-06

在 DSH 共享模型选择器里，模型名旁显示上下文窗口与支持的输入类型，与 opencode 自己的模型列表一致。

### 🔧 新增

- **选择器徽标**：`listModels` 现在给每个模型附带 `badge`（display-only），文本为「上下文窗口 · 输入类型」（如 `1.0M · 文本/图像`，英文 `1.0M · Text/Image`），tone 为 neutral。DSH 的目录投影只把模型名与徽标送进选择器，容量/模态字段只在单模型 resolve 时使用，所以此前列表里看不到这两项；徽标走的是 DSH 已有的 provider-authored 展示通道，不改宿主代码，也不参与路由或计量。上下文未知时只显示类型，两者都未知时不显示徽标。

### 🧪 验证

- 新增徽标纯函数测试与 listModels 集成断言；全量 67 文件 / 599 用例、typecheck、lint、build 全通过。

## [0.3.4] - 2026-12-06

修复文档发现把上游多语言页面当作候选，导致每次构建目录都刷屏失败、模型列表降级到上一次快照的问题。

### 🐛 修复

- **发现候选不再包含翻译页与 API 参考页**：`go-doc-discovery.ts` 的 `selectDocumentPaths` 原先按路径长度倒序排列所有匹配的 `models.mdx` / `go.mdx`，上游 `dev` 树现有 18 个语言 × 5 个路径共 90 个文件，于是每次构建都逐一请求各语言的 `console/models.mdx`（没有端点表）与 `console/api/models.mdx`，刷出满屏 `carried neither an allowance table nor an endpoint table` 与 CDN 超时，真正的英文主文档排在队尾。现在过滤掉语言目录与 `api/` 子路径，候选从 90 个降到 4 个，英文主文档排第一，设置页不再无谓降级。

### 🧪 验证

- 新增回归测试锁定上述过滤（防止上游新增语言时回归）；go-doc 相关 27 用例与全量 596 用例、typecheck、build 全通过。

## [0.3.3] - 2026-12-06

把验证基线跟到 DSH `0.2.3-alpha.4` 与 pi-ai `1.8.0`，**不放宽加载门禁**——声明范围仍是 `>=0.2.3-alpha.3 <0.3.0-0`，alpha.3 实例继续可用。

### 🔧 适配

- **devDependencies 跟到 DSH `0.2.3-alpha.4`**：全部 `@deepseek-ai/dsh-*` 开发依赖 `0.2.3-alpha.3 → alpha.4`；`@deepseek-ai/cordis` `4.2.0-alpha.2 → alpha.3`、`cordis-plugin-include/loader` `1.2.0-alpha.2 → alpha.3`、`@deepseek-ai/schemastery` `~3.20.0-alpha.2 → alpha.3`（与 alpha.4 的 vendored 版本对齐）。`engines.dsh` 与 20 个 peer 的下界**保持 alpha.3**，因为 DSH 的通道名不代表版本新旧——stable/nightly feed 仍是 `0.2.2-rc.5`，develop 才是 alpha.4，插件门禁只看版本号。
- **`@earendil-works/pi-ai` `1.7.0 → 1.8.0`**：1.8 的破坏性变更都在 coding-agent 层（shell 配置、SessionManager、OpenRouter 图片 API 命名），插件的 pi-ai 用法全是 type-only（`Model` / `Api` / `Usage` / `AssistantMessageEvent`），不受影响。升级顺带收获 OpenCode Go 请求体超限不再误重试、DeepSeek prompt 更新格式修正。pi 1.8 的 opencode-go 目录仍含 `mimo-v2.6-flash`，verify-scripts 锚点不变。

### 🧪 验证

- `typecheck`（host/client/tests 三份）、`lint`、`build` 全通过；全量套件 595 用例通过。`npm ci` 干净还原后重新验证；README 中英文版本表与验证基线一并对齐。

## [0.3.2] - 2026-11-29

跟进 DSH `0.2.3-alpha.3`，并把打包的 pi-ai 升到最新 `1.7.0`。运行时代码零改动——alpha.2→alpha.3 之间本插件依赖的 LLM/attachment/credentials/typert/client-ui 各缝导出无删除，`dsh-llm` 只新增 `isModelInCatalog`，store 与 slots 的内部文件重排仍由根入口 re-export。

### 🔧 适配

- **DSH `0.2.3-alpha.2` → `alpha.3`**：`engines.dsh` 与全部 20 个 `@deepseek-ai/dsh-*` peer 下界抬到 `>=0.2.3-alpha.3`，开发依赖同步到 `0.2.3-alpha.3`；`@deepseek-ai/cordis` `4.2.0-alpha.1 → alpha.2`，`cordis-plugin-include/loader` `1.2.0-alpha.1 → alpha.2`，`@deepseek-ai/schemastery` `~3.20.0-alpha.1 → ~3.20.0-alpha.2`（与 alpha.3 的 vendored 版本对齐）。上界 `<0.3.0-0` 不变。
- **`@earendil-works/pi-ai` `1.6.0 → 1.7.0`**：1.6.1 与 1.7.0 的破坏性变更只落在 coding-agent 的设置项与遥测，插件的 pi-ai 用法全是 type-only（`Model` / `Api` / `Usage` / `AssistantMessageEvent`），不受影响。pi 1.7 的 `opencode-go` 内置目录把 `mimo-v2.5` 轮转为 `mimo-v2.6-flash`，验证脚本的 priced 模型锚点随之更新。

### 🧪 验证

- `typecheck`（host/client/tests 三份）、`lint`、`build` 全通过；全量套件在 alpha.3 + pi 1.7.0 下全绿。`tests/peer-coverage.spec.ts` 的版本断言与 `tests/verify-scripts.spec.ts` 的 priced 模型锚点同步更新；README 中英文版本表与正文一并对齐。

## [0.3.1] - 2026-11-23

只兼容 DSH `0.2.3-alpha.2` 及以上，把为旧版本保留的兼容写法全部移除。

### 🧹 移除

- **API key 校验不再自带一份策略**。此前为同时兼容 `0.2.2`（`dsh-llm.assertUsableApiKey`）与新版（`dsh-credentials.normalizeApiKey`），插件自己复制了 `LEGAL_API_KEY` 正则、`ApiKeyCheck` 类型和本地 `normalizeApiKey`。现在直接使用 `@deepseek-ai/dsh-credentials` 的实现，只保留插件自己的 `INVALID_CREDENTIAL` 错误包装——接受的 key 与同版本其他 provider 不可能再漂移。
- **`internal/config` 钩子只按单一签名读取**。原先为兼容 Cordis 4.0.5（fiber 在 `this`）与 4.0.6（fiber 在第一个参数）两种形态，代码用 `first === ctx.fiber || this === ctx.fiber` 双边判断；现在只认 `(fiber, next)`。
- **删除对应的兼容测试**：`index-apply.spec.ts` 里「fiber 从 `this` 到达（cordis 4.0.5）」用例与「both shapes」断言。

### 📄 文档

- README 删除整段 `0.1.7` 系列移除支持的历史沿革，并化简 cordis 版本与验证基线处的旧版本表述，只陈述当前事实。

## [0.3.0] - 2026-11-23

兼容性升级到 DSH 0.2.3 与 pi 1.6，并去掉图片预算预设。

### 🔧 适配

- **DSH 0.2.3-alpha.2**：`engines.dsh` 与全部 20 个 `@deepseek-ai/dsh-*` peer 收窄为 `>=0.2.3-alpha.2 <0.3.0-0`，开发依赖同步。旧版不再声明支持——`ImageRequestTarget` 在 0.2.3 改了形状，旧运行时无法被满足。
- **`@deepseek-ai/cordis` 4.1.0 → 4.2.0-alpha.1**，`cordis-plugin-loader` / `cordis-plugin-include` → `1.2.0-alpha.1`，`schemastery` → `3.20.0-alpha.1`（与 cordis 4.2 的 peer 对齐）。
- **`@earendil-works/pi-ai` 1.5.2 → 1.6.0**：插件的 pi-ai 用法全是 type-only（`Model` / `Api` / `Usage` / `AssistantMessageEvent`），1.6 的破坏性变更只涉及 coding-agent 扩展的 `render()`，因此升级后 typecheck 与全量用例直接通过。
- **`engines.node` 对齐 DSH**：`^24.22.3 || >=26.13.1`。

### 🐛 修复

- **图片请求在 DSH 0.2.3 上会失败**。`ImageRequestTarget` 的 `maxBytes` 在 0.2.3 拆成硬上限 `maxImageBytes` 与软目标 `imageTargetBytes`，宿主会逐个校验；插件仍传旧字段，任何带图请求都会抛 `AttachmentError`。现在两个字段都传，硬上限即软目标。这个 break 编译期不可见——插件原先依赖的是 `0.2.2-rc.5` 的旧类型，所以 typecheck 全绿但运行时会崩。

### 🧹 移除

- **图片预算预设设置项整体删除**。此前 `default` / `dsh` 两个选项数值完全相同（2048×2048 / 1 MiB / 20 MiB），第三个 `pi-ai` 也不必要；`imageBudgetPreset` 配置字段、下拉框、`setImageBudgetPreset` 控制器方法与 5 个 locale 键一并移除。插件现在直接使用 DSH 自己的路由默认值（`IMAGE_BUDGET`），设置页少一项，代码少一条分支。

## [0.2.4] - 2026-11-20

请求日志页面美化，按截图逐项打磨：

- 阶段条给每个非空段设最小可见宽度，亚秒级流式段不再消失；准备占比 ≥80% 时整段与图例改 warn 色，本地卡顿一眼可见。
- 数字列（输入/输出/缓存/命中率/tok-s/准备/等待/首字/上下文/耗时）统一右对齐；表头未排序列显示淡色 `⇅`，排序列高亮并带 `aria-sort`。
- 连续相同会话折叠为续行标记 `↳`，跨分组边界重置；准备超过 2 秒的单元格单独标 warn 色并保留精确数值。

请求日志：先基准、再按数据决策，只做有实测收益的改动。

- 基准结果（默认 200 条）：`start + finish` 约 5.9 µs/请求，snapshot JSON 序列化约 154 µs / 43 KB；数组插入原地化、`findIndex` 换 Map 的收益都在 1 µs 以内——相对一次真实请求（数百毫秒）完全不可见，也不值得为它引入环形缓冲的引用改动或 Remote 契约变更，因此**不做**。
- 唯一的毫秒级瓶颈是表格重渲染：50 行 × 16 列在 running 行每次跳动时约 6.1 ms。行改为 `React.memo` 组件（helper 全部 `useCallback` 稳定，running 行浅拷贝保证进度仍会刷新），基准降到约 0.36 ms（约 17 倍）。补回归测试验证 memo 后 running 行的新计数确实显示。

## [0.2.3] - 2026-11-20

效率优化，不改变任何对外行为：

- 缓存写入不再阻塞事件循环。新增 `cache-write.ts`，把文档缓存、目录快照、models.dev 事实三处大写入改为异步 fire-and-forget，按文件串行以避免旧内容盖掉新内容；写入后的同步读取立即看到新值，落盘失败仍被吞掉。发现记录文件仍同步写（很小，且有读-改-写竞态）。
- 文档缓存改存解析后的额度/协议表（格式 v2）：命中 `304 Not Modified` 时直接使用，不再重解析整篇 markdown。旧格式缓存会被拒绝并重新抓取一次。
- `estimateInputTokens` 按 tools 数组引用用 `WeakMap` 记住序列化长度，去掉每请求一次的全量 `JSON.stringify`。
- 请求日志页轮询内容未变时保留旧快照引用，避免整表每两秒重渲染一遍。
- 评估后未做：宿主 credential 的 `resolve` 已是内存 Map 查找，附件投影已有 in-flight 去重与磁盘缓存，插件侧再缓存没有收益。

## [0.2.2] - 2026-11-20

图片预算预设去掉「本插件」，新增「取默认」并设为默认。

- `default`（新默认）：插件不指定任何预算字段，图片预算完全由 DSH 自己的默认值决定（4,194,304 像素 / 1 MiB / 20 MiB）；转换层的缺省值也从插件历史的 1.44M / 400 KB 改为 DSH 的值，与 `D:\git\deepseek-harness` 的 `llm-pi-ai` 源码一致。
- `dsh` 与 `pi-ai` 保留为显式选择；`dshopencodego` 预设、文案与配置取值一并移除。

## [0.2.1] - 2026-11-19

额度口径改为网关一手数据：只显示 Go 档每月金额，移除请求数，默认启用改为免费模型优先。

### 🔧 新增能力

- **网关 `/models` 的 `go.monthly_usage.go` 成为金额的一手来源**。`gateway.ts` 新增 `readGatewayQuotas`，逐模型读取 Go 档美元金额；免费模型在该字段为 `null`，解析为 `monthlyUsd: 'unlimited'`，页面显示「无限制」。Plus / Teams 档既不读也不展示——只要 Go 档。快照新增 `gatewayQuotas` 字段：成功的列表读取写入它，断网兜底时保留上一次成功的值；`catalogReading` 按**网关 → 官方文档 → 冻结种子**的优先级逐模型选取金额，`quotaSource` 相应扩展为 `'gateway' | 'document' | 'seed'`，其中只有种子才在页面标注转写日期。

### 🧹 移除

- **请求数功能整体下线**。网关 `/models` 根本没有请求数字段——官方那两张预估表是构建期写死在 opencode web 前端的，没有可用的实时一手 API——既然一手数据只能给出金额，就按请求移除：`GoQuota` 只留 `monthlyUsd`；冻结种子与 `go-doc.ts` 的文档解析不再带 `monthlyRequests`；`contract.ts` 的线协议不再接受该字段；UI 的「$60 · 130K 次/月」改成「$60」，排序文案「每月预估次数」改成「每月额度」，locale 键 `quotaPerMonth` 删除。

### 🔧 默认开关

- **所有免费模型默认启用，且不占名额**。`recommendedIds` 现在先把全部免费模型收入默认集合，再按金额补足最多 5 个付费模型；免费模型的数量不受 `DEFAULT_ENABLED_COUNT` 限制。免费判定有两个信号：网关/种子的一手 `unlimited` 标记，或**名字含 `free` / `免费`（词边界匹配）且没有正费率**——两个条件必须同时成立，避免把名字里带 free 的付费模型、或元数据尚未到达的模型误判为免费。贡献者版仍一律排除。`monthlyUsdRank` 同时替换 `monthlyRequestsRank`，让付费模型的金额排序继续生效；种子表补上 `beam-free` / `hy4-flash-free` / `longcat-2.5-free` / `iceman-contributor-free` 的 `unlimited` 条目，让网关尚未应答时选择器与设置页也算出同一份名单。

### 🧪 测试

- `catalog-gateway.spec.ts` 新增 `readGatewayQuotas` 用例：Go 档与 Plus/Teams 的区分、`null → unlimited`、畸形字段跳过、无 `data` 返回空；`catalog-reading.spec.ts` 用 `listingDetail` 注入真实形状的 `go.monthly_usage`，断言网关金额压过文档与种子、`quotaSource === 'gateway'`、免费模型显示无限制且响应里不再出现 `monthlyRequests`；`models.spec.ts` 覆盖免费全开（远超 5 个仍全启用）与 `isFreeModel` 的名字+价格双条件、`model-view.spec.ts` 覆盖按金额排序；`go-limits.spec.ts` 改写为金额排位；`go-doc.spec.ts` / `catalog-contract.spec.ts` / `catalog.spec.ts` 去掉请求数断言。README 中英文同步额度来源、排序与默认规则。
- `typecheck`、`lint`、`build` 通过；套件 **65 个测试文件 / 591 个用例**全绿。

## [0.2.0] - 2026-11-19

首个 0.2 次版本：opencode 主线对齐——把网关 `/models` 已经返回、却一直被丢弃的协议声明用作证据，并给模型列表加一道面向官方 schema 变化的兜底。此前未发布的 0.1.111 / 0.1.112 改动合并于本版。

### 🔧 新增能力

- **网关 `/models` 的 `recommended_api` 现在会成为协议证据**。此前 `readModelIds` 只从列表里读 id，注释还写着「不含任何能力信息」——但当前网关对每个模型都返回 `recommended_api` 及其 AI SDK 包名，足以指出厂商自己声明的线协议。`gateway.ts` 新增 `readGatewayProtocols` / `readModelListing` / `fetchModelListing`，经既有 `protocolOfNpm` 映射包名到三种可驱动协议（`openai-completions` / `openai-responses` / `anthropic-messages`）；`fetchModelIds` 保留为兼容层，内部复用新读取。
- **网关协议折叠进现有 `document` 证据级**，不新增 `ProtocolSource`。它和厂商文档端点表一样是「厂商自己的声明」：文档端点表优先，网关为其未覆盖的 id 补缺；两者都只提升 `inferred` / `online` 的模型，绝不覆盖带线协议 quirks 的 builtin 条目或用户 override。`gemini-4-argon` 的 `generate-content` 是图片协议，插件不支持，因此该模型不声明协议、维持原推断。
- 实测价值在未来新模型的快响与元数据降级时的鲁棒性：当前 32 个模型里网关协议与现有结果一致（唯一差异是上面那个不支持的图片协议模型），本次不改变任何现有模型的最终协议。

### 🐛 修复

- **空 `/models` 列表现在按故障处理，不再当成"官方把模型删光了"**。此前若网关返回 `200` 但 `data` 为空——比如字段改名导致 id 全部解析不出，或官方真的返回空数组——`fetchModelListing` 会正常返回空 ids，`build()` 据此 assemble 出空快照，用户所有模型瞬间不可用。现在 `build()` 把"fulfilled 但 ids 为空"归一化为失败，走既有 outage 兜底：保留上次成功的快照、标记为 stale、`onFallback` 上报，并保持退避重试。
- 加固只在**插件的服务路径**（`build()`）生效；底层 `fetchModelIds` 仍保留"空列表返回空数组"的语义，`tools/verify/live-check.mjs` 诊断脚本的 `advertised no models` 精确提示不受影响。

### 🧪 测试

- 新增 `tests/fixtures/go-models.ts`（线上 `/models` 精简录制，id + `recommended_api` + SDK 包名，32 模型）；`catalog-gateway.spec.ts` 覆盖三种协议映射、不可驱动协议与畸形字段的跳过、控制台所示模型的协议读取、真实 fixture 与低层读取器的空列表契约；`catalog.spec.ts` 覆盖「网关声明把新模型从 `inferred` 提升为 `document`」「文档端点表与网关冲突时文档优先」以及「网关返回空列表时保留上次成功快照」。关键用例均已反证变红。
- `tests/mock-gateway.ts` 新增 `listingDetail` 选项，可在 `/models` 里返回完整记录。
- `typecheck`、`lint`、`build` 通过；套件 **65 个测试文件 / 587 个用例**全绿。

## [0.1.110] - 2026-11-19

清理文档漂移、收掉已知的假红，并把 jsdom 升到当前最新。

### 🔧 适配

- **`jsdom` 升到 `31.0.1`**（Dependabot #13，`^30.1.3` → `^31.0.1`）：这是 npm 当前 `latest`。测试环境用的 jsdom 只供 `tests/*.tsx` 渲染组件，升级后全量套件通过，无 API 调整。合并 PR 时同步带入了 0.1.107 的 `package-lock` 版本字段。
- **README 能力表删掉「花费估算」行**（中英文）：该功能在 `0.1.103` 已移除，能力表却一直挂着 ✅——读者按表选插件，这一行是实打实的过期承诺。

### 🐛 修复

- **`tests/pinning.spec.ts` 不再偶发 `fetch failed`**。全量跑里出现过两种失败形态，根因不同：
  - 「opens a new pool after the old one was closed」：`closeDispatcher()` 只保证 undici 的池子消失，对端 socket 的收尾是异步的，原先固定等 200ms 在负载高时偶尔仍太短。改为轮询 `server.getConnections()` 归零，既消除竞态窗口，通常也比固定等待更快。
  - 「falls back to the system resolver when the pinned address is gone」：用例把「系统解析目标」的服务器绑在 `::1`，但 `localhost` 在 Windows 上解析到 `::1` 还是 `127.0.0.1` 不是契约；落到 IPv4 时回退连接会失败，表现为该用例偶发 `fetch failed`。改为同一端口再绑一个 `127.0.0.1`，两个家族都能命中同一台服务器（不用通配地址，否则会把 `127.0.0.3` 这个「死地址」也接走，让用例失去意义）。
- 改动后全量连跑 **20 轮 577 用例无一失败**。

### 🧪 测试

- `readme-consistency` 新增两条守护：能力表不得再出现已退役的能力（`花费估算` / `Estimated spend`），中英文各一条。已用「把该行加回去」反证过，测试会立即变红。
- `typecheck`、`lint`、`build` 通过；套件 **65 个测试文件 / 577 个用例**全绿，连跑 5 轮无失败。

## [0.1.109] - 2026-11-19

修复在 DSH master 上 `assertUsableApiKey is not a function` 的崩溃。

### 🐞 修复

- **API key 自检改为插件内联，不再依赖 `@deepseek-ai/dsh-llm` 的导出**。上游 `0ab4c8305c`（"refactor(llm): take the API key check from dsh-credentials"）把 `normalizeApiKey` / `assertUsableApiKey` 从 `dsh-llm` 移到了 `@deepseek-ai/dsh-credentials`，该提交只存在于 master，不在任何 `dsh-v*` tag 里——于是同一份插件代码在 `0.2.2-rc.5` 发布版上正常，在 master 构建上报 `llm2.assertUsableApiKey is not a function`，OpenCode Go 的用量面板、模型选择与请求鉴权三条路径全部失败。`0.2.2-rc.5` 的 `dsh-credentials` 还没有 `api-key.ts`，两个发行版没有任何一个共同的导出可导入，因此校验策略（trim 后要求可打印 ASCII、`empty` / `illegalCharacters` 两种拒绝）与 `INVALID_CREDENTIAL` 的错误文本由插件自己持有，两版行为一致。
- 新增 `src/api-key.ts`（`normalizeApiKey` / `assertUsableApiKey`），`src/index.ts` 的 `resolveApiKey` 改为调用本地实现。

### 🧪 测试

- 新增 `tests/api-key.spec.ts`（9 个用例）：合法 key 原样返回、静默 trim、空值与不可传输字符、可打印 ASCII 全区间、两种拒绝的错误文本与 `INVALID_CREDENTIAL` 代码、诊断不泄露密钥本身。
- `typecheck`、`lint`、`build` 通过；套件 **65 个测试文件 / 575 个用例**全绿。构建产物已不含对宿主 `assertUsableApiKey` 的调用。

## [0.1.108] - 2026-11-19

打包的 pi-ai 升到 1.5.2。

### 🔧 适配

- **`@earendil-works/pi-ai` 从 `1.5.0` 升到 `1.5.2`**：传递依赖 `@earendil-works/pi-schema`、`@earendil-works/pi-telemetry` 同步到 `1.5.2`。这是当前 npm `latest`（1.5.1 于 2026-11-09 发布，1.5.2 于 11-10 发布）。
- **核对过兼容性**：两个版本相对 1.5.0 的变化都是新增——可选字段（`refreshModelsAuth`、`disableContinuation`）、新 provider（Qwen Token Plan CN、Microsoft Decision）、cache warming 与 Anthropic message threads。插件用到的 `createProvider`、`getSupportedThinkingLevels`、`isContextOverflow`、`normalizeContext`、`getBuiltinModels` 与各 lazy API 的签名未变，`opencode-go` 内置模型目录逐字节相同。
- **README 版本表同步**：`README.md` / `README.en.md` 的 pi-ai 行改为 `1.5.2`。Dependabot PR #12 两次 CI 失败并非代码不兼容——全部 566 个功能用例都通过，只有 `readme-consistency` 的 2 个断言失败，因为 Dependabot 不会同步更新 README 里的版本表格。

### 🧪 测试

- `typecheck`、`lint`、`build` 通过；套件 **64 个测试文件 / 566 个用例**全绿。

## [0.1.107] - 2026-11-19

支持范围收窄到 DSH `0.2.2-rc.5` 及以后。

### 💥 破坏性变更

- **最低 DSH 版本改为 `0.2.2-rc.5`**：`engines.dsh` 与 21 个 peer 声明（20 个 `@deepseek-ai/dsh-*` 加 `cordis`）的下界从 `0.2.0-rc.1` 抬到 `0.2.2-rc.5`。此前的版本（含 `0.2.0`、`0.2.1` 全系与 `0.2.2-rc.1`–`rc.4`）不再支持，加载会被 DSH 的兼容门禁拒绝。
- **`@deepseek-ai/cordis` 只接受 `4.1.0`**：`4.0.x` 分支随旧范围一并移除。

### 🔧 适配

- **删掉 `LlmError` 的构造器回落路径**：`src/llm-error.ts` 原先为 `fromFailure` 出现之前的 `0.2.0-rc.1`–`0.2.2-rc.1` 保留了两条路径；现在直接调用 `LlmError.fromFailure`。
- **README 与测试同步**：`README.md` / `README.en.md` 的兼容性表与正文改为新范围；`tests/peer-coverage.spec.ts` 断言下界为 `>=0.2.2-rc.5`、cordis 恰为 `4.1.0`。

### 🧪 测试

- `typecheck`、`lint`、`build` 通过；套件 **64 个测试文件 / 566 个用例**全绿。

## [0.1.106] - 2026-11-19

适配 DSH 0.2.2-rc.5。

### 🔧 适配

- **开发依赖升到 `0.2.2-rc.5`**：24 个 `@deepseek-ai/dsh-*` 包从 `0.2.2-rc.3` 升级到 `0.2.2-rc.5`。`engines.dsh` 范围不变（`>=0.2.0-rc.1 <0.3.0-0` 仍覆盖 rc.5）。
- **显式补 `@deepseek-ai/dsh-error`**：rc.5 的精确 peer 链（`dsh-attachment@0.2.2-rc.5` 要求 `dsh-brand@0.2.2-rc.5`）让 npm 的自动 peer 补齐放不下这个包；`LlmError` 的 `extends HarnessError` 因此断链，`typecheck` 报 11 处 `code` / `message` 不存在。把它列入 `devDependencies` 后恢复。
- **源码零改动**：rc.3 → rc.5 的实质源码变更只有 12 个文件（web search、liveshare、tool-cordis、`llm-deepseek/translate.ts`，以及 `llm/src/error.ts` 新增 `CONTENT_REFUSED`），都不触及本插件使用的扩展面：`ctx.llm.registerAdapter` / `registerModelDiscovery`、`settings.section`、Remote/typert 与 client slots。
- **暂未跟进 `CONTENT_REFUSED`**：官方 `llm-deepseek` 现在会把 `stop_reason: "refusal"` 翻成这个错误码，并在失败前先上报已消耗的 usage。本插件的 OpenCode Go 走 pi-ai，网关是否透传 `refusal` 尚未验证，因此这次不改 `mapStopReason`。

### 🧪 测试

- `typecheck`、`lint`、`build` 通过；`npm ci` 干净重装后再跑一次仍通过，锁文件可复现。
- 套件 **64 个测试文件 / 566 个用例**全绿。

## [0.1.105] - 2026-11-18

内置模型快照刷新，并且发版时会拦住过老的快照。

### 🔧 适配

- **刷新内置目录快照**：`seed.snapshot.json` 从 2026-10-30（28 个模型）更新到当前网关（32 个模型，新增 `hy4`、`longcat-2.5-free`、`hy4-flash-free`、`qwen4-max`）。端点表随 0.1.104 的文档源修复一起读到，协议条目由 29 条增至 78 条，并修正两处：`qwen3.8-max` 与 `minimax-m3` 的线协议由 `anthropic-messages` 改为 `openai-completions`，以厂商端点表为准。

### 🐛 修复

- **`npm run seed` 在 Windows 上跑不起来**：esbuild 创建并写入 `scripts/.seed-build` 时稳定返回 `Access is denied`（同一路径用 `mkdir` 与 Node 都能写），快照因此无法刷新。改为直接以 Node 的类型剥离导入 TS 入口，第三方依赖照旧从本包 `node_modules` 解析——这正是原来那层 bundle 要保住的性质。

### 🧪 测试

- 新增 `check:seed`：快照超过 30 天即失败并打印刷新命令，`ci`、`release`、`publish-npm` 三条流水线都会执行它。
- 套件 **64 个测试文件 / 566 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.104] - 2026-11-18

厂商把端点表搬进了 Console 模型清单，文档源跟上。

### 🐛 修复

- **文档源改指 `models.mdx`**：上游把 `go.mdx` 改写成套餐价页面，`Model ID` / `Endpoint` 表搬进了 `console/models.mdx`。两个镜像仍返回 200，于是每次构建都读到一个没有可用表格的文档——目录降级到内置快照，未收录模型的协议只能靠推断。`GO_DOC_URLS` 现指向 `models.mdx`，端点表与协议恢复为厂商原文。
- **额度表没有继任者**：上游现在只公布三档套餐价（`Go` / `Go Teams` / `Go Plus`），不再逐模型给月度上限。`go-limits.ts` 的转录仍是 `quotas` 的唯一来源，本文档只为协议服务——缺一张表不影响另一张。
- **discovery 也认 `models*.mdx`**：只认 `go.mdx` 的发现逻辑会递回一个存在但没有表的文档，正是这个模块要避免的失败。
- **已读路径不再重复请求**：缓存里残留的 `services/www` 旧路径此前每次构建花 4 个请求（remembered 一轮、discovery 合并后又一轮），现在只花 2 个；面板的失败清单也不再让同一个 URL 出现两次。

### 🧪 测试

- 新增 `models.mdx` 真实版式的解析用例：表格包在滚动组件里、端点列同时出现 `/responses`、`/chat/completions`、`/messages`，以及插件不认识的 `/systemone/...`（必须丢弃）。
- 新增「已读路径只读一次」用例，断言一轮构建里每个 URL 只被请求一次。
- 联网契约测试不再钉死 `minimax-m3.1-flash`：上游已把它移入退役表，改为断言表格确实被读到（id 数 > 10 且协议种类 > 1）。
- 套件 **64 个测试文件 / 566 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.103] - 2026-11-17

去掉估算花费。

### 🔥 移除

- **估算花费**：用量面板不再显示「估算花费」与「未定价 token」，请求日志详情不再显示单条花费。这套估算按 models.dev 单价 × provider 回传 token 计算，面板自己就写着「不是账单」，订阅端点（Go）下连对账价值都没有——删掉它同时去掉了约 200 行定价代码。
- 连带删除：`MeterRates` / `CatalogRates` / `usableRates` / `spendOf` / `costOf`、`MeterTotals.estimatedUSD` 与 `unpricedTokens`、`RequestLogRecord.costUsd`、`RequestSpan.finish` 的第四个参数、五条本地化文案。
- **保留**：catalog 的模型单价（模型列表里的 `$input / $output`），那是目录事实，不是估算。

### 🧪 测试

- 删除 `tests/usage-spend.spec.ts`、`tests/usage-pill-spend.spec.tsx`；相关断言从 adapter、meter、请求日志的用例里移除。
- 套件 **64 个测试文件 / 561 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.102] - 2026-11-15

去掉桌面版面板的频道选择器。

### 🔄 回退

- **移除频道下拉框**（0.1.101 引入）：`stable` 的 feed 目前仍返回 404，选择器只能把人切到一个空频道，比不显示更误导。面板回到单一读数——「源：`<地址>` · 来源 · 频道 · 平台」那一行保留，足以看出读的是哪个 feed。
- 插件配置同步去掉 `desktopChannel`。`resolveDesktopFeedSource` 的 `channel` 覆盖保留为内部能力，等第二个频道真正发布时再接 UI。

### 🧪 测试

- 套件 **66 个测试文件 / 581 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.101] - 2026-11-15

桌面版面板可以选频道了，而不是只显示一个。

### ✨ 改进

- **面板新增频道选择器**：`跟随应用` / `nightly` / `stable`。选择写进插件配置 `desktopChannel`（默认 `auto`），Host 侧每次查询按它解析 feed，客户端随后强制重验一次。
  - `auto` 是「跟随应用」：仍然读 `app-update.yml` 封装的频道，被桌面设置里的 `updates.channel` 覆盖——与 shell 自己的顺序一致。
  - `nightly` / `stable` 只是**固定面板读哪个 feed**，**不改 DSH 自身的更新频道**：那属于 Electron 主进程，插件够不到（见 0.1.99 的分析）。
- 解析器接受 `channel` 覆盖；`auto` 被当作「不覆盖」而不是频道名。fallback 路径同样尊重固定频道，所以没有安装桌面版时也能对比两个频道的地址。

### 🧪 测试

- `desktop-source` 补三条：固定频道压过封装值与桌面设置、`auto` 等价于跟随、无安装时固定频道仍生效。
- 配置项在各测试的字面量里补齐。
- 套件 **66 个测试文件 / 581 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.100] - 2026-11-15

桌面版面板显示它跟随的源。

### ✨ 改进

- **面板显示 feed 来源**：`DesktopReading` 新增 `feedUrl` 与 `feedOrigin`（`app-update.yml` 或 `fallback`）。设置页在下载地址上方多一行「源：`<地址>` · 来自已安装的应用 / 内置默认 · `nightly` · `win-x64`」——这样「读的是应用自己的频道」与「读的是内置回落地址」在界面上不再长得一样（0.1.99 之前它们确实一样）。

### 🧪 测试

- 契约测试补 `feedUrl` / `feedOrigin` 的保留与丢弃；面板测试断言这一行的文案。
- 套件 **66 个测试文件 / 578 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.99] - 2026-11-15

桌面版下载地址不再写死：跟随安装时封装的更新源与用户选择的频道。

### ✨ 改进

- **feed 地址按实际配置解析**（`src/desktop/source.ts`）：以前写死 `feeds/win-x64/nightly.yml`，与真实配置脱节——安装时封装的 `app-update.yml` 才是权威来源，用户还可能在桌面设置里切频道。现在每次查询都解析：读 `app-update.yml` 的 `url` 与 `channel`（优先用 `DSH_INSTALL_DIR` 推出的 `resources` 目录，其次可执行文件旁的 `resources` 与 macOS 的 `Contents/Resources`），再用 `%APPDATA%/@deepseek-ai/dsh-desktop/desktop/settings.json` 的 `updates.channel` 覆盖（与 shell 自己的应用顺序一致），平台目录从 `url` 路径里取，最后拼成 `<url>/<channel>.yml`。
- **缓存按地址失效**：切换频道后不再沿用旧频道的 6 小时缓存。
- **CLI profile 仍可用**：没有 `app-update.yml` 时回落到原先的固定地址，面板不会因此消失。
- `DESKTOP_FEED_URL` / `_PLATFORM` / `_CHANNEL` 保留为 fallback 的别名，公开面不变。

### 🧪 测试

- 新增 `tests/desktop-source.spec.ts`（8 条）：封装地址、用户覆盖、坏设置、无尾斜杠、平台推导、无安装回落、可执行文件旁布局、缺 `url` 的配置。
- 套件 **66 个测试文件 / 577 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.98] - 2026-11-14

文档：把这次事故的教训写成开发约束。

### 📝 文档

- **README 新增「新增一个 Remote 命名空间时」**（中英双语）：一个命名空间要在客户端存在，descriptor 必须同时出现在 `src/<name>/contract.ts`、`src/remotes.ts` 与 `src/client/index.ts` 的 `$mount` 三处；能挂到已有命名空间上的方法就不要新开命名空间（`opencodeGoUpdate` 现在同时承载插件更新与桌面版下载）。附发版前三条检查：类型/静态检查/测试全绿、两条结构性不变量仍绿、**装进真实 profile 打开设置页看 `/api/<namespace>/<method>` 是否发出**——单元测试全绿不等于插件挂上了，这正是 0.1.92–0.1.96 连发五版的原因。

### 🧪 测试

- 套件 **65 个测试文件 / 569 个用例**全绿。

## [0.1.97] - 2026-11-14

桌面版下载面板真正可用：不再依赖第二个 Remote 命名空间。

### 🐛 修复

- **桌面下载改走 `opencodeGoUpdate` 命名空间**（`src/update/contract.ts`、`src/update/service.ts`）：一个 Remote 命名空间要在客户端存在，必须同时列在宿主 contribution 和客户端 `$mount` 里；漏掉一侧客户端就读不到，而把它写进主 `inject` 会让整个设置分区消失（0.1.92）。宿主端点 `/api/opencodeGoDesktop/readDesktop` 一直返回 200，客户端却始终没建出对应命名空间——那层过滤在宿主生成代码里，绕开它比继续猜更可靠。两个方法（`readDesktop` / `refreshDesktop`）现在挂在**已验证可用**的 `opencodeGoUpdate` 上：一个命名空间四个方法，两侧列表天然一致。
- 删除 `src/desktop/contract.ts` 与 `src/desktop/service.ts`；`src/desktop/feed.ts` 保留，解析与缓存逻辑不变。
- 设置页改为从 `remote.opencodeGoUpdate.readDesktop()` 读取；宿主版本旧、没有这两个方法时该行降级为「服务未就绪」，其余面板不受影响。

### 🧪 测试

- 实测：页面加载后 `/api/opencodeGoUpdate/readDesktop` 正常发出，下载地址进入面板。
- 套件 **65 个测试文件 / 569 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.96] - 2026-11-14

让桌面版下载面板真正可用：0.1.94/0.1.95 把它修成了「永远未就绪」。

### 🐛 修复

- **`remote.opencodeGoDesktop` 读不到**（`src/client/index.ts`、`src/client/Section.tsx`）：Cordis 拒绝对未在 `inject` 里声明过的服务读取（`cannot get property "…" without inject`），所以 0.1.94 把命名空间从主 inject 移除后，页面里的防御性读取永远拿到 `undefined`——分区回来了，下载那一行却永远显示「服务未就绪」。现在改用本项目既有的 holder 模式（与 `pluginManager` 同构）：主 inject 仍不含它，另开一个 `scope.inject(['remote.opencodeGoDesktop'], …)` 填 holder，controller 从 holder 读。命名空间存在时功能可用，不存在时优雅降级，主分区永不消失。
- **客户端 `$mount` 的 desktop descriptors**（0.1.95 已补）：宿主端点 `/api/opencodeGoDesktop/readDesktop` 一直是 200，缺的一直是客户端这一侧的挂载——`$mount` 的 contribution 里没列出 descriptor，命名空间就不会在客户端存在。

### 🧪 测试

- 套件 **65 个测试文件 / 571 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.95] - 2026-11-14

补上 0.1.94 没修完的那一半：桌面版下载面板在客户端根本没有对应的命名空间。

### 🐛 修复

- **客户端 `$mount` 漏了 desktop descriptors**（`src/client/index.ts`）：一个 Remote 命名空间要在客户端存在，靠的是客户端自己 `$mount` 的 contribution 里列出它的 descriptor，宿主注册只是另一半。0.1.92 只改了 `src/remotes.ts`，忘了改 `src/client/index.ts` 里那份镜像列表，于是 `opencodeGoDesktop` 在宿主存在、在客户端不存在——`ctx.inject` 因此永远不满足，整个设置分区不注册，用户看到的就是「插件装了，设置里没有」。0.1.94 让分区不再消失（改成防御性读取），但下载那一行仍然只会说「服务未就绪」，因为命名空间确实不存在。现在两侧列表一致。
- **新增结构性不变量**（`tests/remote-mount.spec.ts`）：对着两个文件断言「客户端挂载的 Remote 集合 == 宿主注册的集合」，并点名 `desktopRemote`，防止下次只改一边。

### 🧪 测试

- 套件 **65 个测试文件 / 571 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.94] - 2026-11-14

修复 0.1.92 引入的回归：设置页里的整块分区消失。

### 🐛 修复

- **设置页分区在桌面端整体消失**（`src/client/index.ts`、`src/client/Section.tsx`）：0.1.92 把 `remote.opencodeGoDesktop` 写进了 `ctx.inject` 的依赖列表。Cordis 的 inject 是「全部满足才执行」——某个 namespace 没挂上时，注入回调根本不运行，于是**整个设置分区不注册**，用户看到的就是「插件装了，设置里没有」。现在它不在 inject 列表里，改在 controller 里读取：命名空间缺失、或 Cordis 对未声明服务的读取直接抛错，都被捕获成「服务未就绪」，下载那一行自己说没准备好，其余面板照常渲染。
- 顺带把桌面下载面板的降级路径补成两条：命名空间为 `undefined`，以及读取时抛错，都归为 `remote-not-mounted`。

### 🧪 测试

- 新增一条用例专门覆盖「Cordis 对未声明服务的读取抛错」这条路径。套件 **64 个测试文件 / 568 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.93] - 2026-11-13

跟进 DSH `0.2.2-rc.3`。上游 `rc.1 → rc.3` 之间对插件只有一处**类型收窄**，运行时零破坏。

### 🔧 适配

- **`LlmError` 的 `code` 收窄为内置联合类型**（`0.2.2-rc.2`）：构造函数从 `code: string` 改成 `code: BuiltinLlmFailureCode`，同版本新增 `LlmError.fromFailure()` 供「provider 自己选的 code」使用。本插件有三个 code 刻意在联合之外——`USAGE_UNAVAILABLE`、`DOCUMENT_UNAVAILABLE`、`MODEL_METADATA_UNAVAILABLE`，它们描述用量探测与文档抓取，不是模型请求失败，内置分类里没有对应词。新增 `src/llm-error.ts` 的 `llmFailure()`：运行时若 `fromFailure` 存在就走它，否则回落到构造函数（`0.2.2-rc.1` 及更早的构造函数只校验「非空字符串」，所以声明范围内的老宿主继续可用）。6 处构造改为调用它。
- **devDependencies 从 `0.2.2-rc.1` 升到 `0.2.2-rc.3`**（24 个包）。

### 🔍 兼容性核查（结论：其余零破坏）

- `rc.1 → rc.2`：`dsh-llm` 除 `LlmError` 外只有内部重构（`projectToolUpdates` 的 addition-only 基线重建、`LLM_FAILURE_CODES` 常量表、`attribution` 新增 `DSH_USER_AGENT_SUFFIX`）；`dsh-typert-protocol`/`registry`、`dsh-attachment`、`dsh-timeout`、`dsh-brand`、`dsh-launch-environment` **src 零变化**；`ui-slots` 新增 `hoc` slot kind（纯增，插件只用 `InjectFace`/`PropsRuntime`）；`dsh-credentials` 的 `CredentialInfo` 新增可选 `masked`（纯增）；`dsh-fs` 新增导出（纯增）。
- `rc.2 → rc.3`：`ui-sidebar` 新增 `sidebar.session.action` hoc slot 与 `SidebarSessionActionOwnerProps`、`ui-primitives` 新增 `IconUploadOutline*`（都是纯增）；其余相关包零变化。
- **工具更新投影的变化不影响本插件**：插件注册的 adapter 没有声明 `toolUpdate` 模式，`projectToolUpdates` 走的是「未声明」的默认路径。
- **`PLATFORM_MODULES`**（`packages/client/web/src/platform.ts`）在 `rc.1 → rc.3` 之间一字未改，`scripts/build.mjs` 的断言仍然成立。
- `cordis` 仍是 `4.1.0`，pi-ai peer 仍是 `^1.3.0`（devDep `1.5.0` 满足）。

### 🧪 测试

- 套件 **64 个测试文件 / 567 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.92] - 2026-11-13

设置页新增「桌面版」一栏：一次点击读出官方发布源上最新的桌面端安装包地址。

### ✨ 新增

- **桌面版下载地址检查**（`src/desktop/`）：读取 `https://download.deepseek.com/dsh-desk/feeds/win-x64/nightly.yml`，显示最新安装包的版本、发布时间、大小、灰度比例、SHA-512 与下载地址；地址可一键复制，或用浏览器打开。数据源是官方发布 feed，**只读**——插件不下载、不校验、不安装任何东西，安装决定留在用户手里（校验 `sha512` 意味着先拉一个约 286 MB 的包，这不是设置页一次点击该做的事）。
  - 该 feed 把安装包地址与摘要写成 `key: >-` 折叠块标量。逐行读 `key: value` 会把这两个最关键的字段读成空串；解析器先把折叠块拼回键上再读。
  - 三种结果严格区分：有安装包（`ready`）、发布源答了但没为该平台发布包（`empty`）、发布源没响应（`failed`）。第三种不会被渲染成「没有新版本」。
  - Host 侧缓存 6 小时、单次请求 10 秒超时，失败静默降级为「未知」而不是让设置页报错；「检查下载地址」始终强制重验。
  - Remote 方法 `opencodeGoDesktop/readDesktop` 与 `refreshDesktop` 都声明零参数，与既有 Remote 一致（网关客户端会拒绝参数个数与声明不符的调用，所以强制刷新是独立方法而不是一个 `force` 标志）。

### 🐛 修复

- **上游 `go.mdx` 又一次搬家**（`src/catalog/go-doc.ts`）：上游把 `services/www` 重命名成 `services/site`，两个镜像（GitHub raw 与 jsDelivr）同时 404，厂商自己声明的端点表随之读不到——那是协议判定的第二级证据。地址已更新；`tests/go-doc-url.spec.ts` 对着线上仓库断言，会继续盯着它。

### 🧪 测试

- 新增 `desktop-feed`、`desktop-contract`、`desktop-panel` 三个测试文件。套件 **64 个测试文件 / 567 个用例**全绿，`typecheck`、`build`、`lint` 通过。

## [0.1.91] - 2026-11-04

图片预算预设的三个选项改用同一套口径：**像素数 + MiB**。

### 🐛 修复

- **`2048×2048` 会被读成宽高上限，实际是面积上限**：`maxPixels` 的语义是整张图的像素总数，缩放按 `sqrt(maxPixels / 宽×高)` 等比进行——一张 3000×1000（300 万像素）的图**不会**被缩，尽管宽超过了 2048。三个选项现在统一显示像素数（`4.19M px` / `1.44M px` / `4.00M px`），并在 hint 里写明「像素数为整张图的面积上限，超出时按等比缩放」。
- **单位混用**：`1MB`/`20MB`/`6MB`/`4.5MB` 背后的值本来就是 1024 进制（`1024*1024`、`20*1024*1024`、`4718592`），文案却写 MB。现在统一标 `MiB`；`400 KB` 保留十进制（400,000 整），并补上数字与单位间的空格。
- **同一行两种进制**：「本插件」那行原本是 `400KB`（十进制）紧跟 `6MB`（二进制）。

### ✨ 改进

- 三个预设现在口径一致、可直接比较大小；「本插件」原写作 `144万像素`，与另外两项的尺寸写法不同类，现在三项都是像素数。

## [0.1.90] - 2026-11-04

跟进 DSH `0.2.2-rc.1`（Cordis `4.1.0`）。

### 🔧 适配

- **`@deepseek-ai/cordis` peer 范围补 `4.1.0`**：DSH 把 Cordis 从 `4.0.6-alpha.2` 提到 `4.1.0`，但 `vendor/cordis` 的源码在这两个版本之间**一行未改**（只有 `package.json` 的 version），`'internal/config'` 仍是 `(fiber, next)` 形态——0.1.89 的双签名兼容代码继续正确，无需改逻辑。
- **devDependencies 升到 `0.2.2-rc.1`**，`@deepseek-ai/schemastery` 随 `dsh-settings` 的 peer 要求到 `~3.19.0`；新增 `@deepseek-ai/cordis-plugin-loader` 与 `@deepseek-ai/cordis-plugin-include` 的 `1.1.0`（Cordis 4.1.0 的 peerOptional，否则 npm 报 ERESOLVE）。

### 🔍 兼容性核查（结论：宿主 API 对插件零破坏）

- `dsh-llm`：只有 `content.ts` 的工具声明重建逻辑变了；插件用的 `contentHasImage`、`requestImageHandleText` 未动。
- `dsh-typert-protocol`、`dsh-attachment`、`dsh-timeout`、`dsh-brand`、`dsh-credentials`、`dsh-launch-environment`：`src` 零变化。
- `ui-slots`：新增 `hoc` slot kind 与 `HocRenderOpts`/`HocShare`，`InjectFace`/`PropsRuntime` 保留。
- `ui-sidebar`：`sidebar.panellist` 的 SlotMap 声明一字未改，只是渲染改由新的 `sidebar.panel.icon` factory 包裹，对注册方透明。
- `ui-primitives`：**移除**了 `useAnchoredPosition` 与 `AnchoredPositionOptions`——本插件未使用。
- `PLATFORM_MODULES` 与 `build.mjs` 的断言列表仍完全一致。
- rc.1 里三条面向插件的迁移（`agent.model` 取代 `agent/request` 改路由、Session Projection 注册改异步、`tools.resolve/executable`）本插件都未使用。

### 🧪 测试

- 套件 **61 个测试文件 / 527 个用例**全绿，`typecheck`、`build`、`lint` 通过。`metadata-etag` 与 `pin-wiring` 各有一条并发时序 flaky，单跑与重跑均通过，与本改动无关。

## [0.1.89] - 2026-11-03

跟进 DSH `0.2.2-alpha.3`（Cordis `4.0.6-alpha.2`）与 pi-ai `1.5.0`。

### 🔧 适配

- **`internal/config` 监听器双兼容**：Cordis 4.0.6 把所属 fiber 从 `this` 挪进了第一个参数，原来那个位置放的是候选配置——`'internal/config'(this: Fiber, config, next)` 变成 `'internal/config'(fiber, next)`。旧写法在 0.2.2-alpha.3 上 `this` 恒为 `undefined`，`this === ctx.fiber` 永远不成立，**baseURL 校验会静默失效**（不报错，只是不再拦非法值）。现在按位置取 `next`，把 `this` 或 `first` 中等于自己 fiber 的那个当归属者，两代 Cordis 都正确。
- **pi-ai `~1.4.0` → `1.5.0`**：插件用到的入口（`models`、`api/*.lazy`、`providers/opencode-go.models`、`utils/transcript`、根类型）签名未变，bundle 照常打包。
- **devDependencies 全部升到 DSH `0.2.2-alpha.3`**，`@deepseek-ai/schemastery` 随之上到 `~3.18.6-alpha.2`（`dsh-settings@0.2.2-alpha.3` 的 peer 要求）；`@deepseek-ai/cordis` 的 peer 范围补上 `4.0.6-alpha.1 || 4.0.6-alpha.2`，避免新宿主上出现 peer 警告。

### ⚠️ 行为变化

- **`gemini-4-argon` 不再列为可用**：pi-ai 1.5.0 把该模型标为 `google-generative-ai`（本插件不实现的第四种线协议），而网关仍在 listing 里公布它。结果是 Gateway 86 个模型中 85 个可用，`gemini-4-argon` 进 `unavailable` 并附上协议原因——这与插件一贯拒绝「静默的谎话」的做法一致：列出来只会在首次请求时失败。要恢复它需要实现 Google 协议，那是新增能力，不在本次适配范围。

### 🧪 测试

- 断言跟随上游改名（`gemini-4-argon-contributor` → `gemini-4-argon`）；Console 目录用例改为「86 个里 85 个可调用 + 唯一不可用者及其原因」；README 版本行同步。
- 新增 4 条 `internal/config` 监听器用例：4.0.5 的 `this` 形状、4.0.6 的首参形状、别人的 fiber 不碰、以及挂载尚无 fiber 时不得误判。套件 **61 个测试文件 / 527 个用例**，`typecheck`、`build`、`lint` 全绿。

## [0.1.88] - 2026-10-30

请求日志参考 DSH 内置统计：行内迷你阶段条、工具调用列、上下文装配列。

### ✨ 功能

- **行内迷你阶段条**：表格每行直接画 prep / 等待 / 输出比例条（含首字节刻度），hover 显示各段时长；和详情时间线共用同一套 block 渲染，无障碍朗读为按阶段汇总。
- **工具调用列**：记录每次请求实际调用的工具及次数（`read ×6`），表格里以 chips 展示，超 3 个折成 `+n`；32 个封顶、空名丢弃。
- **上下文装配列**：显示发送前估算输入（`~259K`），被收缩过的显示 `~918.7K → 126K` 并整格染琥珀色，hover 有精确数字；可点击列头按预估输入排序。
- **收缩不再静默**：之前"输出变短"行里无痕，现在哪次被收缩、为什么收缩，行里直接自证。

### 🧪 测试

- store（计数/排序/封顶/装配记录/运行态可见）、传输契约往返与脏数据、adapter 线上（工具采集/装配记录）、页面（迷你条/chips/装配格）；套件为 **61 个测试文件 / 523 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.87] - 2026-10-30

请求日志时间线换新颜：语义配色 + 进行中微光。

### ✨ 功能

- **语义配色**：准备用冷灰、等首字用琥珀、流式输出用绿色交替条纹，图例改胶囊药丸配实心圆点；全部取自 DSH 主题 token，深浅主题自动跟随。
- **进行中微光**：运行中的行尾巴长到"此刻"并带扫光动画，终态静止（`prefers-reduced-motion` 下自动关闭）；已完成的行用单测钉住绝不闪。
- **刻度修复**：轨道之前 `overflow: hidden` 把首字节/终点刻度外伸的 2px 裁掉了，等于没画；现在轨道可见溢出，条形内缩成小胶囊，首字节刻度带光晕以区别终点线。

### 🧪 测试

- 新增进行中微光用例，既有终态用例追加"无微光"断言；套件为 **61 个测试文件 / 514 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.86] - 2026-10-30

时间线细分收尾，网关 `400 context_length_exceeded` 在插件侧提前装配。

### ✨ 功能

- **时间线细分**：流式段按 `streamMarksMs` 切成深浅交替块，首字节刻度标出网关应答位置，图例按阶段合并（两色流式只记一项），半程刻度居中，详情 label 固定宽度对齐。
- **上下文装配**：发送前保守估算输入（`3 字符 ≈ 1 token` + 消息/工具/图片/文件开销，预留 `2048`），输入占满窗口直接抛 `CONTEXT_WINDOW_EXCEEDED` 让宿主压缩，输入加输出会超则收缩本次 `maxTokens`；历史原样发送，不截断、不总结。

### 🧪 测试

- 新增 `tests/context-fit.spec.ts`（估算、透传、收缩、路由默认收缩、超窗提前失败、两条真 socket 线上用例）；时间线两处断言按浏览器归一化与合并图例修正；套件为 **61 个测试文件 / 513 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.85] - 2026-10-30

设置页打开旧目录时自动跟进重读，直到拿到最新的为止。

### ✨ 功能

- **目录跟进**：读到 `cached` 的旧目录就每 5 秒静默重读一次，转正即停、卸载即撤。跟进是普通读数，Host 按自己的 5 分钟退避决定何时真问网关，不多发请求、不闪加载态。
- 后台刷新本就每次重启触发一次（挂载预热），这次补的是"让用户看得见它完成"：以前页面定格在旧日期，现在几秒后自己变新。

### 🧪 测试

- 转正即停、失败续跟且不碰页面、卸载即撤；套件为 **60 个测试文件 / 501 个用例**。

## [0.1.84] - 2026-10-30

冷目录不再冷：包里自带发布时生成的 28 模型种子，新装开箱即答；过期封顶 24 小时，定时主动刷新。

### ✨ 功能

- **捆绑目录种子**：`npm run seed` 用公开接口实抓一次写入 `src/catalog/seed.snapshot.json`；磁盘为空时直接用它回答并后台刷新，磁盘永远优先，端点对不上直接作废。
- **过期封顶**：超 24 小时未刷新一律算过期并后台更新，无论 `refreshMinutes` 设多长；60 分钟默认不受影响。
- **定时主动刷新**：挂载后按 `min(refreshMinutes, 24h)` 起搏，长期运行的进程不用等请求来触发；卸载时清理。
- **更新必落盘**：后台刷新成功即写回磁盘缓存，重启从新的接着用（本来就是如此，本次用单测钉住）。

### 🧪 测试

- 种子有效性、断网秒回、跨端点拒绝、磁盘优先、刷新落盘、封顶规则；套件为 **60 个测试文件 / 498 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.83] - 2026-10-30

请求日志的起点挪到"第一个字节之前"：目录等待计入准备耗时，目录／凭证失败也留行。

### ✨ 功能

- **准备耗时含目录等待**：行在发请求前就建好（协议后补），冷目录的几秒不再是隐身时间；`prepMs` 口径更新为"整段本地耗时"。
- **失败必留行**：未知模型、凭证缺失、非法超时配置等"第一个字节之前"的失败，以前没有任何记录，现在各记一条（含错误码、无用量）。

### 🐛 修复

- 提前终止且从未进 `try` 的失败路径曾绕过收口（`try` 之前的 `throw` 到不了它的 `catch`），本次把四处前置 `throw` 全部接到同一个收口。

### 🧪 测试

- 新增：协议后补、未知模型行、凭证缺失行；套件为 **59 个测试文件 / 490 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.82] - 2026-10-30

时间线补齐四处体验：突发注记、无障碍朗读、中间刻度、刷新节流；等待时长升为可排序列。

### ✨ 功能

- **等待列 `等待`／`Wait`**：首字减准备，老记录无准备值则等于首字；可点击排序找网关侧最慢的请求。
- **突发注记**：整轮一次送达的行（有首字、无有效输出段、已结束），时间线图例直接注记，不再像缺了一段。
- **无障碍朗读**：时间线带 `role="img"` 与一句中文／英文摘要，读屏用户直接听到结论。
- **中间刻度**：50% 处一根线加一个值，长请求一眼有比例感。
- **刷新节流**：有请求中时自动刷新从 1 秒放宽到 2 秒，整表重渲染的开销减半。

### 🧪 测试

- 等待列排序、突发注记出现与否（含跑中不行）、无障碍标签存在。
- 套件为 **59 个测试文件 / 487 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.81] - 2026-10-30

请求明细里多了一条可视化时间线：准备／等待首字／输出三段一目了然，准备耗时同时升为可排序列。

### ✨ 功能

- **请求时间线**：点开任意请求的明细，第一行就是一条三段式时间线（准备 → 等待首字 → 输出）加结束刻度，图例带每段毫秒数；跑中的请求每秒刷新，线会跟着长出来。缺字段的老记录降级显示，不编数。
- **准备耗时成列**：新增 `Prep`／`准备` 列，可点击排序找准备最慢的请求；明细里原有的准备耗时行保留。
- 文案新增 3 组中英对照（准备列头、等待首字、输出中）。

### 🧪 测试

- 时间线渲染（标签与各段毫秒数）、准备列排序、文案 parity。
- 套件为 **59 个测试文件 / 484 个用例**，`typecheck`、`lint`、覆盖率门禁全绿。

## [0.1.80] - 2026-10-30

请求日志表格的两列不再无限撑宽：长会话标题与长模型名截断显示，悬停看全名。

### 🐛 修复

- **会话列封顶 340px**：整句中文标题不再把整行撑开、把输入／缓存列挤出可视区；超长截断加省略号，悬停显示全标题加会话 id。
- **模型列封顶 220px**：覆盖 30 字符的模型 id 仍有富余；悬停显示完整模型 id。

### 🧪 测试

- 会话悬停断言更新为"标题 · id"；页面 21 个用例全绿。

## [0.1.79] - 2026-10-30

请求日志的"首字耗时"拆成两段：本地准备与网关等待分得清，慢在哪一侧一眼可辨。

### ✨ 功能

- **新增准备耗时 `prepMs`**：从请求开始到 HTTP 实际发出的本地耗时（目录、转换、图片）。打点在 SDK 发起 fetch 的那一刻，跑中的行即时可见，`finish` 复用同一时间点。
- 读法：准备耗时大 → 慢在本地（冷目录／图片／历史转换）；它小但首字大 → 慢在网关／模型侧。页面明细新增"准备耗时"一行；老快照没有该字段，读作缺席。

### 🧪 测试

- 准备耗时断言：跑中可见、完成保留、过线保留、不超过总耗时；页面明细显示 `Preparation` 与 `1.23s`。
- 套件为 **59 个测试文件 / 482 个用例**，`typecheck`、`lint` 全绿。

## [0.1.78] - 2026-10-30

请求日志从"结束才落盘"改为"一请求就知道"：请求开始即有一条"请求中"占位行，结束时原位补全。

### ✨ 功能

- **请求开始即可见**：`start` 时立刻写入一条 `running` 占位行（模型、会话、shape、协议、图片估算都在），`request`/`status`/首字到达时原位更新该行；`finish` 按 `seq` 原位补全为完整记录。占位行若中途被新请求挤出环，`finish` 回退为追加，完成记录不丢。
- **提前终止不再无声丢失**：消费者提前停掉流（此前连结束记录都没有），现在记一条 `ABORTED`。
- **页面跟得上**：请求中行显示"请求中 · N 秒"并读秒，行首品牌色左 rule；请求中不计入失败数、不进失败筛选、结果分组自成一组；有请求中时页面每秒自动刷新一次，跑完即停。
- **首字即时可见**：首个 token 到达即写入首字耗时，`finish` 复用同一时间点算解码窗口。

### 🧪 测试

- 新增用例 6 个：占位即写、原位补全、挤出回退、过线解析、提前终止记 `ABORTED`、页面请求中展示/统计/筛选/分组。
- 套件为 **59 个测试文件 / 481 个用例**，`typecheck`、`lint` 全绿。

## [0.1.77] - 2026-10-29

请求日志从"默认开启的常驻功能"改为"默认关闭的排查工具"：开关关闭时不再留一排空入口。

### ✨ 功能

- **请求日志默认关闭**：新装、新 profile 开箱即无请求日志、无侧边栏入口、无会话标签页。以前没写过该字段的旧 profile，升级后同样读到关闭（与 schema 默认一致）。
- **关闭即隐藏全部入口**：总开关关闭时，侧边栏条目、主区域面板、会话内「请求日志」标签页、设置页的"打开请求日志"按钮一并取消注册——"关"读起来就是功能没了，而不是一排进不去的入口。打开开关后三处即时出现、关闭后即时消失，无需重启；无设置页面的组合保持原样（无开关可关，不撤入口）。

### 🧪 测试

- 新增联动用例：关闭时三入口缺席、设置分组保留；打开后三处注册且只注册一次、侧边栏与面板同 id；再关闭时三处 dispose 均被调用。
- 默认值断言改为关闭；旧字段回退、复选框初始状态同步更新。
- 套件为 **59 个测试文件 / 475 个用例**，`typecheck`、`lint` 全绿。

## [0.1.76] - 2026-10-28

跟进上游 `deepseek-harness`（`0.2.1-rc.3` → `0.2.1-rc.4`）与 `llm-pi-ai` 行为变更。

### 🐛 修复

- 后段 system 文本包 `<system-reminder>`：此前直接折成裸 user 文本，与上游 `llm-pi-ai` 的回退行为不一致（提醒语义丢失，且未转义闭合标签）。现与上游同款包装/转义/空跳过；Go 路由模型均无原生 in-history 支持，走回退分支。
- 路由默认容量 `262144/32768` → `1000000/128000`：与上游 `llm-pi-ai` 同步上调的三无模型猜测值，仅影响无来源给出容量的模型。

### ⬆️ 依赖

- `@deepseek-ai/*` devDeps `0.2.1-rc.3` → `0.2.1-rc.4`；`build.mjs` 内嵌的 `PLATFORM_MODULES` 已按 `rc.4` 复核（与 `0.2.2-alpha.2` 一致，无增删）。

### 🧪 测试

- 新增用例 4 个（提醒包装/转义/空跳过；未知模型走新路由默认值）。
- 套件为 **59 个测试文件 / 474 个用例**，`typecheck`、`lint` 全绿。

## [0.1.75] - 2026-10-27

两处经实测复现确认的修复（此前优化清单中的误报已逐条撤回：证书回落、`undici` 动态导入、边缘判定、`mapUsage` 单通道、google 协议、图片目标覆盖等均为设计如此，不改）。

### 🐛 修复

- 只改 `retryPolicy` 现在会重注册路由：宿主在注册时捕获重试策略，此前 `syncRoute` 只比较 `modelVisibility`，纯重试编辑会被静默吞掉（复现：挂载后仅改重试，`replace` 次数为 0；修复后为 1）。对齐 `llm-pi-ai` 的 `registrationFacts` 做法。
- 非法 `streamIdleTimeoutMs`（如 `NaN`）提前失败：`NaN` 能穿过 profile schema，此前会一路走到 `idleWatchdog` 中途抛裸 `Error`（且已读过凭证）。现在请求前以 `INVALID_CONFIG` 明确拒绝，不读凭证、不发请求。镜像上游 `llm-pi-ai` 对同一字段的 resolve 期校验。

### 🧪 测试

- 新增用例 4 个：重试单改重注册、无变化不注册、可见性仍触发；`NaN` 超时在读凭证前拒绝且零请求。
- 套件为 **59 个测试文件 / 470 个用例**，`typecheck`、`lint` 全绿。

### ⬆️ 依赖

- `@deepseek-ai/dsh-*` devDeps `0.2.1-rc.2` → `0.2.1-rc.3`（此前未提交的本地同步，随本版入库）。

## [0.1.74] - 2026-10-23

图片预算三选一 + pi-ai 升到 1.4.0。

### ✨ 功能

- 新增 `imageBudgetPreset`（三选一，默认 `dsh`）：`dsh`（2048×2048／1MB／20MB，宿主自带值）、`dshopencodego`（本插件原来的 144 万像素／400KB／6MB）、`pi-ai`（目录里的 2000×2000／4.5MB，整单沿用 20MB——pi-ai 没发布过整单上限，取其目录里常见的单模型上限，恰好等于 DSH 整单值）。以前没写过这三个数字的配置，升级后自动读到 DSH 那套；以前写过的，三个旧字段不再读取（会被忽略不会报错），按新预设重选即可。
- 设置页新增下拉框切换预设；超出预设仍走原来的明确拒绝＋宿主 offload，不变。

### ⬆️ 依赖

- `@earendil-works/pi-ai` ~1.3.0 → ~1.4.0（mesh 目录确认 `minimax-m3` 仍是 anthropic 协议，行为无变化；全量门禁通过，仅 README 版本号用例需同步）。

### 🧪 测试

- 新增预设映射与默认值断言、设置页切换用例；移除三个旧数字字段的夹具。
- 套件为 **59 个测试文件 / 466 个用例**。

## [0.1.73] - 2026-10-23

请求日志明细新增"内容拆分"：2.8MB 的请求体到底多少是图片，一眼可见。

### ✨ 功能

- 明细在"请求体"下新增一行"**文本 X ／图片 Y**"：图片是各去重后附件按 base64 估的占比（单张按路由编码上限封顶，去重与占位规则与发送侧一致），文本是总数减图片的剩余，两者恒等于请求体总数。base64 图片基本压不动——图片 dominant 的请求，gzip 也救不了，先看清再动手。
- 只有带图片的请求才显示这一行；纯文本请求保持原样。

### 🧪 测试

- `estimateImageWireBytes` 单测：无图为 undefined、去重、跳过 offloaded 占位、单张封顶。
- 明细用例：拆分行显示与隐藏；store 用例覆盖记录与 wire 编解码。
- 套件为 **59 个测试文件 / 464 个用例**。

## [0.1.72] - 2026-10-23

完整回退请求体 gzip（0.1.70 引入、0.1.71 改默认关闭）：网关不接受 `Content-Encoding: gzip`的请求体，开着直接空 body 400。代码回到 0.1.69 的状态开关、字段、包装、文档、用例一并移除；未知配置键（如残留的 `requestGzip`）会被忽略不会导致配置失效。

升级后可删掉 profile 里残留的 `requestGzip` 那一行不删也不影响。

## [0.1.69] - 2026-10-23

点标题，直接打开那个会话。

### ✨ 功能

- **会话标题可点击**：点一行里的标题就切到那个会话的对话（和侧边栏点会话同一个入口 `UiWorkspace.openSession`）。归档会话打不开——按钮照样在，点了会明说，而不是沉默。
- 无导航服务的组合里标题保持纯文本；打开失败（归档、服务卸载）显示一行可关闭的提示，不抛错不卡死。

### 🧪 测试

- `tests/request-log-page.spec.tsx` 新增打开成功（记录被点的 id）与打开失败（归档提示出现）用例。
- `tests/client-index.spec.ts` 的注入列表补上 `uiWorkspace` 与 `workspaces`。
- 套件为 **59 个测试文件 / 458 个用例**。

## [0.1.68] - 2026-10-23

本版把网关事件里"客户端其实拿得到"的值补进记录：协议、推理拆分、缓存写入、单轮花费、请求体大小、内容跨度。

### ✨ 功能

- 每条记录新增：**协议**（目录为该模型决定的 wire 协议）、**推理 token**（输出的子集，不计入任何总量）、**缓存写入 token**、**单轮花费**（与 since-boot 计量同一函数、同一费率，老行无）、**请求体字节数**（只量大小不碰内容）、**内容跨度**（首个到末个内容 token 的墙钟）。
- 明细面板新增对应行：协议、请求体（B/KB/MB）、推理拆分与缓存写入（跟在 token 串后面）、单轮花费（$，6 位小数封顶）、内容跨度（仅突发无速率行显示，解释那个 —）。
- 输入／输出／缓存三个列头加悬停口径说明：输入是未缓存的新增部分。
- 新增 `costOf`（`src/usage/meter.ts` 导出）：给单轮计价，不碰累加器；计量与行价永不分叉。

### 🐛 修复

- 网关改了 endpoint 表写法（完整 URL）且 `minimax-m3.1-flash-free` 更名：解析器本来就以后缀匹配所以没坏，坏的是 live 断言里写死的旧 id，已跟进。

### 🧪 测试

- `tests/request-log.spec.ts` 新增整行断言（协议／推理／花费／请求体）与"未知协议只丢字段不丢快照"。
- `tests/request-log-page.spec.tsx` 新增明细行断言（协议、推理 120、缓存写入 7、$0.001307、3.45 MB）。
- `tests/meter.spec.ts` 新增 `costOf` 单测（计价与无价）。
- 套件为 **59 个测试文件 / 456 个用例**。

## [0.1.67] - 2026-10-23

本版回答了两个"这数对吗"：tps 里离谱的几万、缓存命中的 100%。

### ✨ 功能

- **请求日志默认开启（排错详情默认关闭）**：记录的代价是一次调用加一次布尔判断外加一个有顶环形缓冲，换来的是每次排查都有逐请求轨迹可查。关掉则请求路径与没有该日志逐字节一致。
- **会话列显示会话标题**：行里写标题（拿不到时回退 id，悬停可见完整 id），会话筛选同时匹配标题与 id，按会话分组的组头同样显示标题。
- **页脚说人话**：`29 / 31` 改成"请求数：29（共 31）"——括号里是 Host 进程至今记录的总数，括号外是当前筛选命中的行数；两者相等时不显示括号。

### 🐛 修复

- **tps 把突发推送当成了生成速度**：网关把推理模型的一整轮攒到最后一次性推送（8 秒思考在 wire 上不可见，然后上百个 token 几毫秒内到达），按"输出／解码窗口"会算出每秒几万 token。现在记录末 token 时间：内容跨度不足 100ms 的算突发推送，tps 显示 — 且不计入平均。正常流式的值与之前完全一致（仍与宿主同一口径）。
- **会话 View 里表头和控制栏跟着滚走**：侧边栏整页有确定高度所以 sticky 生效；会话 View 里页面随内容长高，`overflow` 会把 sticky 头困在内容等高的盒子里。现把标题／统计／筛选装进一个 sticky 块钉在会话滚动区顶部，表头用实测高度让位，分页栏钉在底部——侧边栏整页不受影响。

### 🧪 测试

- `tests/request-log.spec.ts` 新增突发用例（两次 token 调用落在同一毫秒 → 无速率但耗时照记）与正常流失用例（两次调用间隔 200ms → 有速率）。
- `tests/request-log-page.spec.tsx` 新增标题显示用例（含标题搜索）与页脚用例（总数大于行数时显示括号）。
- `tests/config.spec.ts` 与 `tests/settings-controller.spec.ts` 的默认值断言改为开／关。
- 套件为 **59 个测试文件 / 452 个用例**。

## [0.1.66] - 2026-10-23

本版修了三处"看着不对"的地方，并给表格加上了排序与缓存命中率。

### ✨ 功能

- **请求日志支持列头排序**：点任意列头按该列排序，再点一次反向，当前方向标在列头上（▲／▼）。时间与数值列默认从大到小，名称列默认从 A 到 Z；排序后分页与分组照常工作。
- **新增「缓存命中」列**：输入 token 里走缓存的占比（缓存读取／（未缓存输入＋缓存读取）），统计条同步增加"平均缓存命中"。网关没报输入就没有占比——同样不编数。
- **会话 id 始终完整记录**：之前非 debug 模式只留前 8 位，两个会话共用前缀会被读成一个。会话 id 是会话身份、不是凭据，所以现在两种模式都存完整值；会话内的标签页也从前缀匹配改为精确匹配。

### 🐛 修复

- **设置页"打开请求日志"按钮点了没反应**：`ctx.layout` 之前是直接读的，而 Cordis 里没声明就读服务会抛异常——异常被吞掉，看起来就是"点了没反应"。现改为通过 `inject(['layout'])` 持有服务；拿不到服务时按钮会明确提示从侧边栏入口打开，而不是沉默。
- **会话输入框曾因 `remote.session` 未声明而崩溃**：`modelDirectories.directoryFor` 内部读会话的 remote 命名空间，调用它的 scope 必须声明该命名空间。现已补上 `remote.session`。
- **会话内标签页的表头会跟着滚走**：侧边栏整页有确定高度、表格自己滚，`sticky` 表头正常工作；会话 View 里页面随内容长高，`.page` 与 `.tableWrap` 的 `overflow` 把表头困在了内容等高的盒子里。现按 `sessionId` 区分两种上下文——会话内不设内部滚动容器，表头直接贴住会话滚动区。

### 🧪 测试

- `tests/request-log-page.spec.tsx` 新增排序用例（默认最新优先 → 点耗时列最慢优先 → 再点翻转）与缓存命中用例（20/120 显示 17%，无输入显示 —，统计取平均）。
- `tests/request-log.spec.ts` 的会话断言改为完整值；`tests/client-index.spec.ts` 的注入列表补上 `layout` 与 `remote.session`。
- 套件为 **59 个测试文件 / 447 个用例**。

## [0.1.65] - 2026-10-22

本版把请求日志从"设置页里的一个浮层"改成**一个正经的页面**，并补上了 tok/s。

### ✨ 功能

- **请求日志有两个入口，同一个页面**：
  - **侧边栏图标 → 主区域整页**（跨会话看全部请求）。日志是进程级的数据，侧边栏是它该待的位置：位置固定、常驻可见，与 DSH 插件管理器同一个范式（`sidebar.panellist` + `main` 键控面板）。
  - **会话里的「请求日志」标签页**（`conversation.view`）：就地看**本会话**的请求，默认只显示本会话，回答"刚才那轮为什么慢"不用离开对话。
- **页面重做**：不再是半透明浮层，而是占满主区域的一整页——标题、统计、筛选栏固定，只有表格自己滚动；样式改用 DSH 设计 token（`--dsw-alias-*`），不透明、有层级、跟随主题。
- **新增 tok/s 列与统计**：首字到结束这段解码窗口上的输出速率，口径与 Harness 自己的每轮读数一致（含推理 token）。没有 token 的请求**没有**速率——不编数。统计条另有平均耗时、平均首字、平均 tok/s、失败数与连接复用率。
- 表格每行含时间、模型、会话、输入／输出／缓存、tok/s、首字、耗时与状态；点一行展开 HTTP 明细。筛选（模型／结果／慢请求／会话）、分组（会话／模型／结果）、分页照旧。

### 🧪 测试

- 新增 `tests/request-log-page.spec.tsx`：页面渲染（每列读数、统计卡、筛选、明细展开、会话作用域）。
- `tests/request-log.spec.ts` 增加 tok/s 与解码窗口的用例：窗口从首字算起、无 token 时不报速率。
- `tests/client-index.spec.ts` 增加三个插槽的注册断言（`settings.section`／`sidebar.panellist`／`conversation.view`／`main`），并锁住"侧边栏条目 id 与主面板 key 必须是同一个"。
- 测试环境新增 `tests/stubs/ui-primitives.tsx`：真实 primitives 包会把整套 markdown/高亮工具链拉进模块图，与本插件要测的东西无关，故在套件里替换为同名的空图标桩（运行时仍用 shell 提供的真包）。
- 套件为 **59 个测试文件 / 445 个用例**。

### 📝 文档

- README（中英）补写两个入口的分工、页面结构与 tok/s 口径；peer 计数随新增的 `dsh-client-ui-layout`／`dsh-client-ui-primitives`／`dsh-client-ui-sidebar` 更新为 20 个 `dsh-*`。

## [0.1.64] - 2026-10-22

本版给排错加了一双眼睛：**默认关闭的逐请求日志**，打开它不改变请求的任何行为。开关、保留条数、查看器都在设置页里。

### ✨ 功能

- **新增「请求日志」**（设置页分组 + 全屏查看器）。记录每次请求的行：时间、模型、会话、输入/输出/缓存、耗时、首字、状态码与成功失败；点一行展开 HTTP 明细（方法、地址、脱敏后的请求头、耗时线、结果与用量、请求构成）。
  - **默认双关**（总开关与排错开关都关）：关闭时请求路径上只剩一次布尔判断，与没有该日志逐字节一致——用例锁了"关闭即无记录，请求照常走"。
  - **凭据永远不进记录**：记录器根本不接收请求头参数，只收白名单里的会话 id 与 UA；用例里硬塞一个 `authorization` 进去，断言快照里搜不到它。
  - 环形缓冲（超限丢最旧，默认 200 条，50 ~ 500 可配），进程重启即清；快照只在打开查看器时读一次，不轮询。
  - 查看器支持按模型／结果／慢请求／会话筛选，按会话／模型／结果分组，分页，状态色区分成功、失败、超时取消；复用率用新建连接数与已记录请求数估算（惰性计算，热路径零新增）。
- **新增三个配置项**：`requestLogEnabled`（默认 false）、`requestLogDebug`（默认 false；开它才记连接池事件与完整会话 id，否则会话只留前 8 位）、`requestLogMaxEntries`（默认 200）。

### 🧪 测试

- 新增 `tests/request-log.spec.ts`：环形缓冲的截断与丢弃计数、关闭即无记录、失败带错误码、会话截断与 debug 全量、请求头白名单（无授权）、快照跨线编解码，以及一条真实 mock 网关的端到端（完成轮记 200/用量/耗时/首字，失败轮记错误码，关闭时请求不受影响）。
- `tests/pinning.spec.ts` 新增池生命周期观察用例；`tests/config.spec.ts` 与 `tests/settings-controller.spec.ts` 覆盖新字段的默认值与越界拒绝；`tests/remotes.spec.ts` 与 `tests/client-index.spec.ts` 的描述符集合加上 `opencodeGoRequestLog/readLog`。
- 套件为 **58 个测试文件 / 435 个用例**。

## [0.1.63] - 2026-10-22

本版修的是**每月预估次数显示不准**：实时文档明明写着每个模型的每月请求数，页面却只显示美元、没有"次/月"，按配额排序也随之失效。

### 🐞 修正 (Fixes)

- **预估表解析恢复**（`src/catalog/go-doc.ts`）。官方文档把预估表头写成大写（`Requests per month`），而匹配键是全小写，大小写敏感的包含判断永远命中不了——29 个额度的 `monthlyRequests` 在实时路径上**全部丢失**，`quotaSource` 又是 `'document'`，于是种子表里的旧数字还被覆盖掉，页面两头落空。表头匹配现改为大小写不敏感。
  - 顺带处理了同页的两种标注：`~~删除线~~` 包住的是被替代的旧值（取而代之的是加粗的新值，如 Gemini 的 `~~$30~~ **$60**`），`<br />` 与 `<small>` 是排版与小字注释。`cell()` 现先整块丢掉小字、删掉删除线包裹的旧值，再把残留标签换成空格——否则旧价 $30 会被当成现价，`~~1,060~~<br />2,120` 会整个解析失败。
  - 实测对照实时文档：29 个额度**全部**带回 `monthlyRequests`，`deepseek-v4.1-flash` 为 $80 / 173,330（种子里的 $60 / 130,000 已过期），新增模型（Step 5 Preview、Claude Haiku 5.5、Gemini 4 Argon Contributor 等）自动出现。
- 种子表（`src/go-limits.ts`）**按设计不动**：它是拉取失败时的兜底，页面会标注转写日期。修好解析器之后，正常情况下显示的是文档数字而非种子。

### 🧪 测试

- **新增一条官方格式回归用例**（`tests/go-doc.spec.ts`）：大写表头 + 删除线旧值 + `<br />`/`<small>` 标注的精简文档，断言 Gemini 取到 `{ monthlyUsd: 60, monthlyRequests: 2_120 }` 而不是被划掉的旧值。以往的夹具全是小写表头，这正是线上全丢、测试全绿的原因。
- 套件为 **57 个测试文件 / 416 个用例**。

## [0.1.62] - 2026-10-22

本版让**对话中的每一轮都不必重新握手**，并把这件事从「实现细节」变成**一个可配置的设置**。同时修一个**依赖声明的缺口**。

### ⚡ 性能

- **网关连接不再 4 秒就断**（`src/network/pinning.ts`）。undici 自带的连接池默认**空闲 4 秒即关**，而对话里的停顿——读答案、思考、再打字——通常在 **5 ~ 30 秒**。于是**几乎每一轮**都在白付一次 TCP + TLS 握手，**到网关这一侧约 200 毫秒**，而这笔开销正好落在**下一轮的第一个 token 上**。
  - 计时器**每次收到回答后重新开始**，所以常用时连接不会被断开；这个值约束的只是**两次请求之间的静默**。
  - 实测（同一比较，8 次采样，间隔 6 秒）：默认池中位数 **501ms**，长保活中位数 **261ms**——**中位差 239ms**。
- **新增 `keepAliveTimeoutMs` 配置项**（默认 `600000`，即 10 分钟，取值 `1 ~ 1800000`），**设置页里以秒显示与填写**。
  - 毫秒的数字人读不出量级，秒可以；存储时换算成毫秒。
  - 改动是**实时生效**的：配置是活引用，下一次请求就用新值。
  - **两个单位由同一个事实来源导出**（秒是源，毫秒由它乘出来），所以设置页的边界和 schema 的边界**不可能对不上**——写死两个数的话，其中一个改动会让页面拒绝用户输入的每一个值。
- **取值上限守住了 Node 定时器的溢出点**（`2^31-1` 毫秒）。超过它**不是**变成更长的计时器，而是**溢出成 1 毫秒**：连接会被立刻丢弃，而且**只在 stderr 上留一条警告**，别处什么也看不出来。实测确认了这个行为，因此上限必须由本插件自己守住。

### 🐞 修正 (Fixes)

- **插件卸载时会把网关连接池一起关掉**（`src/index.ts`）。连接池是插件的，插件的生命周期是宿主的——之前插件被卸载（改配置触发重载、关闭）时，旧的池会**留在机器上**，它的 socket 还指着那个地址，直到进程结束才被系统回收。
  - 清理函数返回 `closeDispatcher()` 的 Promise：Cordis 会**等待**返回 Promise 的 disposer（`vendor/cordis/src/fiber.ts:493-498`），所以 socket 是在下一个版本的插件启动**之前**真正关掉的。
- **`undici` 此前是一个「幽灵依赖」**：源码直接 `import { Agent, fetch as undiciFetch } from 'undici'`，但 `package.json` 里**没有声明它**。仓库里能跑纯粹是因为 `jsdom`（devDependency）恰好拖进来一个。
  - 风险是实的：发布产物里 undici 是**被 esbuild 打进 `lib/` 的**（`scripts/build.mjs` 只把 `@deepseek-ai/*` 留在外面），所以**运行时不受影响**；但**构建期**需要它，而它当时只是传递依赖——`jsdom` 一升级或移除，构建就会断。
  - 现在**显式声明为 devDependency**（`~8.12.3`），构建不再依赖别人的依赖树。**不放在 `dependencies`** 是因为它不打进运行时依赖表：发布包不额外拉任何运行时依赖。
- **顺带升级 `undici` 8.12.2 → 8.12.3**（npm 最新版）。逐文件比对确认：只有 `lib/dispatcher/client-h2.js`（h2 会话探活）与 `lib/dispatcher/pool-base.js`（队列请求的 async context 保持）有实质改动，`lib/` 其余部分**逐字节未变**。
- `jsdom` **已是最新**（30.1.3），无需升级。它要求 `undici ^8.12.1`，与本插件声明的 `~8.12.3` **去重为同一份**。

### 🧪 测试

- **新增一条真实连接复用的用例**（`tests/pinning.spec.ts`）：用**裸 socket 服务器**（不发 `Keep-Alive` 头，与真实网关一致）数**连接数**，断言 4.5 秒的停顿之后第二个请求**仍然走同一条连接**。
  - 之所以要裸 socket：HTTP 服务器会自带 `Keep-Alive: timeout=60`，而 undici 在服务器给出该头时**优先用服务器的值**（`parser-h1.js`），那样这条用例量的是**服务器的耐心**而不是**连接池的**。
  - 这条用例在**移除修复后确实会红**（拿到 2 条连接而非 1 条），是一道真实的回归闸门。
- **新增一条「配置值被真正遵守」的用例**：给一个 1 秒的空闲时间，断言连接**确实**被丢弃（2 条连接）——否则这个设置只是常量之上的一个标签，设置页上写着的值会名不副实。
- **新增两条「连接池会被关掉」的用例**（`tests/pinning.spec.ts`）：
  - 关掉 dispatcher 之后，服务端看到 socket **确实被关**——这正是插件卸载时发生的事。
  - 关掉之后**下一个请求仍然能用**：池没了就**重新建一个**，插件不能指着一个已经关掉的池。
  - 这两条锁住的是「关掉」这个动作的**两面**：该关的关了，不该坏的没坏。
- **新增一条插件级用例**（`tests/runtime-plugin-wiring.spec.ts`）：插件的清理函数**必须可等待且不抛错**。清理函数返回 Promise 是关键——不可等待的清理等于没清理。
- 顺带修正了测试自身的**清理顺序**：先关连接池再关服务器。顺序反了会让 `server.close()` 等一条仍然打开的连接，钩子超时。
- 套件为 **57 个测试文件 / 415 个用例**。

### 📝 备注

- **连接什么时候释放？** 空闲满 `keepAliveTimeout` 之后由连接池自己回收，不必额外机制。实测的实际释放时间比设置值多约 **2 秒**——那是 undici 的 `keepAliveTimeoutThreshold`，它要求连接**先空闲满 2 秒**才开始走那个计时器。
- **连接池有上限吗？** 没有。`Pool` 的 `connections` 默认为 `null`（不限），上界由**并发数**决定。插件只维护**一个**池（按 `host@地址@超时` 缓存），而空闲连接会被上面的机制回收，所以不会累积。
- **新的 subagent 会复用老连接吗？** **进程内的会**（`subagent-spawn-in-process` / `subagent-fork-in-process` 与父级同进程，共享同一个池），**进程外的不会**（`subagent-acp` / `claude-code` / `codex` / `dsh-sdk` 各自一个进程、各自一个池）。原因是连接池存在**模块级变量**里，模块变量是每进程一份。
  - 复用**不会串味**：会话头是**每个请求**各带一份（实测 3 个请求 = 3 组头，哪怕只用了 2 条连接），网关按头分桶路由。

- **本版的 `keepAliveTimeout` 只在固定了地址时生效**：没有 `pinnedAddresses` 时走的是系统自己的 fetch，本插件不加任何东西。
- **`keepAliveMaxTimeout` 在本网关上不起作用**，但仍然写成了同样的值：它只在**服务器自己发来 `Keep-Alive` 头**时参与 `Math.min`（`parser-h1.js`），而真实网关**不发该头**。写出来是为了**将来网关或某个中间层开始发这个头**时，配置值仍是上限。
- 顺带更正一处此前的表述：`keepAliveMaxTimeout` **不是**「连接总寿命」的天花板。实测（`keepAliveTimeout=1000, keepAliveMaxTimeout=1000`，空闲 1.5 秒后请求）拿到的是 **2 条连接**——若它真按总寿命计，那条连接在第一个请求后就该死，根本轮不到复用。
- 顺带更正另一处：undici 8 **默认就协商 h2**（`allowH2` 默认为 `true`），此前「要用 h2 得自己写 `node:http2` 传输层」的说法不成立。不过这不改变结论——本插件的流量是**一条推理长流**，几乎没有可多路复用的东西，h2 的收益依旧接近 0。

---

## [0.1.61] - 2026-10-21

本版给上一版的修复补上一条**走完整条链路的回归用例**：此前锁住的是分类函数本身，而不是分类函数在真实传输下的表现。

### 🧪 测试

- **新增 `tests/adapter.spec.ts` 的一条端到端用例**：让**本地 mock 网关**在已经打开的流**内部**报出与实测一致的那条故障（`data: {"error":{"message":"Streaming response failed: [internal_error] Internal server error. Please retry your request."}}`），经真实的 pi-ai 传输与本插件的转换，断言最终那一轮收在 `code: 'SERVER'` 上。
  - 之所以要再走一遍传输，是因为这条故障**不带状态码**：它只能作为**流内的一帧**到达，传输层把它压成文本之后，留给分类的只有文本本身。单元级的断言只证明了「拿到这句话会分成 `SERVER`」，没有证明「这句话真的会被这样送到分类器面前」。
  - 该用例在**移除修复后确实会红**（断言拿到的是 `PI_AI_ERROR`），因此它是一道真实的回归闸门，而不是恒过的装饰。
- `tests/mock-gateway.ts` 新增 `streamBody` 选项：用 200 + SSE 正文回答推理端点。与 `failInference` 分开是因为后者**总会带上状态码**，而状态码本身就会把失败分好类，根本轮不到读正文。
- 套件为 **57 个测试文件 / 406 个用例**。

### 📝 备注

- 本版**没有行为变更**：分类逻辑与 0.1.60 完全相同，产物里的分类表逐条未动（0.1.59 → 0.1.60 的差异仍然只有那一条规则）。
- 复核过**新旧分类表的逐条差异**：22 条常见网关错误里只有 4 条改变，且全部是 `internal_error` 的各种写法；`server_error`、`AuthError`、配额、`429`、超时、传输类错误与无关怪消息的分类**逐条未变**。
- 复核过**规则顺序**：新规则落在 `server_error` 之后、状态码规则之前，与既有的 `server_error` 处理是同一层意思（有类型标签的失败，类型比状态码更有说服力），不会把 `400`/`429`/`401` 改判。

---

## [0.1.60] - 2026-10-21

本版修一个**让瞬时上游故障变成整轮失败**的缺口：网关请重试，宿主却不重试。

### 🐞 修正 (Fixes)

- **网关的 `internal_error` 现在分类为 `SERVER`，而不是落进兜底码**（`src/conversion/stream.ts`）。这条错误**不带状态码**：正文是 `[internal_error] Internal server error. Please retry your request.`——网关自己说了「请重试」，但所有按状态码判定的规则都落空，它便一路掉到 `PI_AI_ERROR`。
  - 后果很直接：`PI_AI_ERROR` 不在宿主的默认可重试集合里（`EMPTY_RESPONSE` / `RATE_LIMIT` / `SERVER` / `TIMEOUT` / `TRANSPORT`），于是**宿主一次都不重试**。一个本该重试一次就好的瞬时故障，直接把整轮对话判死。
  - 而 pi-ai 自己的可重试表**本来就把这种措辞算作可重试**（同时含 `internal.?error` 与 `please retry your request`），恰好命中。分类与它一致之后，宿主的重试层才终于能按它的判断行事。
  - 这一条与此前对 `server_error` 的处理是同一个道理（见 0.1.22）：**有类型标签的失败，类型比状态码更有说服力**。

### 🧪 测试

- **新增一条用例**：锁住实测到的那条正文（连同 `Streaming response failed: ` 前缀）被分类为 `SERVER`；连字符写法同样成立；无关的怪消息仍落回 `PI_AI_ERROR`。
- 套件为 **57 个测试文件 / 405 个用例**。

### 📝 备注

- **重试是安全的**：失败的一轮落地为 `assistant/attempt` 而非 `assistant/message`，不进对话历史；工具调用只在成功收尾后才执行，因此重跑不会重复输出、也不会重复触发副作用。唯一代价是上游可能已为那次生成到一半的输出计过费——这是所有 provider 层重试的共同取舍。
- 宿主默认给 **5 次重试 + 指数退避 500ms→10s + 10% 抖动**，本插件**不另设策略**：`src/adapter.ts` 早已把 SDK 自带的重试关掉（`maxRetries: 0`），重试归宿主，插件只负责把失败翻译成宿主认识的样子。
- DSH 自带的 `packages/llm/llm-pi-ai/src/stream.ts` 有一份几乎相同的拷贝，也有同样的缺口，但它只影响走 `dsh-llm-pi-ai` 的路由，与本插件的 `opencode-go` 路由无关，故不在本版处理。

---

## [0.1.59] - 2026-10-21

本版修一个**让验证脚本"说谎"**的问题：它问错了对象。

### 🐞 修正 (Fixes)

- **`live-check.mjs` 现在问网关自己的 listing，而不是目录里已知的模型**（`tools/verify/live-check.mjs`）。它原来调 `adapter.listModels()`，那返回的是**目录里已知的事实**——来自 models.dev、来自磁盘缓存、也来自网关。两者不是一回事：**模型在 provider 的文档里，不等于这个订阅能调它**。可它的错误信息写的是"网关没有广告任何模型"，判据和说法对不上。
  - 后果不只是说法不准。那条覆盖"网关没广告模型"的用例**时绿时红**，而且**网络越好越红**：网关可达时目录能列出模型，断言便不成立；网关不可达时目录也拿不到模型，断言反而成立。一个本该覆盖"网关返回空列表"的用例，实际覆盖的是"整个网络都不通"。
  - 现在：直接读网关的 listing（`fetchModelIds`），并把两件事分开说——**读不到 listing**（退出 1）与**列表为空**（退出 1）。
- **产物多导出一个 `fetchModelIds`**（`src/index.ts`）。它本来就在 `src/catalog/index.ts` 里导出，只是没有从包入口再导一层。
- **那条用例改成确定性的**（`tests/verify-scripts.spec.ts`）：指向一个**本地 mock 网关**（`listing: []`），不再问真实网关。顺带修掉一个隐藏的机制问题：用例原本用 `spawnSync` 跑子进程，而 mock 网关开在**同一个进程**里——`spawnSync` 冻结事件循环，被问的那台服务器根本没机会应答，于是每次都要等满超时。改成异步 spawn 后，这条用例从 11 秒降到不足 1 秒。

### 🧪 测试

- **用例从 24 条变 25 条**：新增「网关的 listing 读不到时退出 1」（对着死端口，确定性）。
- 套件为 **57 个测试文件 / 404 个用例**。

### 📝 备注

- 这一版**不改变插件的任何运行时行为**：改的是验证脚本和它的用例；`src/` 里只有一行导出新增。
- 本地连跑三次全量（每次 57 个文件 / 404 个用例）全绿。改动前，那条用例在全量并发下大约三次里红一次——那正是它会**随机挡住发布**的原因。

---

## [0.1.58] - 2026-10-21

本版修一个**会让「填错固定 IP」比「不填」更糟**的缺口：边缘拒绝这个域名时，没有回退。

### 🐞 修正 (Fixes)

- **边缘拒绝这个域名时，会回退系统 DNS**（`src/network/pinning.ts`）。上一版的回退只覆盖**连接建立前**的失败（连接被拒、路由不可达、TLS 握手失败）。但还有一种失败更常见：**地址在 Cloudflare 的边缘上是活的，那个边缘却不为此域名服务**——它会回一个 **403**，附自己那份错误文档。上一版把这个 403 原样交给调用方。
  - 而「不填固定 IP」本来是能正常用的。所以这正是需求里那句「**填错 IP 不能比不填更糟**」没覆盖到的一格。
  - 实测（2026-10-21，本机）：一批地址上午还能服务 `opencode.ai`，下午起全部变成 403，且**稳定复现**（不是抖动）。DNS 自己给出的那 8 个地址从未如此。
  - 现在：**边缘的 403**（响应体是 Cloudflare 的错误文档）会被认出来 → 该地址记为失效 → 用系统 DNS **重试一次**。
  - **网关自己的 403**（例如 API Key 无效）**不触发**回退：换个地址不会改变它，所以它仍然是调用方的答案。
- **「已失效地址」的进程级记忆可以被清掉**（`resetSpentAddresses()`）。那份记忆属于进程、活得比每个请求都久，测试之间会互相污染——同一个地址在上一条用例里失效，下一条用例就绕开了固定地址。

### 🧪 测试

- **新增三条用例**：边缘 403 会回退并记住该地址失效；网关自己的 403 不回退、仍是调用方的答案；地址可用时不记失效。
- 套件为 **57 个测试文件 / 403 个用例**。

### 📝 备注

- 这一版**不改变任何正常路径的行为**：地址可用时，固定 IP 照旧生效；地址连不上时，照旧回退系统 DNS。新的只是多认一种失败。
- 实测的另一个结论（不属于本版改动）：**换 Cloudflare 的不同前缀（`104.26.x` / `162.159.x` / `104.16.x` …）换不出稳定的延迟优势**——它们大多落在同一个 PoP，延迟差异在测量噪声内。固定 IP 的价值是**绕开 DNS**（因而绕开被劫持的可能），不是加速。

---

## [0.1.57] - 2026-10-21

本版修一个**让"5 分钟退避"从未真正生效**的问题。退避的常量与注释一直在，0.1.54 也声称"失败的刷新会退避 5 分钟"——但那 5 分钟从来没有机会跑到。

### 🐞 修正 (Fixes)

- **失败的刷新不再重置快照的年龄**（`src/catalog/index.ts`）。网关读列表失败时，插件会把失败那一刻的时间盖在快照上，于是 **TTL 被重新计时**。
  - 根因在两者的关系：TTL 到期才会去问网关，而问失败后又把 TTL 重新计时——**下次提问要等满一整个 TTL**（默认 60 分钟）。那个 5 分钟的退避写在"提问"这一步里，TTL 没到期就永远走不到那里。
  - 后果有两个：网关**恢复之后**要等 60 分钟才被发现（它可能 1 分钟就恢复了）；网关**持续不可用**时，那 60 分钟里一次都不会再问。
  - 现在失败的快照**保留上次成功读取的年龄**——那份内容是什么时候的就是什么时候的，失败本身不是新知识。TTL 因此一直处于过期状态，重试节奏交给退避管：**网关恢复后 5 分钟内被捡回**，持续不可用时也只被问一次。
  - 从来没有成功读过一次时，年龄记为 0（"从未有过"），快照从一开始就按陈旧处理。
- **强制刷新也计入退避**（`src/catalog/index.ts`）。设置页的「重新检查」失败之后，紧接着的自动重试不会立刻把同一个问题再问一遍。**人可以随时再点**——强制路径不等待退避。

### 🧪 测试

- **新增 `tests/catalog-failure-age.spec.ts`**（4 个用例）：失败的快照保留上次成功的年龄；网关持续不可用时只被问一次、并在退避窗口过去后自动恢复；强制刷新失败后不立刻重问、而人随时可以再问；第一次就没读成功时按陈旧处理。
- 套件为 **57 个测试文件 / 401 个用例**。

### 📝 备注

- **正常路径一个字节都没变**：成功读到时的行为、ETag 条件请求、磁盘缓存、`stale-while-revalidate` 的交付时机，全都照旧。这次只改"读失败之后"的那一条路。
- 之前把"5 个请求只问 1 次"归因给退避，那个结论仍然成立，但真正的原因是 TTL 被重新计时——现在原因和修法对上了，常量的注释也终于名副其实。

---

## [0.1.56] - 2026-10-21

本版加一个**能让访问变快**的功能：把网关域名固定到一个更近的地址，并给它一个设置界面。

### ✨ 改进 (Improvements)

- **网关域名可以固定 IP 了**（`src/network/pinning.ts`、设置页「固定 IP」）。系统解析到的边缘节点有时离得很远，而每个请求都要为那段距离付费。
  - **只改解析，不改域名**：请求里的域名、Host 头、TLS 的 SNI 与证书校验全部照旧，只有 socket 连到哪个地址被换掉。证书是发给 `opencode.ai` 的，所以那个地址必须能服务这个域名。
  - **只对网关域名生效**：键必须等于 `baseURL` 的域名（默认 `opencode.ai`）。其它名字不在本插件的请求路径上，写了不生效；`models.dev` 与厂商文档始终走系统 DNS。
  - **作用范围**：模型 API 请求、网关 listing（`/models`）、`/usage` 读取——三类都是发往网关的请求。
  - **地址失效自动回退**：连不上（连接被拒、路由不可达、TLS 握手失败）就用系统 DNS 重试**一次**，并把这个地址记为失效，之后的请求直接走系统 DNS。**只有"请求还没发出去"才重试**——已经送达的请求不会发第二遍，所以**填错 IP 不会比不填更糟**。
  - **不设置就是原样**：`pinnedAddresses` 为空时，插件用的就是系统自己的 fetch，不加任何东西。
  - **非法地址被忽略**：写错的 IP 只是被忽略并回退系统 DNS，不会让请求失败。
- **设置页里能直接填**（`src/client/Section.tsx`）。填的是网关域名当前对应的那个键；非法地址当场拒绝（IPv4 与 IPv6 都收，`010.1.1.1` 这种前导零不收——有的解析器按八进制读它）；地址失效后页面显示「已回退系统 DNS」。

### 🐞 修正 (Fixes)

- **上一轮未完成的那部分，现在能编译也能接线了**（`src/network/`、`tests/`）。上一轮加 `pinnedAddresses` 与 `src/network/` 时**只写了文件，没有接线，也没有让类型检查通过**：`src/network/pinning.ts` 与 `probe.ts` 里有 9 处类型错误（`connect.lookup` 的签名与 `node:dns` 的不同、无 DOM 的 lib 下没有 `RequestInfo`、npm undici 的 Dispatcher 与 Node 内置 fetch 的类型不兼容），测试夹具也没有补 `pinnedAddresses` 字段——`npm run typecheck` 当时是**红的**。
  - 顺带修了一个**真会跑错**的地方：`probe.ts` 把 npm undici 的 Agent 交给了 **Node 内置的 fetch**。两者是不同副本、dispatcher 协议对不上，真跑起来连不上。已改为同一份 undici（`connect.lookup` 仍由 `net.connect` 承接，地址在 socket 里、域名在证书里）。
  - `src/network/probe.ts`（给候选地址测速的工具）**没有随本次功能上线**，已从产物中移除。
- **构建产物能加载了**（`scripts/build.mjs`）。`undici` 只有 CommonJS 入口，esbuild 把它编进 ESM 产物后，它自己的 `require('node:assert')` 变成没有 `require` 可调的 `__require`——**产物第一次被加载就会抛 `Dynamic require of "node:assert" is not supported`**。构建现在用 Node 自己的 `createRequire` 给那个 shim 一个真的 `require`。这条是被 `tests/verify-scripts.spec.ts` 抓到的：它加载真实产物，产物坏掉时那两个用例一起红。

### 🧪 测试

- **新增四个测试文件**：`tests/pinning.spec.ts`（固定地址的行为——真回环 socket、两个 server 只差地址、用响应内容区分走了哪条路）、`tests/pin-wiring.spec.ts`（三条路径都经过同一个 fetch）、`tests/pin-settings.spec.ts`（设置页控制器的读写、拒绝与降级）、`tests/pin-section.spec.tsx`（设置页**真的渲染出**「固定 IP」区块：域名、当前地址、失效提示）。
- 套件为 **56 个测试文件 / 396 个用例**。

### 📝 备注

- 这一版**不改任何降级、缓存与协议行为**：没有配固定 IP 时，插件用的就是系统自己的 fetch，一个字节的额外开销都没有。
- 固定 IP 只对**网关域名**有意义。`baseURL` 改成了别的域名，就固定那个域名——配置里的键始终要等于 `baseURL` 的域名。

---

## [0.1.55] - 2026-10-21

本版按「**先要可靠，再要快，不重要的耗时可以去掉**」的次序，做了四件事。

### 🐞 修正 (Fixes)

- **额度从厂商文档实时读了**（`src/catalog/go-doc.ts`）。设置页上那句「额度来自内置快照，转写于 2026-09-25」指的是一份 2026 年 9 月**手抄**的种子——它可能早就不是厂商说的数了。
  - 根因：厂商把额度表放进了组件的插槽里（`<PlanTabs>` → `<div slot="go">`），**每一行都带 4 个前导空格**。解析器要求表格行**以 `|` 开头**，于是**整张额度表被跳过**，而端点表（没有缩进）照常读到——所以协议是对的、额度是旧的。
  - 修好之后：**29 个模型的额度**从厂商文档实时读出（`glm-5.3-flash $60`、`glm-5.3 $15`、`beam-free unlimited`…），端点表 28 个不受影响。
  - 手抄的种子**保留**为兜底：文档读不到时，它仍然比空白好。

### ✨ 改进 (Improvements)

- **厂商仓库的目录列表一小时最多问一次**（`src/catalog/go-doc-discovery.ts`）。那个列表**未认证**（每小时 60 次）而且**很大**（provider 的整棵树，9537 条 / 2.4 MB）。此前只要已知路径都读不到，每次构建都会去问一遍——provider 单纯不可达时，这既慢又烧配额。现在**问过一次就一小时不再问**：文档挪了位置，一小时内会被找到；provider 只是宕了，不会被反复追问。
- **打开模型页不再等一次完整构建**（`src/catalog/index.ts`）。列模型的页面本来就是**快照**页面，所以它该显示的是手上那份快照，刷新在后面走；下一次打开就是新的。（代价：**第一次打开可能看不到刚发布的新模型**，刷新后就有。）
- **额度轮询从 60 秒改成 5 分钟**（`src/client/UsagePill.tsx`）。那个读数是 provider 累计到窗口打开以来的聚合值，一分钟的新鲜度换不来什么，而它每次都要发一个请求。

### 🧪 测试

- **新增两条用例**：**嵌在组件里的额度表能被读出**（缩进的表格行）、**仓库列表一小时只问一次**（问过即记，即使没找到也算用过配额）。
- 套件为 **52 个测试文件 / 367 个用例**。

### 📝 备注

- 这一版没有动任何降级、缓存或响应速度的机制：**新会话仍然是毫秒级响应**（先给知道的，后台去更新），降级时能力信息仍然保留。
- 唯一的行为变化是 C：**模型页第一次打开可能略旧**。如果更在意这一点，把设置页的「目录刷新（分钟）」调小即可。

---

## [0.1.54] - 2026-10-20

本版修一个**由上一版引入**的问题：后台刷新失败之后，**每个模型请求都会去重下一次 5.58 MB**。

### 🐞 修正 (Fixes)

- **失败的刷新会退避**（`src/catalog/index.ts`、`src/catalog/constants.ts`）。上一版让快照「过期就先交出去、后台去更新」，但**失败的刷新不改变快照的年龄**——于是每一次调用都看到它「已过期」，于是每一次都发起一次新的下载。实测：服务不可用时，**5 个模型请求 = 10 次下载尝试**（每次 5.58 MB）。现在失败的刷新会**退避 5 分钟**���实测同样的 5 个请求**只问 1 次**。
- **后台刷新不再重试**。等答案的人（强制刷新）值得再问一次；**没人等的刷新**不值得——它要的答案它已经有了，而重试只会把一次超时变成两次。

### 🧪 测试

- **新增一条用例**：服务不可用时，**连续 5 个模型请求只问一次**。
- 套件为 **52 个测试文件 / 364 个用例**。

### 📝 备注

- 这一版回答的是「更新什么时候发生、会不会卡、会不会长期不更新」：
  - **更新时机**共六处：挂载时的预热、TTL 过期后的任意一次调用、模型列表的读取、未知模型 id、设置页的强制刷新、显式查询网关。
  - **自动更新的四种**都不等；**会等的两种**是「强制刷新」与「未知 id」——后者必须等，因为要确认那个模型到底存不存在。
  - **长期不更新**只在「一直没人调用这个 provider」时发生，而那时也没人需要新数据；**只要有请求**，TTL 过期后的第一次调用就会触发后台刷新。
  - **更新不及时**的最坏情况是新模型发布后要等一个 TTL（默认 60 分钟）；除非用户直接选了那个新模型——那条路会立即发现它。

---

## [0.1.53] - 2026-10-20

本版实现**先读缓存、照常操作、后台再更新**——也就是所谓的 stale-while-revalidate。前面两版把「下载」和「解析」都压下去了，但**新会话的第一条消息仍然要等一次网络往返**：进程刚起来时手里什么也没有，必须先问网关、问元数据、问厂商文档，才能叫出模型的名字。

### ✨ 改进 (Improvements)

- **整个目录被记下来**（`src/catalog/snapshot-cache.ts`）。前两版记住的是**证据**（元数据事实、文档原文、ETag）——那是「去问什么」和「问不到时拿什么顶上」。这一版记住的是**答案**：上一次构建出来的目录本身。
- **先给知道的，再去更新知道的**（`src/catalog/index.ts`）。一个进程现在会：
  1. **立刻**交出它已经记住的目录——**不等网络**；
  2. **在后台**去刷新它（304，不下载正文）；
  3. 刷新完成后，下一次调用拿到的就是新的。
  快照过了 TTL 也一样：**先把手上这份交出去**，刷新在后面走。**问一个模型，不该让调用方替网络买单。**
  - **唯一仍然要等的**，是**强制刷新**（设置页那个按钮）——那里问的就是「刷新」，不等结果等于没问。
  - 记住的目录**被明确标成「上次已知」**：列表是过去拉的，正在被更新。页面上会说「显示上次已知的目录，后台正在刷新。」
  - **网关的列表始终是权威**：记住的目录只可能包含网关当时确实在提供的模型，**不会凭空多出模型**；网关后来下线的模型仍会在里面——所以它必须被标成「来自过去」。
  - **后台刷新失败不会拿走已知的东西**：手上的目录留着，只是没能更新。
- **后台的工作有了一个「结束点」**（`settled()`）。后台刷新不隶属于任何调用方，所以**没有谁能等它**。一个要收尾的宿主——或者一个不允许请求活过自己的测试——需要知道安静下来的时刻。

### 🧪 测试

- **新增 `tests/catalog-swr.spec.ts`**：守住三件事——**记住的目录立刻交出**（在元数据服务被故意拖慢时仍不到 500 ms）、**强制刷新仍然等**、**刷新失败拿不走已知的东西**。
- 套件为 **52 个测试文件 / 363 个用例**。

### 📝 备注

- **实测**：第一个进程（无缓存）**3695 ms**、下载 5.58 MB；**新进程 7 ms**、下载 0 字节，37 个模型、5 档思考级别照常；后台刷新 290 ms 完成（走 304，零下载）。**新会话的第一条消息等了 7 ms，而不是几秒。**
- 第一次安装仍然要等——那时磁盘上还没有任何东西可记。**从第二次起不再等。**

---

## [0.1.52] - 2026-10-20

本版把厂商文档**也**纳入「不再付第二次」的名单。上一版只记住了元数据文档的 ETag，文档本身每次仍要重下——它小得多（43 KB 对 5.58 MB），但**桌面版走浏览器的网络栈，那次往返仍然是几百毫秒**，而且它落在新会话的第一条消息上。

### ✨ 改进 (Improvements)

- **记住厂商文档，并用条件请求去问它**（`src/catalog/go-doc-cache.ts`、`src/catalog/go-doc.ts`）。文档的注册表**也**发 ETag，条件请求会得到 **`304 Not Modified`、不带任何正文**。于是新进程的第一次读取是一次往返、零字节，用的就是它已经写下的那份。
  - 记住的是**原文**，不是解析后的表：解析后的表是「对一份文档的读法」，而读法可以再读一次；**原文就是文档本身**。
  - 读文档的顺序随之调整：**先问记住的那个地址**（带 ETag，最快），**它不答应才去试其余地址**（并发，最坏 10 秒不变）。这样常态下只发一个请求，而不是像从前那样两个镜像都下。
  - 记住的副本若解析不出任何表（格式变了），**不算数**——按失败处理，继续走其余地址。
- **实测**：第一次 **682 ms / 下载 85.3 KB**，新进程 **232 ms / 下载 0 字节**（状态 `304`），**提速 2.9×**，28 个协议照常拿到。

### 🐞 修正 (Fixes)

- **测试的本地网关不再撞上被 fetch 拒绝的端口**（`tests/mock-gateway.ts`）。端口由操作系统分配，而 fetch 规范阻止了一批端口（6697 是 IRC over TLS，undici 直接报 `bad port`，一个字节都不发）。落在这种端口上的网关**它该服务的每个请求都会失败**，而失败原因与被测的东西毫无关系。现在会避开这批端口重开。

### 🧪 测试

- **新增 `tests/go-doc-cache.spec.ts`**：覆盖缓存的读写与损坏容错，并守住三条路——**注册表说没变就用手上那份**（不下载正文）、**说变了就取新的**（并记下新 ETag）、**记住的副本没有表就退回其余地址**。
- 套件为 **51 个测试文件 / 360 个用例**。

### 📝 备注

- 至此，冷启动要下载的东西只剩两样，而**两样都记住了 ETag**：模型元数据（5.58 MB）与厂商文档（43 KB）。**只有第一次是真的下载**，之后都是一次往返。
- 文档的两个镜像在冷启动时仍会各下一份（并发问，谁先答用谁）——这是刻意的：**串行会把最坏情况从 10 秒变成 20 秒**。日常代价是一次多余的 43 KB。

---

## [0.1.51] - 2026-10-20

本版治**新会话开头那几秒的等待**。先量，再改：一次冷启动的目录构建里，下载 5.58 MB 的模型元数据要 **838 ms + 数秒**（视网络），`JSON.parse` 只要 **205 ms**，提取本 provider 的 33 个模型要 **0 ms**——**瓶颈是纯粹的下���量，不是解析**。

### ✨ 改进 (Improvements)

- **记住文档的 ETag，新进程就不用再下载**（`src/catalog/metadata-cache.ts`）。上一版已经把解析结果落盘（20 KB），却没把 **ETag** 一起落盘——于是新进程**无从发问**，只能把 5.58 MB 重下一遍。现在 ETag 与事实写在同一个文件里，新进程的第一次请求带 `if-none-match`，注册表答 **`304 Not Modified`**：**一次往返，零字节**。
  - 附带修掉一个真实缺陷：新进程收到 304 时本来会因为「没有内存中的文档」而走到 `!response.ok` 分支**报错**。现在 304 有三条路：内存里有文档就重新解析；有落盘的事实就用它们（**事实就是那份文档说过的话**）；两者皆无（ETag 比事实活得久）就**去掉条件头重问一次**。
- **挂载时就把目录预热起来**（`src/index.ts`）。新会话的第一件事是解析模型，而解析模型要构建目录——**这份等待恰好落在会话的第一条消息上**，而且每重启一次就付一次。所以挂载时**在后台**就把目录拉起来，等会话用到时通常已经就绪。
  - 预热**不阻塞挂载**（挂载被网络拖住，就是启动被网络拖住），失败也**不算错误**（会话自己的读取会正常报出来）。
  - 预热与随后的会话读**不会重复下载**：目录把第二次调用交给第一次构建的结果。

### 🧪 测试

- **新增 `tests/metadata-etag.spec.ts`**：断言 ETag 写得下、读得回，并守住 304 这条路——新进程**确实用记住的 ETag 发问**，且答案（落盘的事实）里**模型仍声明它思考的级别**。
- **新增 `tests/catalog-warmup.spec.ts`**：断言挂载时目录**确实被后台拉起**，且**预热不拖住挂载**（网络还挂着时，挂载已经完成、路由已经注册）。
- 套件为 **50 个测试文件 / 355 个用例**。

### 📝 备注

- 实测（本机 shell）：目录冷启动 **2.5 s**，其中下载 5.58 MB 占绝大部分；命中缓存后 **0 ms**。桌面版走的是浏览器的网络栈，同样的文档要慢数倍——**这正是新会话开头那几秒的来处**。
- 厂商文档（44 KB，每次约 600 ms）**尚未缓存内容**，只缓存了路径；它小得多，收益也小得多，留待日后。

---

## [0.1.50] - 2026-10-20

本版修一个**由上一版引入**的问题：插件的缓存目录在拿不到 DSH 的 home 解析器时会**猜一个路径**，而那条猜测路径正是用户的真实目录。测试的夹具因此会写进用户自己的缓存里。

### 🐞 修正 (Fixes)

- **没有 home 就不写缓存**（`src/index.ts`）。DSH 自己会发布 home 解析器（`ctx.dshHomePath`，由 `app-boot` 提供），而那个解析器**已经**遵守 DSH 自己的规则（`$DSH_HOME`，然后 `~/.dsh`）。没有解析器的上下文不是 DSH 宿主——那是测试，或是有自己主意的嵌入方——插件在那种上下文里**什么都不写**。
  - **实际发生过的事**：v0.1.49 落盘模型事实后，测试跑过一遍，`~/.dsh/cache/@dan-ai-studio/dshopencodego/models-dev-facts.json` 里留下的是**测试夹具**（`glm-5.3`、上下文 1000），而不是用户的真实数据。下一个进程读到它，就会拿一份**关于别人模型的断言**去回答**你的模型**。
  - 猜一个路径写进别人的家目录，是不经许可的；而让测试的夹具覆盖真实缓存，更糟。

### 🧪 测试

- **新增 `tests/cache-location.spec.ts`**：断言没有 Harness home 的上下文**不会**动用户的缓存目录（挂载并真的读一次模型列表之后仍然如此），并断言该目录里只可能出现本插件自己的两个文件。
  - 这条测试**验证过它能抓住回归**：把实现临时改回带兜底的版本，测试确实失败。
- 套件为 **48 个测试文件 / 351 个用例**。

### 📝 备注

- 上一版（v0.1.49）引入的落盘能力本身是对的：**降级时保留模型能力**是防止 `does not support reasoning effort` 再次让整轮运行失败的关键。修的是**写到哪里**，不是**写不写**。
- 真实 DSH 里 `ctx.dshHomePath` 始终存在，所以缓存照旧落在 `~/.dsh/cache/@dan-ai-studio/dshopencodego/`；只有测试和非常规宿主不再落盘。

---

## [0.1.49] - 2026-10-20

本版修掉一个**会让整轮运行直接失败**的降级：模型元数据读不到时，插件此前把「不知道这个模型会不会思考」报成了「这个模型不会思考」，宿主的 effort 校验随即拒绝会话里正在用的思考级别。

### 🐞 修正 (Fixes)

- **降级不再抹掉模型的能力**（`src/catalog/metadata-cache.ts`）。在线元数据是唯一说明「哪些模型会思考、在哪几档思考」的来源；读不到时，插件此前一律按「不会思考」上报，于是宿主（`dsh-llm`）的 effort 校验直接拒绝请求，报 `does not support reasoning effort "max"`，**整轮运行在开始前就失败**。现在每次成功读到元数据后，会把**解析结果**写进 `~/.dsh/cache/@dan-ai-studio/dshopencodego/models-dev-facts.json`（**20 KB**，是 5.86 MB 原始文档的 0.36%）；下次读不到时，冷进程仍按上次读到的能力上报。
  - **网关的 listing 始终是权威的**：缓存只描述网关确实在提供的那些模型，**不会引入网关没有的模型**。
  - 页面上会标明「模型元数据来自上次成功获取，<日期>」——陈旧的数字读起来和新鲜的数字一模一样，所以必须说出来。
- **元数据读取放宽超时并重试一次**（`src/catalog/constants.ts`、`src/catalog/index.ts`）。这份文档是唯一按**兆字节**计的读取（models.dev 全量 5.86 MB，本插件只用其中一个 provider），而读取它的宿主不总是纯 Node 进程：桌面版走的是浏览器的网络栈，同一份文档在 shell 里半秒读完，在那里可能读不完一个**为 KB 级文档设定的 10 秒预算**。超时改为 30 秒，并在失败后**重试一次**（间隔 1.5 秒）。
  - 这个失败**不是网络断了**：同一台机器的浏览器能正常访问 `https://models.dev/api.json`，只有宿主读不到。原因是宿主正忙——重装插件会重写模块、解包依赖、重建运行时，而目录恰好在这时去要那份文档，抢不到时间的那次请求是**超时**，不是拒绝。**等一下再问一次**，是在忙完的宿主上问同一个问题。
- **失败原因不再被吞掉**（`src/catalog/json-response.ts`）。传输层故障此前只报 `could not read <url>`，而超时、连接被拒、证书不被信任要对应完全不同的处置。现在带上真实原因。

### 🧪 测试

- **新增 `tests/metadata-cache.spec.ts`**：覆盖缓存的读写与损坏容错，并守住两件关键的事——**冷进程读不到元数据时，模型仍声明它会思考**（这是宿主 effort 校验读的东西），以及**读取失败会重试一次**。
- 套件为 **47 个测试文件 / 348 个用例**。

### 📝 备注

- 上一版（v0.1.47）让降级**可见**了，于是这份「降级」第一次有了名字：用户看到「目录已降级：模型元数据（models.dev）不可用」，同时看到「本轮运行失败 … does not support reasoning effort "max"」。**可见的降级立刻暴露了降级本身的两个后果**，本版修的就是它们。
- 复现路径：重装插件 → 插件重载 → 新目录实例 → 首次读元数据撞上宿主繁忙 → 降级 → 会话里已选的思考级别不再被承认 → 运行失败。**重启 DSH 会恢复**，因为新进程读得到那份文档；本版之后，重启不再是唯一的解药：降级时能力信息仍在，effort 校验能过，而重试与更宽的预算让「读不到」本身也变得更难发生。

---

## [0.1.48] - 2026-10-20

本版把「厂商文档在哪」从**写死的一个地址**改成**发现出来的一组地址**。上一版修好了当下这一次挪动，但硬编码路径本身就是 provider 没承诺过的承诺——它已经挪过一次，就还会再挪。

### ✨ 改进 (Improvements)

- **文档路径改为自动发现**（`src/catalog/go-doc-discovery.ts`）。当所有已知路径都读不到时，插件会去问 provider **自己的仓库**「`go.mdx` 在哪」（GitHub 的 tree 列表接口，匿名调用），再从找到的位置读取。发现到的地址会**记住**，所以下一个进程不必再问。
  - 触发时机是**懒触发**：已知路径可用时，一次请求都不会多发。列表接口是匿名限流的（60 次/小时），所以它只在别无选择时才被调用。
  - 识别规则放宽到「文件名以 `go` 开头、后缀 `.mdx`、且位于文档目录中」——provider 若把文件改名（`go-v2.mdx`），仍能认出那是同一份文档；而包源码树里的 `go.ts`、翻译副本不会误认。
  - 实测：硬编码路径全部 404 的情况下，发现 → 读取整条链路 **1.2 秒**完成，端点表 28 个模型照常拿到。
- **已发现的路径会落盘**（`~/.dsh/cache/@dan-ai-studio/dshopencodego/go-doc-paths.json`）。落盘的是**一组「曾经存在过的路径」**，不是「当前路径」——这个区别是要紧的：缓存若只存一个当前路径，那么 provider **再次**挪动文件的那一刻，缓存恰好会递上一个失效路径；而一组候选只会多花一次失败请求。
  - 缓存目录优先取 DSH 自己的 home 解析器（`ctx.dshHomePath`），否则按 DSH 的规则退到 `$DSH_HOME` / `~/.dsh`。写不进去也不影响功能，只是下次要重新发现。
- **失败原因不再只报第一阶段**（`src/catalog/go-doc.ts`）。此前「已知路径失败 + 发现失败」只把前者的原因写进错误信息，发现阶段的结果被吞掉；现在每一阶段的理由都在，包括「provider 仓库没有指名任何文档」和「仓库指名的正是刚试过的那个路径」。

### 🐞 修正 (Fixes)

- **重复请求被去掉**：发现到的路径若映射回已知列表里那两个镜像（provider 并没有挪文件，只是网络抖了一下），不再原样再读一遍。

### 🧪 测试

- **新增 `tests/go-doc-discovery.spec.ts`**：覆盖路径挑选、镜像构造、仓库列表解析、缓存的读写与损坏容错，以及三条端到端路径——已知路径失效后经发现读回、记住后不再询问 provider、两者皆败时报出理由。
- 发现环节**可注入**（`fetchGoDocument` 的 `discover` 选项），因此套件仍然完全离线。
- 套件为 **46 个测试文件 / 343 个用例**。

### 📝 备注

- 协议判定的四级阶梯未变，**顺序也未变**。本版只解决「怎么找到那张表」，不解决「表里的协议怎么判」。
- 为什么仍要保留厂商文档：文档给的是**完整端点路径**（`/chat/completions` 与 `/responses` 的区别）；models.dev 的 `provider.api` 只到 base URL（`/openai/v1`），区分不了这两者；网关的 `/models` 则完全不带协议信息。因此文档仍是「精确协议」的唯一来源，值得为它做自动发现。

---

## [0.1.47] - 2026-10-20

本版修掉一个**已经在悄悄生效的退化**：厂商文档的地址被上游挪走后，协议表整份消失，所有内置目录没有收录的模型退化成「协议为推断」——而界面不会说任何话。

### 🐞 修正 (Fixes)

- **Go 文档地址失效**（`src/catalog/go-doc.ts`）。上游把 `go.mdx` 从 `packages/web/src/content/docs/` 移到了 `services/www/src/docs/content/console/`，旧地址的两个镜像（GitHub raw、jsDelivr）**都返回 404**。这直接抽走了「厂商自己声明的每个模型走哪个协议」这张表——协议判定的第二级证据，也是比 models.dev 的 SDK 提示更权威的那一级。
- **一张表缺失不再废掉另一张表**（`src/catalog/go-doc.ts`）。此前一份文档必须同时带有额度表和端点表才算「读到了」；而上游重构页面时**只保留了端点表**（额度数字已不在该页），于是即便换上新地址，整份文档仍会被判为失败、协议表照样拿不到。额度本来就另有出处——`go-limits.ts` 里那份冻结种子，其注释写明它就是为「文档地址搬走的那一天」准备的。
- **协议不再停在「在线推断」**（`src/catalog/index.ts`）。`withDocumentedProtocol()` 的判断里写着「`inferred` 或 `online` 都该让位给厂商文档」，但它**只被 `inferred` 分支调用**——`online` 分支是死代码。现在有在线元数据的模型同样会接受厂商端点表的覆盖，协议来源由「在线推断」变为「厂商文档」。
- **wire 层不再丢弃 `document`**（`src/catalog/contract.ts`）。`parseModel()` 的白名单漏了 `document` 这一级，于是**最权威的协议来源在跨进程时被扔掉**，客户端看到的是「未知」而非「有据」。此前这一级根本不会产生，所以漏掉也没人发现。
- **未知模型 id 不再反复重拉整份元数据**（`src/catalog/index.ts`）。`forModel()` 对目录里没有的 id 会强制重新验证一次——这正是「新模型刚上架、不重启也能用」的机制。但宿主**每次列模型、每次开会话**都会解析一次模型，于是一个永远解析不出来的 id（打错的、已下线的、会话里的陈旧条目）会让每一次解析都重下 **5.86 MB** 的 models.dev 文档。现在同一个 id 有 **5 分钟冷却**，代价从「每次都付」变成「付一次」。

### ✨ 改进 (Improvements)

- **降级不再是静默的**（`src/catalog/index.ts`、`src/catalog/reading.ts`、`src/catalog/contract.ts`、`src/client/Section.tsx`）。文档或 models.dev 拉取失败时，界面现在会明说「目录已降级：模型元数据（models.dev）不可用 —— <原因>」。此前这类失败只写进日志，而**桌面版没有日志出口**：界面显示「刷新成功」，实际协议已退化成推断、思考级别（来自 models.dev 的 `reasoning_options`）整块消失，用户无从判断。
- **空额度表回落到冻结种子**（`src/catalog/index.ts`）。文档读到了但没有额度表时，不再把「空表」当成「厂商说所有模型都没有额度」——那样页面上额度会整块消失；现在按设计回落种子，并在页面上标注额度来自内置快照。

### 🧪 测试

- **新增 `tests/go-doc-url.spec.ts`**：断言厂商文档的每个地址都返回 200，且**真能用本插件的解析器读出端点表**。此前套件里的文档用例全部注入本地文档，因此解析器只能对着「一份仍然存在的文档」证明自己——上游挪走地址时没有任何东西会红，而插件在真实环境里静默退化。这是只读 GET，不花钱、不计费。
- 补齐协议降级、跨 wire 保留 `document`、降级原因透传、未知 id 冷却等用例。
- 套件为 **45 个测试文件 / 333 个用例**。

### 📝 备注

- 协议判定的四级阶梯（内置目录 → 厂商文档 → models.dev → 家族规则）本次全部重新生效，且顺序未变：**厂商文档仍然压过 models.dev**。核对结果：models.dev 的 SDK 提示与厂商端点表在 37 个模型上**零冲突**，其中 18 个模型 models.dev 没有给 SDK 提示、只能靠 provider 级默认值推测，而它们的实际协议恰好都是 Chat Completions——推测没错，但从此有据可依。
- 本版**没有**改动协议的最终取值，只改「这个取值出自哪一级证据」。对同一个模型，改动前显示「协议为推断」，改动后显示为来自厂商文档。

---

## [0.1.46] - 2026-10-20

本版修正文档里一处**已经失效两个月的上游断言**，并给这类漂移补上门禁。

### 📖 文档

- **README 的「为什么需要它」不再声称原生 DSH 缺会话头**。原文写的是「`llm-pi-ai` 只发静态 profile headers，无法按会话取值」——这句在 pi-ai 实现 `x-opencode-session` 注入之后（2026-09-09，commit `561a2e06`）就不成立了，而内置的 `llm-pi-ai` 会经 `streamSimple` 自动携带该头。留着它，后来的维护者会据此重建已经存在的实现。
- **「为什么需要它」改为可逐条核对的对照表**：实时模型目录、额度窗口、花费估算、逐模型开关四项，各自标明原生 DSH 是否提供。散文式的描述只能整段信或整段疑，对照表可以逐行核对、过期了也只改一行。
- 补充说明：本插件**当前仍保留**自己的会话头实现（它为缺失会话 id 的请求提供一次性 UUID 兜底，而上游在缺失时不注入该头），待该兜底进入上游后再收缩。评估过程见 [`docs/scope-review-2026-10.md`](docs/scope-review-2026-10.md)。
- **新增 [`docs/scope-review-2026-10.md`](docs/scope-review-2026-10.md)**：插件存在必要性评估与职责收缩建议（**状态：未执行**，不描述当前行为）。本版已按本机实装版本（harness `0.2.1-rc.2`、pi-ai `1.3.0`）重算其数字：pi-ai 的 `opencode-go` 快照为 **29** 个模型（初稿按 1.1.0 写的 31 个），因此「实时目录仍是缺口」比初稿所述**更强**（缺口由 6 个扩大为 8 个）。

### 🧪 测试

- **新增 `tests/upstream-facts.spec.ts`**：守住「README 对上游的断言」与「实装的上游」之间的落差。此前套件守的是 manifest 与散文之间的一致，却**没有任何东西守散文与它所描述的上游之间的一致**——这正是那句失效断言在仓库里躺了两个月的原因，也是 v0.1.44 声明了 `llm-pi-ai` 已占用的 provider 键的同类盲区。断言读的是装在 `node_modules` 里的上游实现，因此上游一变就是一次红灯，而不是一段过期的散文。
- **修复一处负载敏感的时序脆弱**（`tests/adapter-stream-teardown.spec.ts`）：该用例此前把「ramp-up」与「stall」共用一个 5 秒期限，在全量并发 + v8 插桩下，握手耗时会吃掉整个预算，stall 被误报成 hang（早先还表现为「watchdog 在首个 delta 之前就触发」）。现在两个阶段各自计时：ramp-up 有独立的宽松上限，stall 从**收到首个 chunk** 起算一个 idle 窗口加余量。用例的判据不变——仍要求 stall 在部分输出之后发生、且以 `TIMEOUT` 失败而非挂起。
- 套件为 **44 个测试文件 / 326 个用例**。

### 📝 备注

- 上一版修复 idle 超时时留意到的一个语义细节：watchdog 的**第一次**计时窗口覆盖的是「SSE 握手 + 首个 delta」，而不是「两个 delta 之间的间隔」。默认的 `streamIdleTimeoutMs`（300 秒）远大于握手时间，不受影响；只有把它调到秒级以下才可能误杀。本版未改变该语义。

---

## [0.1.45] - 2026-10-18

### 🐞 修正 (Fixes)

- **撤回 configurable-provider 目录条目的注册**（v0.1.44 引入的那部分）。`opencode-go` 这个 provider 键**已经由内置的 `llm-pi-ai` 声明**——它会遍历 pi-ai 的整个内置目录（`llm-pi-ai/src/index.ts:148`），而 DSH 的 provider 目录**按键唯一**，重复声明抛 `DUPLICATE_DIRECTORY`（`llm/src/index.ts:515-518`）。

  **为什么必须撤回**：谁先注册谁赢，而 `llm-pi-ai` 的注册**没有 try/catch**（`llm-pi-ai/src/index.ts:246-261`）。一旦本插件先加载，这个异常会冒泡出它的 `apply`，**连带它服务的所有 provider（`deepseek`、`nvidia` 等）一起失效**。在 v0.1.44 里，因为 `@deepseek-ai/dsh-base` 排在 bundles 列表前面，本插件总是后手，所以只表现为一条没有用途的 error 日志——那是**加载顺序的侥幸，不是设计保证**。

  **代价为零**：Models 页本来就通过 pi-ai 提供 `opencode-go` 的配置入口，本插件再声明一次既冗余，又只增加一条"取决于加载顺序地破坏邻插件"的路径。

  **保留**的是同批做掉的、真正属于本插件的部分：discovery 以 profile 条目 id 作 `settingsNs` 注册（此前用模块名，导致 DSH 从不为它发起 discovery），以及取消信号向文档抓取的透传。

### 🧪 测试

- `tests/runtime-plugin-wiring.spec.ts` 改为**固化"不得注册目录条目"这一决定**（mock 记录任何调用，一旦有人加回来就红），并保留 `settingsNs` 与 signal 的断言。套件仍为 43 个文件 / 316 个用例。

---

## [0.1.44] - 2026-10-18

本版来自一轮四维度独立审计（代码 / 测试 / 交付 / 文档），共 41 项修复与增强。

### ⚠️ 破坏性变更 (Breaking changes)

- **`baseURL` 不再接受非本机的明文 `http://`**：凭证走 `authorization` 头，明文 http 会让 API Key 裸露在链路上。现在只有 `localhost` / `127.0.0.1` / `[::1]` 允许 http（本地 mock 与验证代理不受影响），其余主机**必须 https**，违规在加载或写入配置时立即报错。**若你把 `baseURL` 指向内网 http 网关，请先改为 https，否则升级后插件会被门禁拒绝加载。**
- **`exports["./client"].types` 已移除**：它指向 `./lib/types/client/index.d.ts`，而客户端半边是 `noEmit` 的浏览器 bundle，该文件**从未被生成过**——TypeScript 消费者此前拿到的是坏指针。
- **peer 上界由 `<0.3.0` 收紧为 `<0.3.0-0`**：DSH 的兼容判定含预发布，原范围会把 `0.3.0-rc.1` 判为兼容，从而放行一个从未验证过的主版本。`engines.dsh` 与 17 个 `dsh-*` peer 全部更新。
- **`prepare` 脚本已移除**：`npm ci` 不再隐式构建，请显式 `npm run build`（三个 CI workflow 已显式构建；`prepack` 仍保证发布产物是当次构建）。

### 🐞 修正 (Fixes)

- **流空闲超时会挂死，而不是抛出可重试的 `TIMEOUT`**：`adapter` 在 teardown 里 `await iterator.return()`，而契约明确要求不得等待（被放弃的 demand 会把 return 排在它之后）；同时 `AbortSignal.any` 会用后 abort 的源覆盖 watchdog 的 reason，导致超时被读成普通取消。两处一起修好。
- **CI 缺少 lint 门禁**：`ci.yml` 从未跑过 `npm run lint`，lint 失败要等到手工发布那一步才暴露——而那时 tag 与公开 Release 已经存在。现已加入。
- **验证脚本失败时仍返回退出码 0**：`model-probe.mjs` 的失败分支只打印不置码，"失败"会被误读成通过；`live-check.mjs` 还把模型 id 钉死在一个早已从内置目录消失的条目上，根本跑不起来。两者都改为用退出码表达结果，并补上真实断言。
- **`ctx.llm.registerModelDiscovery` 是死注册**：从不注册 provider 目录条目，而 DSH 只为目录条目发起 discovery；`signal` 也被忽略（上游契约明文要求 honoring）。现已注册目录条目、改用 profile 条目 id 作 `settingsNs`、并透传 `signal`。
- **冷启动首次推理最坏要等 20 秒**：目录构建被文档抓取绑架——两个文档 URL 串行、各 10 秒超时。现改为并行，并把取消信号贯通整个 snapshot/build 路径。
- **`loader/volatile-update` 裸注册**：`syncRoute` 内的注册被释放时会抛错，而 Cordis 的 emit 是 `Array.map`，一个同步抛错会饿死其后的所有 listener。现已包上 try/catch 并记日志。
- **目录失败复用了用量的错误码**（`catalogFailure` 是死代码且码值与 usage 相同，界面会按错误码走错分支）：改为独立的 `dshopencodego/catalog-unavailable` 并真正使用。
- **会话回放状态自己读不回来**：写侧允许的 `stopReason` 集合不是读侧白名单的子集，`pending`/`deferred` 会被写进日志、下一轮降级并丢签名。写侧现收敛到可回放集合。
- **`rc.10` 被判成比 `rc.9` 旧**：更新检查用字典序比较预发布标识符，现按 semver 规则比较（数字按数值、数字小于字母）。
- **发布说明脚本的正则用了 JavaScript 不支持的 `\Z`**：它退化成字面量 `Z`，导致 CHANGELOG 的**最后一段**（通常正是要发布的版本）整体匹配失败、发布被中止。
- **构建脚本依赖调用者的当前目录**：从其他目录执行会删掉该目录下的 `lib/`，并因找不到本地 `tsc` 而失败。现以包根定位。

### ✨ 新增 (Features)

- **估算花费**：用量面板新增按 models.dev 单价 × provider 回传 token 的**估算金额**（不是账单；订阅端点仅供参考，按量端点才有对账意义）。**没有单价的模型如实显示「未定价」并列出模型名，绝不以 0 冒充免费**；单价随每次调用记录，目录刷新不会重算已花掉的 token。
- **推理 token**：provider 报告的思考 token 单独显示。它是 `outputTokens` 的**子集**，因此**不计入总量**，避免同一批 token 被算两次。
- **插件出现在 DSH 的 provider 配置界面**：注册了 provider 目录条目，并声明默认端点；缺凭证时给出可修复的诊断，而不是静默缺席。
- **无效模型开关诊断**：`modelVisibility` 里写了但网关并不提供的模型 id（例如已下线的模型）现在会被一次性警告指出，而不是静默无效。

### 🔒 安全 (Security)

- **验证代理不再把凭证明文落盘**：`recording-proxy.mjs` 记录请求头前会脱敏 `authorization` / `x-api-key` / `cookie`（只保留 scheme 与长度，供比对）；文档标注历史产物可能仍含明文，不要分享或提交。
- **`.gitignore` 覆盖 `.env` / `.env.*`**（此前只靠"仓库里没有该文件"）。

### ⚙️ 发布与工程 (Release & engineering)

- **`release.yml` 门禁对齐 `ci.yml`**：它创建**对外可见**的 Release，此前却只跑 `npm test`（无覆盖率地板、无 lint、无 typecheck）。现为 build → lint → typecheck → test:coverage。
- **npm 发布后有核验**：`publish-npm` 发布后确认 registry 真的 served 该版本（失败非零退出）；另新增只读的 `verify-registry` workflow，每周核对最新 tag 与 registry（历史上 0.1.0–0.1.4 只有 tag、从未上 npm）。
- **workflow 硬化**：补 `permissions`（最小化）、`concurrency`、`timeout-minutes`，并新增 Dependabot 跟踪 `github-actions` 与 `npm`。
- **`lib/types` 不再携带 31 个 `.js` 编译副产物**（−157 KiB，这些文件运行时用不到且会绕开 bundle 走另一条解析路径）。
- **客户端 external 表与 DSH 平台模块表做机械校验**：原先的检查是自证的（被 `external` 命中的说明符永远不会出现在 `unsupported` 一侧），发现不了上游改名。

### 🧪 测试

- **43 个测试文件 / 317 个用例**；覆盖率 statements 81.9% / branches 76.9% / functions 74.8% / lines 85.5%（地板 75/70/70/80）。
- 新增覆盖：流空闲超时与 teardown、验证脚本的退出码契约、运行时装配与目录条目、回放与更新检查、花费与用量观测、`baseURL` 边界、发布说明提取。
- 修正一处**负载敏感的时序脆弱**：`adapter-stream-teardown` 的 stall 窗口原为 100 ms，在全量并发 + v8 插桩下会在收到首批 delta 前就触发 watchdog，导致 `test:coverage` 间歇失败（CI 更慢，几乎必然踩到）。

### 📖 文档

- **README 兼容性章节按源码修正**：真正生效的门禁是 `engines.dsh`（声明了它就**只**用它，peer 范围被整体跳过），原文说反了；同时给出上界为何必须是 `<0.3.0-0` 的解释，以及"如何确认装成功"的正确方法（原先给的 `--dump-config | grep` 对被门禁拒绝的行同样会输出，证明不了加载成功）。
- **`CONTEXT.md`** 端点修正为 `inference/go/v1`（ADR-0006 迁移后名词表未同步）。
- **ADR-0004** 删除代码中从不存在的 `qwen* → anthropic-messages` 家族规则并留修订痕；**ADR-0006** 的快照计数标注为当时值；**新增 ADR-0007** 记录显式传递 peer 的意图。
- **`docs/` 增加索引**，四份阶段性文档归档至 `docs/archive/` 并补状态行，ADR 0001–0005 补齐 Status/Decision/Consequences。
- **README 补配置约束**（`baseURL` 形状、`refreshMinutes` 上限、`modelLimits` 的 `null` 语义、`modelProtocols` 合法值、`retryPolicy`）与用量口径说明；默认开关规则的描述改为与代码一致的"逐模型覆盖 + 未列出仍走 top5"。

---

## [0.1.43] - 2026-10-17

### 🔧 依赖跟进 (Dependency tracking)

- **跟进到 DSH `0.2.1-rc.2`**：21 个 `dsh-*` 开发依赖升到 `0.2.1-rc.2`，`@deepseek-ai/cordis` 升到 **`4.0.5` 正式版**。
- **`cordis` 的 peer 范围补上 `4.0.5`**：此前只有 `4.0.4 || 4.0.5-alpha.1 || 4.0.5-alpha.2`——那时 `4.0.5` 还只有 alpha。DSH `0.2.1-rc.2` 起用的是**正式版** `4.0.5`，不补这一项，插件在 rc 环境下会被 peer 门禁直接拒绝加载。
- **上游契约层零改动**：`llm`、`gateway`、`typert`、`settings`、`client/modules`，以及 vendored 的 `cordis` 源码，在 `0.2.1-alpha.5 → 0.2.1-rc.2` 之间**只改了版本号**（逐个目录 `git diff --stat` 确认）。因此本次**不需要任何代码适配**。
- **全新安装才干净**：增量安装会因旧 `package-lock.json` 与 rc.2 的 peer 组合报 `ERESOLVE`（`dsh-attachment@rc.2` 要求 `dsh-brand@rc.2`，而 lock 里仍是 alpha.5）。删除 `node_modules` 与 lock 后重装：**244 包 / 0 漏洞 / 无 ERESOLVE**——与 T-24、T-26 的既定流程一致。
- **同时兼容两代运行时**：`0.2.0-rc.2`（cordis `4.0.4`）与 `0.2.1-rc.2`（cordis `4.0.5`）都在声明范围内，range 未变（`>=0.2.0-rc.1 <0.3.0`）。桌面端内置的 DSH 是 `0.2.0-rc.2`，本次改动不会把它排除在外。

---

## [0.1.42] - 2026-10-17

### ✨ 改进 (Improvements)

- **「更新说明」按钮现在真的能看到说明**：它原先指向 **npm 包页面**——而 npm 渲染的是 README，**不含更新日志**，所以这个按钮回答不了它唯一该回答的问题："这一版改了什么"。现在指向**该版本的 GitHub Release**（`/releases/tag/v<版本>`，检查尚无版本时退回 releases 索引）。
- **发布流程自动带上更新说明**：`release.yml` 原先用 `gh release --generate-notes`，结果每个 Release 的说明只有一行 compare 链接。现在由新增的 `scripts/release-notes.mjs` **从 `CHANGELOG.md` 提取对应版本段落**作为说明；提取不到就**以非零退出码中止发布**，而不是发布一个空说明。手工创建过的 Release 也会被补上同样的说明。

### 🐞 修正 (Fixes)

- **`update/check.ts` 的模块注释已过时**：它仍写着"registry 不可达就静默隐藏横幅"——那是 v0.1.28 修复前的行为。实际上现在 `UpdateStatus.checked` 会保持 `false`，页面明确报"无法访问 registry"，而不是把它呈现成"已是最新"。

### 🧪 测试

- 新增两条结构性不变量：`REPOSITORY` 常量与 `package.json` 的 `repository` 一致（漂移会让链接 404）；「更新说明」链接必须指向 Release 而非 npm 包页面。

---

## [0.1.41] - 2026-10-17

### ⚡ 工具链 (Tooling)

- **`typescript` 6.0.3 → 7.0.2**：类型检查从 **31.09 秒降到 3.28 秒（约 9.5 倍）**，且对我们的代码**零报错**。
  - **为什么它不影响运行时**：本插件的运行时代码由 **esbuild** 产出，`tsc` 只做两件事——类型检查、生成 `.d.ts`。升级前后 **`lib/index.js` 逐字节相同**（`FBDF08B1…`），这条是本次升级的硬验收指标，不是推断。
  - **对外声明文件**：用两个版本各自生成后逐一比对，**30 个文件完全相同**，仅 1 个差异——`INPUT_MODALITIES` 的字面量引号由双引号变为单引号，类型语义不变。
  - 与 DSH 的版本差异（DSH 仍在 `typescript@^6.0.3`）**不影响运行**，只是工具链版本不同；`peerDependencies` 的门禁从不检查 TS。

### 🐞 修复 (Fixes)

- **Client 产物不可复现**：`lib/client.js` 每次构建都不相同——差异来自 CSS Modules 的类名映射对象，lightningcss（Rust）返回 export map 的顺序在两次运行间会变。类名本身是稳定的（由文件名与局部名哈希而来），变的只是**写入顺序**，但这已足够让产物无法用哈希校验。现按名排序后再写出：**连续三次构建得到同一个哈希**。`lib/index.js` 一直是确定的，未受影响。

---

## [0.1.40] - 2026-10-17

### 🛠️ 工具链 (Tooling)

三项与 DSH 运行时**无关**的升级（它们都不产出运行时产物，见下），因此与宿主版本是否一致不构成约束：

- **接入 `oxlint`（1.88.0）并接进发布流程**：新增 `npm run lint`，并在 `publish-npm.yml` 里置于 `npm ci` 之后、测试之前——静态检查最快能失败，发布不该先花几分钟跑完套件再死在 lint 上。首次运行只报 2 条：一条是真问题（`tests/mock-gateway.ts` 把三元表达式当语句用，已改写为 `if/else`），一条是有意忽略的 catch 参数（按业界惯例配置 `caughtErrorsIgnorePattern: '^_'`，而不是关掉规则）。已验证**有告警时退出码为 1**，因此这道闸门是有效的而非摆设。
- **`vitest` 4.1.12 → 5.0.5（含 `@vitest/coverage-v8`）**：零破坏性变更，33 文件 / 229 用例全过，`test:coverage`（发布流程依赖）退出码 0，覆盖率 80.32 / 73.61 / 73.33 / 84.08 均高于门槛。
- **`jsdom` 29.1.1 → 30.1.3**：jsdom 环境的用例与全量套件均通过。

### 📖 文档 (Documentation)

- **修正 README 里严重过时的测试计数**：正文写着「148 个用例 / 24 个文件」，实际已是 **229 / 33**——漂移了 81 个用例无人察觉。现改为按目录校验的**文件数**，并新增用例把它钉在 `tests/` 目录上（已用临时回退验证：改成 24 会立刻失败）。用例数不再写进正文，因为 `it.each` 的展开让它无法从源码静态数准，写死就一定会再次漂移。
- 开发命令列表补上 `npm run lint`。

### 📌 未升级项（有意保留）

`typescript` 6.0.3 → 7.0.2 **本次不做**：它对 DSH 运行时同样没有影响（运行时代码由 esbuild 产出，`tsc` 只做类型检查与 `.d.ts`），但 **DSH 自身当前也停在 `typescript@^6.0.3`**。保持与宿主工具链同版本，比追求最新更有价值——需要时可以再单独评估。

---

## [0.1.39] - 2026-10-17

### 🧹 清理 (Cleanup)

无功能变更。一次代码审计的结果：

- **修正已失效的构建说明**：`scripts/build.mjs` 头部仍写着"所有包都保持 external（pi-ai 与 schemastery 来自本包的 dependencies）"——自 v0.1.38 起二者已编译进产物，`dependencies` 也为空。说明与代码不符会误导后来者，尤其在一个"打包与否"正是关键决策的位置。
- **收回 21 个内部符号的导出**：它们在各自模块内被使用（不是死代码），但不在 `src/index.ts` 的公开导出列表中，`export` 只会让实现细节看起来像对外契约。涉及 `catalog/`、`client/Section.tsx`、`config.ts`、`models.ts`、`update/check.ts`、`usage/windows.ts`。
- **审计同时确认**（未发现问题）：无死代码——`tsconfig` 已开启 `noUnusedLocals`/`noUnusedParameters` 且 `target` 为 `ES2024`、`strict` 与 `exactOptionalPropertyTypes`、`noUncheckedIndexedAccess` 全部到位；所有 devDependency 均被引用；`dependencies` 为空；已删除代码（0.1.37 的警告过滤）无任何残留引用；`scratch/` 调查产物已被 gitignore，不进仓库也不进包。

### 📌 已知的依赖滞后（本次未动，需要时再评估）

`react`/`react-dom` 18 与 `@types/react` 18 落后于 19：**这三项必须跟随宿主**——Client 产物把 React 留给 DSH Web 的模块表提供，擅自升级只会让类型与实际运行时脱节。`@types/node` 22 对应 `engines.node` 的下限（`^22.19.0`），保持一致。可独立评估的是 `typescript` 6→7、`vitest` 4→5（含 `@vitest/coverage-v8`）、`jsdom` 29→30，三者都是大版本，属于独立任务而非本次清理。

---

## [0.1.38] - 2026-10-17

### 🔧 根本修复 (Root cause)

- **成片的 `Accessing non-existent property 'Allow' …` 从机制上消除**，取代 v0.1.37 的过滤做法。
  - **根因**：`pi-ai` 对 `partial-json` 用的是 ESM **具名导入**。Node 解析 CommonJS 的具名导出时会枚举该模块的 exports（`cjs-module-lexer` 的回退路径），而 `partial-json` 的 `index.js` 与 `options.js` 互相 require——在对方尚未初始化时读到 `Allow`，**每读一次打印一次**；插件重载会重新走一遍模块图，于是升级安装后成片出现，重启后消失。
  - **修法**：把 `pi-ai`（连同其依赖 `partial-json`）**打包进产物**。Node 的 ESM→CJS 互操作不再参与，**枚举这一步根本不存在**——不是把提示藏起来，而是让产生它的路径消失。
  - **体积代价被抵消**：`providers/all` 会载入**全部** provider 的模型数据（仅 `providers/data` 就有 991 KB）与所有厂商的 API 实现。改为按公开子路径导入（`providers/opencode-go.models`、`models`、`utils/overflow`、`utils/transcript`）后，产物为 **1.86 MB**（npm 包压缩后 **0.42 MB**）。原先外置时这些代码同样会被加载，**总量并未增加**。
  - **附带收益**：本插件**不再有运行时依赖**（`dependencies` 现为空），安装者不必再解析 `pi-ai`/`schemastery`，也不会因 profile 里 pi-ai 版本不同而产生行为差异。
  - **正确性依据**：换用 `OPENCODE_GO_MODELS` 前逐条比对过它与 `getBuiltinModels('opencode-go')` 的结果——29 个模型 id 完全一致，抽样记录逐字段相同。

### ↩️ 回退 (Reverted)

- **撤销 v0.1.37 的警告过滤**。按消息前缀丢弃一条警告是在**掩盖**问题，与本插件一贯坚持的"失败必须可见"相悖——v0.1.26（失败静默）与 v0.1.28（查询撒谎）两次修复正是为消除这类做法。产生警告的路径既然能移除，就不该把它藏起来。

---

## [0.1.37] - 2026-10-17

### 🔇 噪声治理 (Noise)

- **成片的 `Accessing non-existent property 'Allow' …` 警告不再出现**：`pi-ai` 对 `partial-json` 用的是**具名导入**，而解析 CJS 的具名导出会让 Node 枚举该模块的 exports；`partial-json` 内部 `index.js` 与 `options.js` 互相 require，于是在对方尚未初始化时读到 `Allow`，**每读一次打印一次**。插件重载会重新走一遍模块图，因此升级安装后往往成片出现，而重启后消失。
  - **无功能影响**：该警告只提示属性读取时机，`parse` 的行为已实测验证（部分 JSON 解析正确）。
  - 实现方式：按**消息前缀**精确过滤这一条。Node 发这条警告时**不带 type**（默认 `Warning`），因此 `--disable-warning=<code|type>` 无法选中它；前缀匹配是可用的最窄过滤，且只丢弃这一条消息，其余警告原样透传。
  - 安装时机为 `apply` 的第一条语句（ES 的 import 会被提升，`pi-ai` 在本 bundle 任何语句执行前就已求值，故首次枚举无法拦截——能被拦截的正是重载产生的那些）。标记存放在 `process` 上的 `Symbol.for` 键，插件被重新求值也不会重复包装。
  - 新增用例：消息识别（字符串与 `Error` 两种形态）、只丢弃该条、安装幂等、以及 `apply` 确实安装它。

---

## [0.1.36] - 2026-10-17

### 💥 破坏性变更 (Breaking)

- **不再支持 DSH `0.2.0` 之前的版本**：17 个 `@deepseek-ai/dsh-*` 的 peer 范围由 `>=0.1.7-alpha.1 <0.2.0 || >=0.2.0-rc.1 <0.3.0` 收敛为 **`>=0.2.0-rc.1 <0.3.0`**，`engines.dsh` 同步。`0.1.7` 系列及更早的运行时接口与本插件当前依赖的接口已经不同，继续声明只会让门禁放行一个从未验证过的组合。
- **`@deepseek-ai/cordis` 移除 `4.0.2`/`4.0.3`**：二者只被 `0.2.0` 之前的运行时使用。已按 DSH 逐版核对保留对应分支——`4.0.4` 对应 `0.2.0-rc.1`/`rc.2`，`4.0.5-alpha.1` 对应 `0.2.1-alpha.1`/`alpha.2`，`4.0.5-alpha.2` 对应 `0.2.1-alpha.3` 及之后。
- **低版本用户的影响**：运行 DSH `0.1.x` 的组合会因门禁判定不通过而**禁用本插件行并打印原因**（其他插件不受影响）。需要继续使用旧版 DSH 的用户请留在 v0.1.35。

### 📖 文档 (Documentation)

- README 兼容性章节重写（中英双语）：支持范围、cordis 三个分支各自对应的 DSH 版本、以及在范围内**实际验证过的基线**（`0.2.0-rc.1`、`0.2.0-rc.2`、`0.2.1-alpha.3`/`alpha.4`/`alpha.5`）。
- 源码中 5 处指代 `0.1.7` 的注释改为不带版本号的表述——它们解释的是当前行为，而版本号在停止支持后只会误导读者。
- 新增用例锁定该决策：peer 与 `engines.dsh` 不得再出现 `0.1.x`，cordis 不得再出现 `4.0.2`/`4.0.3`。

---

## [0.1.35] - 2026-10-17

### 🔄 打底数据同步 (Fallback data)

- **pi-ai `1.0.2` → `~1.3.0`**：其内置目录正是本插件的打底数据（协议阶梯的第一级与离线兜底）。旧目录已过时——官方文档当前列出的模型与 1.3.0 内置目录高度吻合，而 1.0.4 停留在一个更早的集合上。同步后：
  - **新增** `cat-jam-free`（`openai-completions`）、`claude-haiku-5-5`（`anthropic-messages`）、`gemini-4-argon-contributor`、`space-bunny` 的内置协议；
  - **移除** `deepseek-v4-flash`、`deepseek-v4-flash-vision-exp`、`grok-4.6`、`minimax-m2.7`、`space-bunny-free` —— 官方文档确认这些已不在 Go 端点。
  - 已验证类型检查与全部测试通过；`adapter.spec.ts` 中一个用例原先拿 `deepseek-v4-flash` 当样本，该模型已下线，改用仍在目录中的 `deepseek-v4.1-flash`。

### 🐞 修复 (Fixes)

- **不受支持的线协议会被当成可用模型列出**：`metadata.ts` 把内置目录的 `api` 用 `as WireProtocol` **裸断言**，绕过了本已存在的 `asWireProtocol` 守卫。pi-ai 1.3.0 把 `gemini-4-argon-contributor` 标为 `google-generative-ai`（第四种协议，`buildProvider` 并未挂载该实现），于是该模型会以最高可信度来源 `builtin` 进入模型列表、`unavailable` 为空，直到用户发起流式请求才失败——正是本插件一贯拒绝的「静默的谎话」。
  现在内置协议先经守卫（不再是裸断言），且 `assemble` 对「目录声明了本插件无法实现的协议」的 id 直接归入 `unavailable` 并给出原因（`its wire protocol "…" is not implemented by this plugin`），其余模型不受影响。新增用例覆盖该拒绝行为。

---

## [0.1.34] - 2026-10-17

### 🛠️ 内部优化与加固 (Internal Improvements)

- **依赖跟进到 DSH `0.2.1-alpha.5`（T-26）**：21 个 `@deepseek-ai/dsh-*` 开发依赖升至 `0.2.1-alpha.5`（cordis 维持 `4.0.5-alpha.2`）。全新安装 258 包 / 0 漏洞，三关全绿。先核对过上游：`llm`、`typert`、`settings`、`client` 等契约层**源码零变更**（仅版本号），因此**无需适配**。
- **README 兼容性表修正四处漂移**：该表是读者判断兼容性的依据，却已过期——`pi-ai` 仍写着"精确锁 `0.87.1`"（实际 `~1.0.2`，差三个大版本）、cordis peer 少了 `4.0.5-alpha.1/alpha.2` 两个分支（DSH `0.2.1-alpha.3`+ 实际使用）、`engines.dsh` 少了 `0.2.1-alpha` 段、`schemastery` 写作 `^3.18.3`（实际 `~3.18.5-alpha.2`）。中英双语同步修正。
- **新增 README 一致性测试**：从 `package.json` 读取声明，逐条断言兼容性表**对应表格行**的内容（中英各一份）。断言精确到行而非整篇——整篇 `toContain` 曾因版本串在故障排查节里再次出现而放过了漂移；测试有效性已通过临时回退验证。
- **插件管理器持有对象补齐清理**：`inject` 回调返回 disposer，服务 fiber 消失时清空引用，避免调用已释放的命名空间。

### 📌 已知噪声

- 本仓库全新 `npm install` 会出现 `npm warn ERESOLVE overriding peer dependency`：`dsh-settings@alpha.5` 声明 `cordis-plugin-loader ~1.0.6-alpha.2`，该范围按 semver **同时接受正式版 `1.0.6`**，而正式版要求正式版 cordis，与宿主使用的 `4.0.5-alpha.2` 不匹配。这些包仅是本仓库 devDependencies 的传递依赖，测试不加载它们（`tests/` 中无引用），发布产物也不含 node_modules —— 纯警告，无功能影响。

---

## [0.1.33] - 2026-10-17

### 🐞 修复 (Fixes)

- **有插件管理器的组合却报「无法在此应用更新」**：v0.1.29 起，插件管理器通过一次性的 `ctx.get('remote.pluginManager')` 获取。Cordis 的 `get` 默认是 strict 的——当提供该服务的 fiber 尚未 `ACTIVE` 时返回 `undefined`，而插件 `apply` 期间正是这种状态。取到的那一次 `undefined` 被固化下来，页面便永久显示「当前组合没有插件管理器」（用户实测截图确认），一键更新因此完全不可用。
  现改为**响应式 `inject`**：由客户端入口在服务真正可用时填充一个持有对象（`PluginManagerHolder`），页面每次应用更新时读取其当前值。服务晚到也能自愈，缺失时仍如实降级为该提示。
- 新增回归用例：持有对象在页面构建时为空 → 报 `no-plugin-manager`；随后填充 → **同一控制器**可正常完成更新。静态声明测试的读取侧扫描同时扩展到任意接收者名（`managerScope.remote.…`），避免嵌套 inject 回调里的读取逃过检查。

---

## [0.1.32] - 2026-10-16

### 📖 文档 (Documentation)

- **补齐配置文档中缺失的四个字段**（中英双语 README）：`streamIdleTimeoutMs`、`maxRequestImageBytes`、`requestImagePixelBudget`、`requestImageMaxBytes` 在代码里一直有默认值与校验，但 README 从未列出，使用者只能读源码才能发现。
- 新增两段说明：**流超时**约束的是两次流事件之间的最长静默（而非请求总时长，故长思考模型不会被误判），以及**三个图片字段各管一层**（单图编码前字节 / 单图总像素 / 整请求 base64 后载荷）——附对照表，并说明不支持图片的模型在发请求前即被拒绝。

---

## [0.1.31] - 2026-10-16

### 🛠️ 内部优化与加固 (Internal Improvements)

- **依赖跟进到 DSH `0.2.1-alpha.4`（T-24）**：21 个 `@deepseek-ai/dsh-*` 开发依赖由 `0.2.1-alpha.3` 升至 `0.2.1-alpha.4`，`@deepseek-ai/cordis` 维持 `4.0.5-alpha.2`。已按 T-01 约定备份 `package.json`/`package-lock.json` 并记录 SHA256（`scratch/t24-backup/`），删除 `node_modules` 与锁文件后全新安装：258 个包、0 漏洞、无 ERESOLVE。运行时用的 peer 范围与 `engines.dsh` 本已覆盖 `alpha.4`，无需改动。
- **修复用量 pill 测试的时序脆弱性**：该用例只等待按钮出现，而按钮在读数返回前就已渲染（标签先是省略号），读数稍慢便断言到占位符而间歇失败（CI 上会表现为发布失败）。现改为等待**数据**而非元素，并新增一个刻意延迟读取的用例，使该等待契约每次都被执行。

---

## [0.1.30] - 2026-10-16

### 🐞 修复 (Fixes)

- **冷启动时缺失的模型不会被重新读取**（间歇性 `opencode-go has no model "…"`）：`forModel` 用“await 之后的快照是否仍等于 await 之前的缓存”判断要不要重验证，而在冷目录上缓存本就是空的，该比较恒为假，重验证被跳过——首次构建若恰好没带上某个模型（例如与模型列表/元数据抓取发生竞态），请求会直接以 `UNKNOWN_MODEL` 失败，而不是重读一次。现在只要快照无法服务该 id 且它也不在“已声明但无法配置”集合中，就重验证一次；这也解释了 `adapter.spec.ts` 长期存在的间歇失败。
- 新增两个针对性用例：冷目录收到未知模型时**必须**重验证，已能服务的模型**不得**重验证。两条用例在旧实现上分别呈现失败/通过，已确认其确实锁住该缺陷。

---

## [0.1.29] - 2026-10-16

### 🐞 修复 (Fixes)

- **一键更新会先卸载再失败，可能让插件消失**（严重）：预检把 `pluginManager.inspect` 的结果当作“有 `bundle` 字段即为安全”，但该结果是联合类型——`status: 'refused'`（例如网络不可达）**根本没有 `bundle` 字段**，判断因此落空，代码会径直卸载正在运行的版本；一旦随后的安装失败，用户将没有任何可用版本。现在预检明确区分三种结果：`refused` 与 `bundle: false` 都在动手之前中止并保留当前版本，只有确认通过才进入卸载步骤。
- **`inspect` 调用参数个数错误**：其描述符声明两个业务参数（spec 与 options），网关客户端会拒绝位置参数个数不符的调用，即使 `options` 在 TypeScript 里是可选的。现按描述符传两个参数。

### 🛠️ 内部优化与加固 (Internal Improvements)

- 测试中的 `pluginManager` 替身改为**严格校验位置参数个数**（与网关客户端一致），并新增“无法验证目标时绝不卸载”的回归用例；`inspect` 少传参数的错误此前只会在真实页面上暴露。

---

## [0.1.28] - 2026-10-16

### 🛠️ 内部优化与加固 (Internal Improvements)

- **不再把“查不到”说成“已是最新”**：registry 不可达时，Host 此前返回与“确认无更新”完全相同的读数，页面因此会显示“已是最新版本：x.y.z”——这是一句静默的谎话，与导致更新面板空白的缺陷同族。`UpdateStatus` 新增 `checked` 字段区分两者：未获得答复时页面显示“无法访问 npm registry，未获取到版本信息”并给出重试，不再冒充最新。
- **静态声明测试补全覆盖**：原测试只比对设置页的命名空间，现同时扫描客户端入口自身的 `scope.remote.*` 读取，确保入口文件里读取的命名空间也已声明（本次两处 inject 遗漏正是这类缺陷）。
- 其余审计项确认无须改动：Host 侧服务访问全部走宽松 `ctx.get()` 或已声明依赖；用量 pill 在页面隐藏时不轮询、失败保留旧读数并标 stale、读取超时 10s 小于 60s 轮询间隔，不会堆积请求。

---

## [0.1.27] - 2026-10-16

### 🛠️ 内部优化与加固 (Internal Improvements)

- **真正的根因：Cordis 的 inject 声明缺失**（0.1.23–0.1.26 的更新面板空白全部由此而来）。Cordis 对**未声明**的服务读取不是返回 `undefined`，而是抛 `cannot get property "…" without inject`（见 `vendor/cordis/src/reflect.ts`）。设置页读取 `remote.opencodeGoUpdate` 却从未声明它，首查即在客户端抛错，被面板的 catch 吞成永久空白。
- 同一缺陷的第二处：`remote.pluginManager`（一键更新用）同样未声明，按下“立即更新”必然失败。它改为通过宽松的 `ctx.get()` 获取而非必需依赖——插件管理器是独立宿主插件、组合可能不含它，声明为必需会让整个设置页在缺失时消失；缺失时仅一键更新给出可见说明。
- **新增静态一致性测试**（`tests/inject-declarations.spec.ts`）：比对设置页读取的 Remote 命名空间与客户端 inject 声明，遗漏即失败。该测试在落地时立刻抓出了上述第二个缺陷。真实框架行为也在 `tests/update-panel.spec.ts` 中以避免静默的方式锁定（失败必须可见）。

---

## [0.1.26] - 2026-10-16

### 🛠️ 内部优化与加固 (Internal Improvements)

- **修复更新面板在真实页面永远空白**（两个缺陷叠加，0.1.23–0.1.25 均受影响）：
  1. 检查失败时 phase 回落到 `idle`，而 `idle` 不渲染任何内容——于是**任何失败都不可见、也无法重试**；现改为进入可见的 `failed` 态并给出“重新检查”。
  2. 设置页在 catalog/credentials 可见时即构造 controller，而 `remote.opencodeGoUpdate` 排在同一个异步 mount 的末尾，首查时可能尚未注册，`undefined.readUpdate()` 抛 TypeError 后被 catch 吞掉——这正是“日志干净、刷新正常、就是没有横幅”的成因。现等待该 namespace 挂载（最多 2s，50ms 轮询），超时才报可见失败。
- 新增两个回归用例锁死上述行为（延迟挂载自愈、失败可见），并在 client bundle 中确认修复已随构建注入。

---

## [0.1.25] - 2026-10-16

### 🛠️ 内部优化与加固 (Internal Improvements)

- **修复更新检查在线上永远不触发**：`readUpdate(force)` 在线上传了位置参数，而手写描述符声明 `parameters: []`，网关客户端按 arity 直接拒收，页面静默保持无横幅。改为与目录 `read`/`refresh` 对齐的双方法（`readUpdate`/`refreshUpdate`，均零参），并以模拟网关 arity 检查的严格 fake 锁死该约定。

---

## [0.1.24] - 2026-10-16

### 🌟 对外可见变更 (User-Facing Changes)

- **更新状态常驻可见**：无新版时也显示“已是最新版本：x.y.z” + “重新检查”按钮，手动检查入口不再依赖横幅出现。

---

## [0.1.23] - 2026-10-16

### 🌟 对外可见变更 (User-Facing Changes)

- **设置页一键更新**：
  - 设置页打开时检查 npm 是否有新版本；有则显示横幅（新版本号、当前版本、更新说明链接）与“立即更新”按钮。
  - 点击后经二次确认，依次调用宿主 `pluginManager` 的 `inspect`、`removeBundle`、`installBundle`（与官方插件更新按钮完全相同的两步流程），无需手动卸载重装。
  - 插件自身绝不下载或替换自己的文件：清单锁、peer 兼容检查、构建审批与 HMR 生命周期仍归宿主；不兼容版本、待批准构建、需重启移除等情况均以指引文案呈现，绝不静默重试或自动豁免。

### 🛠️ 内部优化与加固 (Internal Improvements)

- **错误分类修正**：网关以 `429` + `"type":"server_error"` 上报上游不可用时，分类为 `SERVER` 而非 `RATE_LIMIT`（此前仅按状态码误判；两者均可重试，行为不变，诊断与遥测更准）。
- **回归锁定**：补 `reasoning_options` 缺席时沿用 installed level map 的用例；新 models.dev 形态（`budget_tokens`、空数组、混合）已有覆盖。

---

## [0.1.22] - 2026-10-15

本次发布针对 DeepSeek Harness `0.2.1-alpha.3` 运行时底座完成了依赖对齐、测试基础设施加固、无效配置清理与官方端点平滑迁移。

### 🌟 对外可见变更 (User-Facing Changes)

- **默认端点口径迁移 (R-C1)**：
  - 将默认网关 `DEFAULT_BASE_URL` 从 `https://opencode.ai/zen/go/v1` 迁移至官方推崇的 `https://opencode.ai/inference/go/v1`（详见 [ADR-0006](docs/adr/0006-endpoint-migration-to-inference.md)）。
  - 未显式配置 `baseURL` 的实例将自动指向新端点，经实测 `/models` 目录（37个模型）与 `/usage` 配额结构保持 100% 行为等价。
- **剔除无效模型配置 (R-B4)**：
  - 从预设配额表（`SEED_QUOTAS`）中剔除 `space-bunny-free`。OpenCode Go 官方端点当前并不提供该模型（实测调用返回 400 错误），历史收录源于第三方爬虫元数据偏差。
- **支持 Console 主端点 (R-C2 / T-21)**：
  - 新增导出 `CONSOLE_BASE_URL = 'https://opencode.ai/inference/v1'`。
  - 用户可配置 `baseURL: 'https://opencode.ai/inference/v1'` 接入 OpenCode Console 主端点，完整解锁 86 个按量与免费模型。
  - 内置健全的四级协议降级与家族推断，确保全量模型正确映射至 Chat Completions、Responses 或 Messages 协议，且在 Console 缺失 `/usage` 时平稳降级，保障系统稳定运行。
- **补齐会话亲和头 (R-C3 / T-22)**：
  - 导出 `SESSION_AFFINITY_HEADER = 'x-session-affinity'`，请求同时携带 `x-opencode-session` 与 `x-session-affinity`（同会话内取值严格一致），对齐上游官方行为，增强网关亲和路由与 Prompt Cache 命中率。
- **运行时环境兼容范围扩大 (R-A3, R-A5)**：
  - 更新 `package.json` 中的 `engines.dsh` 为 `">=0.1.7-alpha.1 <0.2.0 || >=0.2.0-rc.1 <0.2.1 || >=0.2.1-alpha.1 <0.3.0"`，在标准 semver 语义下无缝兼容 `0.2.1-alpha.*` 预发布版本运行时。

### 🛠️ 内部优化与加固 (Internal Improvements)

- **依赖对齐与升级 (R-A1, R-A2, R-A4)**：
  - 核心依赖对齐至 `@deepseek-ai/cordis@4.0.5-alpha.2`，20 个 `@deepseek-ai/dsh-*` 依赖升至 `0.2.1-alpha.3`，`schemastery@~3.18.5-alpha.2`。
  - 补全所有缺失的运行时 peer 依赖并配置可选元数据，全新 `npm install` 零 ERESOLVE 冲突。
- **单元测试零网络依赖与稳定性消除 Flake (R-B1, R-B2)**：
  - 固化 `models.dev` 真实元数据为本地离线 fixture，测试过程 100% 离线运行。
  - 全面重构 mock gateway 与全局 fetch 拦截机制，测试生命周期内彻底隔离全局污染，高并发下连续 20 次压测通过率 100%（20/20 全部绿灯）。

---

## [0.1.21] - 2026-09-29

- 适配 DeepSeek Harness `0.2.1-alpha.2`。
- 增强会话头注入与时钟生命周期管理。

## [0.1.20] - 2026-09-25

- 移除脆弱的 `postinstall` 增量解析补丁，拥抱上游行为（详见 [ADR-0005](docs/adr/0005-drop-pi-ai-patch.md)）。
