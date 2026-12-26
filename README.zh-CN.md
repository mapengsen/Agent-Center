# Agent Center

语言：<a href="https://github.com/mapengsen/Agent-Center/tree/main">English（默认）</a> | <a href="https://github.com/mapengsen/Agent-Center/blob/main/README.zh-CN.md">简体中文</a>

Agent Center 将 Codex / Claude / Gemini 使用额度、Codex 服务商切换与历史共用、GPU/CPU 监控、VS Code 联网状态、Clash/Mihomo 节点与订阅管理集中到状态栏，并通过 `code -r` 辅助打开 Codex 对话中的文件链接。支持本地工作区、Remote SSH、WSL 和开发容器。

**GitHub**: [github.com/mapengsen/Agent-Center](https://github.com/mapengsen/Agent-Center)

**Plugin**: [marketplace.visualstudio.com/items?itemName=pengsen.codex-claude-agent-status](https://marketplace.visualstudio.com/items?itemName=pengsen.codex-claude-agent-status)

## 全部功能

| 功能 | 可以做什么 |
| --- | --- |
| Codex 服务商管理与历史共用 | 选择官方 ChatGPT 登录或已配置的 `beeapi` 等 API，支持新增、修改 API Key 和删除自定义服务商。切换后全部已索引本地历史对所选服务商可见，切换前备份，失败恢复。 |
| Codex 使用额度 | 查看剩余或已使用百分比、短窗口与长窗口、重置时间，以及账户邮箱和套餐。 |
| Claude 使用额度 | 查看接口返回的 5 小时、7 天、Opus、Sonnet 额度窗口，以及订阅和重置时间。 |
| Gemini 使用额度 | 从已登录的 Antigravity CLI 读取 Gemini 模型的剩余额度和重置时间。 |
| 额度显示与刷新 | 为两个服务分别选择剩余/已使用模式，用彩色标记查看使用程度；支持点击刷新、定时刷新和失败重试。 |
| GPU/CPU 实时监控 | 悬停 GPU 展示原生浮动卡片，移开隐藏；读取当前工作区根目录的 `可用服务器.md`，点击服务器名称切换 CPU/GPU 状态，每 2 秒更新当前选中的机器，保留暂停、继续和单次刷新。 |
| 一键关闭所有通知 | 默认开启通知（`$(bell) 通知`）。点击切换为 `$(bell-slash) 通知已关`，自动隐藏所有 VS Code 通知弹窗（含报错、警告与提示），并自动记住选择，重启或新开窗口后保持关闭。 |
| Git 仓库扫描 | 在工作区中补齐扫描深度和跳过的目录。点击状态栏的“Git 扫描”可移除或恢复默认配置。 |
| 文件监视诊断 | 启动时验证工作区文件事件。未收到时低频复测，给大型工作区留出扫描时间。悬停可查看当前连接的相关报错。 |
| 远程 VS Code 堆内存 | 查看 V8 实际堆上限，在 Linux Remote SSH 窗口设置或恢复服务器的堆启动参数。 |
| 远程服务器网速 | 在 GPU 浮窗的 CPU 总占用右侧查看选中 Linux 服务器的实时下行和上行速度。 |
| VS Code 联网检测 | 从扩展宿主只访问 Google 公开网页；收到任意 HTTP 响应显示 `✅️`，无响应显示 `❌`。图标放在 Clash 地球图标前，启动时检测一次，之后默认每 **5 小时**一次，也可手动检测。 |
| Clash 当前节点与延迟 | 查看 Google 延迟、最终节点、完整选择链和路由模式。自动读取 Clash/Mihomo 控制器配置，识别 Linux/WSL 自定义安装目录；默认每 **5 分钟**测速一次。 |
| 一键切换 Clash 节点 | 在右下角悬浮卡片点击节点，或打开完整节点列表搜索选择；切换后校验选择并重新测速。 |
| 全部节点并行测速 | 手动一键测试当前 Clash 已加载的全部实际节点，最多 5 个并行；原悬浮卡片按延迟展示结果，支持取消，不切换当前节点。 |
| 测速并切换最佳节点 | 新测一轮后，切换至当前策略组可手动选择范围内 Google 延迟最低的成功节点；支持嵌套手动组，核验切换，失败尝试恢复原选择。 |
| 开启与关闭代理 | 在同一悬浮卡片调用原生 Clash 开关，核验控制器启动或停止；关闭后仍保留开启入口，订阅不会被删除。 |
| 更新当前订阅 | 重新下载当前订阅并校验、强制加载到运行中的 Clash，保留仍可用的手动节点选择；成功后立即重测 Google 联网、当前节点和全部已加载节点，不自动切换节点。失败恢复原配置，关闭时更新后仍保持关闭。 |
| DNS 使用订阅配置 | 优先下载最新订阅 DNS，失败时使用每 5 天更新的本机缓存；移除冲突覆写并核验，保留监听、IPv6、节点与规则。提供备份、恢复原覆写和独立网页验证。支持 Linux/WSL。 |
| 添加、切换、删除订阅 | 直接粘贴链接自动识别名称，可仅保存或立即切换，显示当前订阅，并可删除任意订阅。删除活动订阅时自动切换到下一个已启用订阅；无可用替代时停止 Clash。需要兼容的 clash-for-linux。 |
| 一键安装 Clash for Linux | 在右下角悬浮卡片或命令面板一键下载解压或克隆 [wnlen/clash-for-linux](https://github.com/wnlen/clash-for-linux)（优先多镜像拉取静态 `master.tar.gz` 避开 `git clone` 限流/限速，失败回退多镜像 `git clone`，并为 `install.sh` 注入增强镜像池）并在集成终端运行 `bash install.sh`，完成后自动刷新状态；Linux 未检测到 Clash 时显示 `Clash 未安装` 入口。 |
| Codex 文件链接补开 | 通过 `code -r` 补开支持的绝对路径链接，默认 **30 种格式**，包含图片、PDF、SVG、Markdown、CSV、TOML 和 Office，可自定义列表；覆盖打开失败与未修改文本标签页，保留未保存修改并防止重复重开。 |
| 远程环境、设置与诊断 | 在当前本地或远程扩展宿主运行，支持功能开关、凭据与代理配置，并查看额度、联网、Clash 和文件补开的诊断结果。 |

## 开始使用

1. 从 [VS Code 插件市场](https://marketplace.visualstudio.com/items?itemName=pengsen.codex-claude-agent-status)安装 **Agent Center**，重新加载窗口。Remote SSH、WSL 或容器窗口需要安装到相应工作区环境。
2. 查看额度时，在同一环境通过 `codex login` 或 `claude /login` 登录。插件读取该环境已有的 CLI 凭据；某个服务没有可用凭据时，会隐藏对应额度项。
3. Google 联网检测无需 Clash 或 API Key。节点显示与切换需要正在运行且控制器可访问的 Clash/Mihomo；订阅管理还需要兼容的 clash-for-linux。
4. 悬停额度项查看详情，点击额度项刷新。悬停或点击 Google/Clash 状态项，在右下角状态栏上方展开原生卡片，操作联网检测、节点和订阅。
5. 点击 **OpenAI 官方 / 服务商 ID** 状态项，或运行 **Agent Center: Switch Codex Provider**。切换功能需要当前扩展宿主安装 **Python 3.8+（含 sqlite3）**，切换后重新加载 VS Code 窗口生效。

| 自动任务 | 默认频率 | 手动入口 |
| --- | --- | --- |
| Codex 额度 | 启动时刷新，之后每 60 秒再刷新 3 次，再按 **2 分钟（120 秒）**间隔刷新；常规阶段失败每 30 秒重试，单轮最多 5 次。 | 点击对应额度项，或使用刷新命令。 |
| Claude 额度 | 启动时刷新，之后每 60 秒再刷新 3 次，再按 **15 分钟**间隔刷新；常规阶段失败每 30 秒重试，单轮最多 5 次。 | 点击对应额度项，或使用刷新命令。 |
| Gemini 额度 | 启动时刷新，之后每 **5 分钟**刷新。 | 点击 Gemini 额度，或运行 **Agent Center: Refresh Gemini Usage**。 |
| VS Code 扩展宿主 → Google | 启动时检测一次，之后每 **5 小时**一次；更新订阅成功后立即重测。 | 悬浮卡片中的“立即检测联网”。 |
| Clash 节点 → Google | 启动时测速，之后每 **5 分钟**一次；切换节点或订阅后也会测速，更新订阅成功后追加全部节点并行测速。 | 悬浮卡片中的“刷新测速”。 |
| 当前订阅 DNS 缓存 | 首次识别安装时缓存，之后每 **5 天**更新；VS Code 关闭期间不运行，重新连接后检查并补更。下载失败保留旧缓存，后台最多每小时重试一次。 | “DNS 使用订阅配置”始终先尝试下载最新值，失败再用缓存。 |
| GPU/CPU 监控 | 启动时采样，每轮读取结束 **2 秒**后再读取，不并发。隐藏卡片后继续后台监控，可手动暂停。 | 原生悬浮卡片中的暂停、继续及单次刷新链接。 |
| 文件监视诊断 | 启动约 **90 秒**后首次检查，未收到事件时逐步延长间隔，最多复测五次。 | 日志有匹配报错时，异常卡片提供“重新加载窗口”。 |

![Agent Center 状态栏预览](image.png)

上图展示额度状态项。联网与 Clash 合并显示的示例为 `✅️ 🌐 √ Google（1605 ms）`：最前面的图标表示扩展宿主检测结果，后面的延迟来自独立的 Clash 节点测速。

## Git 仓库扫描

打开或添加受信任的工作区文件夹时，Agent Center 默认在该目录的 `.vscode/settings.json` 中补齐以下两项。已有设置优先，包括多文件夹工作区的共享设置。

```json
{
  "git.repositoryScanMaxDepth": 3,
  "git.repositoryScanIgnoredFolders": ["node_modules", "outputs", "data", "analysis_results"]
}
```

点击右下角 **Git 扫描** 移除仍与上面相同的配置。插件会记住这个目录在当前工作区的选择，重新打开时仍保持移除。再点一次可补回缺失的配置。多文件夹工作区会先让你选择目录。

这些设置只控制 Git 自动查找仓库的范围。它们不会改动 `.gitignore` 或文件监视规则。关闭 `agentStatus.gitScan.enabled` 可停止自动写入并隐藏按钮，已有配置会保留。

## 一键关闭所有通知

默认开启通知，右下角状态栏显示 **通知**（`$(bell) 通知`）。点击该按钮（或运行 **Agent Center: 开启或关闭所有通知弹窗**）即可切换为 **通知已关**（`$(bell-slash) 通知已关`），自动拦截并隐藏所有 VS Code 通知弹窗（包括插件报错、警告和普通提示），不会影响模态确认框，也不会删除通知中心里的历史记录。

切换状态会自动写入全局设置 `agentStatus.notifications.muted` 并持久化记住：点击关闭后，后续重新加载、重启 VS Code 或连接其他远程窗口都会默认保持关闭，直到再次点击切回开启。悬停按钮还可一键查看通知列表或清空通知；关闭 `agentStatus.notifications.enabled` 可隐藏该状态栏按钮。

## 文件监视诊断

Agent Center 启动约 90 秒后，在每个工作区根目录创建临时文件，最多等待 5 秒，看 VS Code 能否收到创建事件。每轮结束后清理探针文件和事件订阅。对于未收到事件的目录，依次等待 30 秒、1 分钟、2 分钟、4 分钟和 8 分钟后复测。收到事件或用完复测次数后停止检查。根目录不可写时，诊断会显示该目录无法自检。

自检未收到事件时才查日志。远程窗口只查看最新扩展宿主连接记录之后、与受影响的工作区根目录匹配的报错。有匹配报错时，状态栏显示 **文件监视异常**，悬停可查看详情或 **重新加载窗口**。没有匹配报错时，复测期间显示 **等待文件监视**，复测结束后仍未收到事件则显示 **文件监视未确认**。**Agent Center: Show Diagnostics** 的 `fileWatcher` 字段列出自检结果。可通过 `agentStatus.fileWatcher.enabled` 关闭检测。

## 远程 VS Code 堆内存

在 Linux Remote SSH 窗口的命令面板运行 **Agent Center: 远程 VS Code 堆内存**。**查看运行状态** 会显示扩展宿主实测的 V8 堆上限、扩展宿主与 Server 的堆启动参数，以及 `/etc/environment` 中的已保存值。

在 **设置堆内存上限** 中输入 MiB，例如 `16384` 对应 16 GiB。确认后插件会在 `/etc` 备份原文件，再更新 `INSPECT`。此方式要求 SSH 启动环境读取 `/etc/environment`，且 Server 启动脚本支持 `INSPECT`。保存需要替换该文件及在 `/etc` 创建文件的权限。通过 SSH 重新启动远程 VS Code Server 后，再打开命令验证。**恢复原 INSPECT 配置** 只恢复插件修改前的 `INSPECT` 项，保留其他变量后来的编辑。

## GPU/CPU 实时监控

鼠标悬停右下角 **GPU**，在状态栏上方展示原生浮动卡片；移开图标及卡片后隐藏。上方显示 CPU 利用率，下方显示当前主机完整 `nvidia-smi` 原始表格。卡片独立于 Codex，不打开编辑器或侧栏标签，不改变当前布局。VS Code 更新卡片时可能闪烁、重置滚动位置；不打开终端或常驻 `watch` 进程。

功能启用且工作区受信任时自动开始采样，每轮读取结束 2 秒后再采样。原生状态栏 API 没有悬浮卡片的显示/隐藏事件，因此移开只隐藏卡片，后台继续监控；下次悬停立即展示最新结果。点 **暂停监控** 停止；**继续 / 重试** 或点击 GPU 恢复。**刷新一次** 在暂停时只读取一轮。卡片大小和隐藏行为由 VS Code 原生悬浮组件管理。

CPU 根据扩展宿主的操作系统 CPU 时间差计算，**100% = 一个逻辑核心满载**，所以 **1600% ≈ 16 个逻辑核心满载**，不一定是 16 个物理核心。同时显示逻辑核心总数和整机百分比，例如 64 个逻辑核心的机器上，1600% 相当于整机 25%。首次使用 250 毫秒的新采样区间，后续使用两次更新间的时间差。容器内的系统可见 CPU 计数可能覆盖宿主机，不一定等于容器的 CPU 配额。

暂停时取消当前读取，保留最后一次 CPU/GPU 结果。关闭功能或窗口、失去工作区信任时停止监控。单次 GPU 命令超时上限 30 秒；SSH 采样为 32 秒，包含 GPU 命令、CPU 读取与传输。超时、驱动/工具缺失或失败时暂停并显示原因，可重试。采样不会重叠执行。

本地窗口查询本机；Remote SSH、WSL、容器查询当前扩展宿主，需要在对应环境安装 Agent Center，并有可用 NVIDIA 驱动及 `nvidia-smi`，容器还需能访问 GPU。默认从 PATH 查找，Windows 还检查常见驱动目录。不在 PATH 时设置 `agentStatus.gpu.nvidiaSmiPath` 为可执行文件路径（支持 `~/`，不是整条 shell 命令）；`agentStatus.gpu.enabled` 可隐藏按钮并停止监控。仅在受信任工作区执行。表格只保存在内存和卡片，诊断的 `gpu` 字段提供状态和时间，不包含完整进程列表。

监控多台 Linux 服务器时，在当前工作区根目录放置 **可用服务器.md**，例如 `/zengxiangxiang/mps/DNAKit/可用服务器.md`，每行一台：

```text
40901：ssh root@gpu1.example -p 2201 密码：your-password
40902：ssh root@gpu2.example -p 2202 密码：your-password
h20*8：ssh -i ~/.ssh/id_rsa user@gpu3.example -p 22
```

浮窗顶部自动出现 **当前机器**、**40901**、**40902** 等可点击入口，勾号表示当前选择；服务器较多时自动按宽度分行排列，保持宽浮窗在右下角 **GPU** 正上方右对齐展开。列表载入后自动检查 SSH 登录，最多 2 台并行，失败条目直接显示为 **40901(不能连接)**；仍可点击重试，成功后去掉标注。点击服务器后，CPU 和 GPU 一起切换，关闭上一台用于采样的 SSH 连接，并每 2 秒读取选中机器；完整 CPU/GPU 数据只针对当前选择采样。点击 **当前机器** 返回当前扩展宿主；Remote SSH 中就是当前连接的远程机器。

文件创建、保存或删除时自动重读。点击服务器选择行中的 **重读服务器列表**，或运行 **Agent Center: Reload GPU Server List**，可重新读取文件并检查全部连接，即使文件内容未变也会重试。共享存储上的修改未触发自动通知时可直接点击，无需重新加载整个窗口。多根工作区采用当前编辑器所属文件夹，无法判断时使用第一个；删除正在监控的条目后返回当前机器。支持 `-p`、`-i` 和 `-l`，拒绝任意其他 SSH 参数及附加命令。远程采样读取服务器 PATH 中的 `nvidia-smi` 和 Linux `/proc/stat`；相对密钥路径基于工作区根目录，`~/`、SSH Agent 和默认密钥属于运行插件的扩展宿主。密码只从原文件读取并用于连接内存，不放进命令链接或诊断。首次连接记录 SSH 主机密钥指纹，之后校验，密钥变化时拒绝连接。含密码的服务器文件请妥善保存。

最低要求 **VS Code 1.106**。监控使用更宽的原生代码浮窗布局，保留 GPU 表格原有的列对齐，避免普通富文本区域过窄而截断列。可用空间仍受窗口大小和字体设置限制。采样输出经过 HTML 转义后作为纯文字展示，仅信任监控、服务器选择和设置命令，采样输出不写入持久存储。

## Codex 服务商切换与历史共用

点击独立的服务商状态项、Codex 额度悬浮卡片中的“切换服务商”，或运行 **Agent Center: Switch Codex Provider**。没有可用额度凭据时，独立切换入口仍可使用。

- **OpenAI 官方（ChatGPT 登录）**：选择内置 `openai` 和 ChatGPT 认证，保留已有登录文件；尚未登录时，在 Codex 中完成登录。移除用户配置中的自定义 OpenAI / ChatGPT 地址覆盖；扩展宿主存在自定义 `OPENAI_BASE_URL` 时，需要先清除该环境变量。
- **已配置的 API（例如 beeapi）**：自动从当前环境 `config.toml` 的 `[model_providers.*]` 中读取，直接在菜单点击服务商 ID 即可，无需输入任何内容。菜单同时显示配置中的名称并标记当前服务商，重新打开时会读取最新配置；列表只展示 ID 和名称，地址与密钥直接复用。
- **输入其他 API ID…**：保留为备用入口。例如 `model_provider = "beeapi"`，这里只填 `beeapi`，不是模型或显示名称。已有配置直接使用；如果该 ID 尚未配置，会提示填写兼容 Responses API 的 Base URL 和隐藏输入的 API Key，并保存到当前环境的 `config.toml`。密钥不写入 VS Code 设置或诊断日志。要求 ChatGPT 认证的自定义配置需要先改为 API 认证。
- **修改 API Key…** 可选择服务商并通过隐藏输入框保存新 Key。原来通过 `env_key` 取值的服务商会改为从 `config.toml` 直接读取 Key。通过 OAuth 或外部认证命令登录的服务商，在原凭据来源更新。
- **删除自定义服务商…** 确认后备份并移除指定配置。删除当前服务商会切换到 OpenAI 官方并迁移本地聊天索引，重新加载窗口后生效。

仅修改配置时，最近五次成功操作的备份位于 `CODEX_HOME/agent-center/provider-config-backups/`。

**每次明确切换后，当前 `CODEX_HOME` 中全部已索引本地聊天都会共用给所选服务商，再切换仍可使用同一套历史。** 保留聊天正文、JSONL 文件、分页偏移、标题、排序、归档状态和登录文件；归档记录仍在归档列表，工作区和会话类型筛选继续生效。重新加载后，继续聊天使用所选服务商，并受其支持的模型和功能限制。此功能作用于当前环境的本地历史。额度项仍显示已保存 ChatGPT 账户的额度，自定义 API 的余额由其服务商提供。

备份位于 `CODEX_HOME/agent-center/provider-backups/`，默认 `~/.codex/agent-center/provider-backups/`。保留最近 **5 次成功切换的备份**，失败备份保留用于恢复。SQLite 备份包含 WAL 数据；跨窗口锁、配置变更校验和失败恢复保护现有记录。处理只修改历史索引的服务商标记，**不会重写 JSONL 聊天文件**。请先停止正在进行的 Codex 回复，成功后点击 **重新加载窗口** 生效。

当前扩展宿主需要 Python 3.8+ 和标准库 `sqlite3`；默认寻找 `python3`、`python`、Windows `py -3`，也可设置 `agentStatus.codexProvider.pythonPath`。POSIX 配置与备份使用私有权限，Windows 沿用 Codex 目录的访问控制。索引不兼容、已有聊天但缺少历史数据库、启用了配置 profile 或 TOML 格式错误时，会提示修复并停止切换。组织托管配置或自定义 Codex 启动参数中的服务商覆盖仍可能限制实际配置。

## Codex 与 Claude 使用额度

状态栏采用 `5% left | 10-17 11:24` 或 `5% used | 10-17 11:24` 的紧凑格式，两个服务可分别选择剩余或已使用模式。悬停显示百分比与额度窗口的含义、账户或会话、套餐、重置时间、最后更新和操作入口。彩色 Emoji 根据已使用比例从绿、黄、橙变为红。这里的额度是时间窗口中的百分比，不是绝对 Token 数或请求次数。

Codex 优先显示短窗口，短窗口不可用时显示长窗口；Claude 优先显示 5 小时窗口，悬停中显示接口提供的其他 7 天、Opus 和 Sonnet 窗口。重置时间使用插件运行环境的时区，远程服务器与本机时区不同时可能显示不同时间。手动额度刷新显示动画，后台刷新保留当前状态。

Codex 默认读取 `CODEX_HOME/auth.json` 或 `~/.codex/auth.json`，Claude 默认读取 `CLAUDE_CONFIG_DIR/.credentials.json` 或 `~/.claude/.credentials.json`。可用 `agentStatus.codex.credentialsPath`、`agentStatus.claude.credentialsPath` 覆盖路径；各服务还有 `enabled`、`usageDisplayMode`、`usageUpdateIntervalSeconds` 和可选的 HTTP/HTTPS `proxyUrl` 设置。额度功能使用已有登录会话请求服务的额度接口；Google 联网检测独立运行，无需登录。

## Gemini 使用额度

在运行 Agent Center 的同一环境安装 Antigravity CLI 1.5.22 或更新版本，并用 Google 账号登录。先运行 `agy usage` 确认账号有可查询的模型额度，插件会沿用 CLI 登录，通过 `agy usage --json` 查询。使用 Remote SSH、WSL 或开发容器时，在对应扩展宿主安装并登录 CLI。 [Antigravity 官方文档](https://antigravity.google/docs/cli/commands/usage/)

状态栏优先显示 Gemini 的 5 小时剩余额度。悬停可查看 CLI 返回的各窗口和重置时间。默认每 5 分钟自动刷新，也可点击状态项或运行 **Agent Center: Refresh Gemini Usage**。通过 API Key 使用 Gemini 时，可以在 [Google AI Studio](https://aistudio.google.com/) 查看 Key 用量。

## 远程服务器网速

悬停 **GPU**，在 **CPU 总占用** 右侧查看 `↓ 2.4 MiB/s  ↑ 350 B/s`。当选中 **当前机器** 时，Remote SSH、WSL 和 Linux 容器窗口读取扩展宿主的网速。点击列表中的服务器时，读数随之切换。首次读取用于建立基准，第二次采样后显示网速。采样沿用 GPU 监控的 2 秒间隔，统计网卡上所有进程的收发流量。

默认按路由选择网卡，优先使用 IPv4 默认路由，也可通过 `agentStatus.networkSpeed.interface` 指定网卡，例如 `eth0`。将 `agentStatus.networkSpeed.enabled` 设为 `false` 可隐藏网速并停止网卡采样。**Agent Center: Show Diagnostics** 的 `networkSpeed` 字段显示采样网卡和最近读数。

## Google 网页联网检测

从当前 VS Code 扩展宿主访问 `https://www.google.com/`，在原有 Clash 测速状态项的地球图标前只显示一个联网图标，例如 `✅️ 🌐 √ Google（1605 ms）`：

- `✅️`：收到任意 HTTP 响应，包括 200、跳转、403、429 或 5xx。
- `❌`：未收到 HTTP 响应，包括超时、DNS、连接或证书错误。

启动后立即检测，之后默认每 5 小时检测一次。悬停或点击同一状态项，展开右下角原生卡片，可查看 HTTP 状态、耗时、检测位置和时间，并“立即检测联网”；也可运行 **Agent Center: Test Google Website Connectivity**。不再创建独立的 ChatGPT 状态项，没有 Clash 时只显示联网图标。检测期间保留上次图标，首次收到结果前不显示图标。

新增联网检测只访问 Google 公开网页，不访问 ChatGPT、Claude、额度或聊天 API，不读取登录凭据，无需 API Key。收到响应头后立即停止，不下载页面，不跟随任何跳转。`✅️` 只表示收到 HTTP 响应，不保证页面功能可用。它与通过 Clash 核心进行的节点测速独立，两者可能有不同结果。原有 Codex/Claude 额度功能保留各自的请求和开关。

请求使用 VS Code 扩展宿主提供的 Node HTTP(S) 传输及其代理、证书支持，沿用当前生效的 `http.proxy`、`http.proxySupport` 和环境代理处理。在 Remote SSH / WSL / 容器窗口中检测远程扩展宿主，在普通窗口中检测本机。终端后来设置的环境变量不一定传给已运行的扩展宿主；结果代表 Agent Center 的网页请求，其他扩展以各自实际请求为准。

可通过 `agentStatus.network.enabled` 关闭，`testTimeoutMs` 设置总超时（默认 15000 毫秒），`updateIntervalSeconds` 设置检测间隔（默认 18000 秒，即 5 小时；Clash 节点测速仍默认每 5 分钟一次）。只在受信任工作区检测；关闭功能或卸载时会取消未完成的请求。**Agent Center: Show Diagnostics** 的 `network` 字段提供最近结果，不记录代理密码。

## Clash 节点与 Google 延迟

将 Agent Center 安装到 Remote SSH 的远程环境并重新加载窗口。Linux/WSL 上优先从正在运行的 Clash/Mihomo 进程读取 `-f` 配置路径或 `-d` 数据目录，支持自定义安装位置。也会读取环境变量、PATH 中的 Clash 命令入口及 shell 中登记的 clashctl 路径，最后查找 ~/clash-for-linux/runtime/config.yaml、~/.config/mihomo/config.yaml 等常见位置。自动读取控制器地址和密钥，无需逐台填写安装路径。

- 状态栏显示 **√ Google（3349 ms）**；无法访问、超时或无有效延迟时显示 **× 超时**。
- 悬停显示当前最终节点、完整选择链和路由模式；规则模式显示所选策略组，其他规则可能使用其他组。
- 点击状态栏立即展开右下角状态项上方的原生悬浮卡片，与鼠标悬停时显示相同的节点、测速、订阅和操作入口。点击卡片中的节点可切换，点击“全部节点”可搜索完整列表。切换后校验结果并自动重新测速。
- 使用与 clashtest 一致的 Google 测试地址 https://www.gstatic.com/generate_204，默认超时 8 秒。显示的是连接延迟（ms），不是下载带宽。
- 默认每 5 分钟（300 秒）自动刷新并测速；手动刷新及切换节点或订阅后立即测速。未发现 Clash 时仅显示已启用的独立联网图标；控制器故障显示“Clash 未连接”，可在悬停中重试。

### 全部节点并行测速

在原来的右下角悬浮卡片点击 **全部节点测速**，或运行 **Agent Center: Test All Clash Nodes**。使用与当前节点测速相同的 Google 地址和超时，调用每个节点的延迟接口，最多同时测试 **5 个**，其余排队；包括当前 Clash 已加载的 proxy-provider 节点，跳过策略组、DIRECT、REJECT 等内置类型。不会下载或轮换其他已保存的订阅，不会发送节点切换命令。自动策略组仍按内核自身策略运行。

结果在同一个悬浮卡片中逐项更新，显示 **√ Google（3349 ms）** 或 **× 超时**，完成后按成功节点延迟排序，失败项排在后面；完整节点选择列表也显示本轮已测延迟。可从进度通知、悬浮卡片的 **取消测速** 或 **Agent Center: Cancel Clash Node Tests** 取消，停止等待请求和后续排队，保留已完成结果。结果只保存在内存并标注本轮时间；更新配置、切换订阅或节点列表变化后清除。原来每 5 分钟的自动任务仍只测当前选择，不会自动进行全量测速。延迟不代表下载带宽或所有网站均可访问。

通常将 configPath、installDirectory、controller 和 secret 留空即可。存在多个 Clash 实例、进程信息不可读或控制器位于另一环境时，可在**远程设置**用 agentStatus.clash.configPath 明确选择配置；已有手动设置优先于自动发现。仅填写 installDirectory 时，优先尝试其 `runtime/hosts/<当前主机名>/config.yaml`，再读取 `runtime/config.yaml`。group 留空时根据配置顺序选择手动策略组，全局模式读取 GLOBAL，直连模式读取 DIRECT。多个策略组时可指定 group。testTimeoutMs 和 updateIntervalSeconds 控制测速时限和刷新频率，enabled 可关闭此功能。

发现过程只读取当前扩展宿主的进程参数和命令入口，不执行 shell 启动脚本，不搜索整个磁盘，也不修改 Clash 服务或写回安装路径。服务重启或位置变化后，下次刷新重新识别；订阅目录从发现的运行配置推导。多个实例默认按进程 ID 顺序选择首个可读取的配置，可用手动设置指定目标。

控制器请求在扩展宿主执行，远程窗口的 127.0.0.1 指远程主机。自动识别的 0.0.0.0 监听地址转换为回环地址。节点切换通过 API 完成，控制器自行决定是否保存选择。诊断包含节点和错误，不输出密钥。

命令面板：**Agent Center: Refresh Clash Node Speed**、**Agent Center: Choose Clash Node**、**Agent Center: Show Diagnostics**（查看 clash 字段）。

### 测速并切换最佳节点

点击原悬浮卡片的 **测速并切换最佳节点**，或运行 **Agent Center: Test and Select Best Clash Node**。每次重新执行最多 5 个并行的全量延迟测试，再从**当前策略组通过手动 Selector 选择链可到达**的成功节点中选出 Google 延迟最低者；延迟相同时优先当前最终节点。“最佳”只表示本轮 Google 延迟，不代表带宽或所有网站的可用性。

嵌套手动组先调整内层再调整外层，并核验最终选择链；已经是最佳手动选择时不重复切换。全部候选失败或测速阶段取消时保持原选择。切换前检查模式、相关策略组和手动选择是否变化；失败时尝试恢复本次已修改的选择，不覆盖检测到的其他客户端后续选择，并明确报告恢复结果。结果和切换说明显示在同一个悬浮卡片，更新状态栏当前节点与延迟。

该操作不改路由模式、订阅、规则、DNS 或配置文件。直连模式及当前组只支持自动选择时会提示先选择可手动切换的策略组，不强制固定自动组。保留原来的 **全部节点测速** 按钮，它仍然只测试、不切换。五分钟自动任务仍只测当前节点，不自动选最佳节点。

### 添加、切换与删除订阅（clash-for-linux）

在状态栏悬停菜单点击“添加订阅”“切换订阅”或“删除订阅”。也可在命令面板执行 **Agent Center: Add Clash Subscription**、**Agent Center: Choose Clash Subscription** 或 **Agent Center: Remove Clash Subscription**。

- 切换列表优先显示订阅服务提供的名称（响应头 `profile-title` 或下载文件名），无法读取时显示来源域名。下方同时显示原订阅标识和来源域名，以便区分同名订阅。打开订阅列表或添加链接时读取名称，收到响应头后停止读取，不应用配置；名称在内存缓存一小时，失败缓存五分钟，日常测速复用缓存。
- 添加时只需粘贴 HTTP/HTTPS Clash YAML 链接，自动识别订阅名称；读取不到时使用来源域名。名称自动处理不兼容字符，重名时追加 `-2` 等后缀，再选择“保存订阅，保留当前连接”或“保存并立即切换”。仅保存时不会下载或替换当前配置。
- 切换会调用远程 clash-for-linux 的原生 `use` 命令，下载、生成配置并按其服务管理方式重启 Clash；期间代理连接可能短暂中断。失败时尝试恢复原订阅和手动节点选择，并明确报告恢复结果。
- 所有订阅（包括 `default`）均可确认删除。删除当前订阅时，先按列表顺序切换到下一个已启用的订阅，末尾回到开头；切换失败时保留原订阅。删除非当前订阅时保留当前连接。没有已启用的备用订阅时，先停止 Clash，再删除；删除最后一个订阅后列表清空，重新添加并切换订阅可再次启动。插件通过安装中的配置写入器和 `yq` 管理存储，适配原生脚本的 `default` 限制，无需修改 clash-for-linux 源码。
- 链接输入框隐藏内容；订阅保存在原生运行目录的 `subscriptions.yaml` 中，不写入插件源码、VS Code 设置或插件日志。插件通过标准输入将链接交给原生订阅写入器；后续下载由 clash-for-linux 管理。订阅持久保存；请保护服务器中的订阅文件。
- 需要在 Linux/WSL 的扩展宿主安装兼容的 clash-for-linux（包含 `scripts/core/clashctl.sh`、`common.sh`、`config.sh`、`runtime/bin/yq` 和订阅文件）。自动从 `runtime/config.yaml` 或集群的 `runtime/hosts/<主机名>/config.yaml` 推断安装目录，订阅读取、锁和失败恢复均使用对应运行目录；执行原生命令前核对目录，拒绝操作其他主机的运行目录。自动发现不可用时，可用 `agentStatus.clash.installDirectory` 指定安装根目录。只有 Clash 控制器 API 的安装不支持此订阅管理功能。

悬停会显示当前订阅的已缓存名称（或来源域名）和原标识，选择节点与切换订阅使用独立入口。

### 开启代理、关闭代理与更新当前订阅

在同一右下角悬浮卡片点击“开启代理”“关闭代理”“更新当前订阅”，或运行下方对应命令。

- 开启和关闭调用 [wnlen/clash-for-linux](https://github.com/wnlen/clash-for-linux) 的原生 `clash on` / `clash off`，并核验控制器状态；关闭后显示“Clash 已关闭”，仍可点击开启。
- 更新调用 `clash sub update`，使用已保存的当前链接，不添加新订阅、不切换到其他来源。“刷新测速”仍只测速，不下载订阅。
- 更新成功后立即清除旧测速结果，重新读取当前节点与订阅状态，对新加载的全部实际节点进行最多 5 个并行的测速；同时重新检测 VS Code 扩展宿主的 Google 联网状态。尚未完成的旧联网请求会取消并重新发起，更新时间随新结果更新，不等待五分钟或五小时定时任务。这里只测速，不自动切换最佳节点；全部节点结果仍显示在原悬浮卡片。
- 更新时代理已关闭，则保持关闭，只重测联网状态，不为测速启动代理。订阅更新失败时不启动这轮全量检测；订阅更新成功但后续联网/测速失败会单独报告，不撤销已成功的订阅更新。原有定时检测间隔和功能开关继续生效。
- 运行中更新会强制加载生成的配置，再核对实际节点与策略组，保留更新后仍存在的手动节点选择。失败会尝试恢复原配置、订阅和运行状态，并明确提示恢复结果。代理关闭时更新后仍保持关闭。
- 支持普通目录和按主机隔离的运行目录。旧版 `scripts/cmd/clashctl.sh` 安装也支持这三个操作，使用其原生 `clashon` / `clashoff` / `clashsub update`；旧版关闭后仍能从 Shell 注册入口重新识别配置。
- 开关在当前扩展宿主所在的 Linux/WSL 环境执行。原生脚本管理服务和持久代理状态；已有终端及已启动的 VS Code 进程环境变量不会被子进程直接改写，必要时重新打开终端或重新连接远程窗口。前方 Google 联网图标继续按其独立检测周期更新。

### 一键安装 Clash for Linux

在 Linux / WSL 远程窗口中，当尚未检测到 Clash 时，状态栏会显示轻量的 **Clash 未安装**，悬停卡片可直接点击 **一键安装 Clash for Linux**；已安装 Clash 时的悬浮卡片及命令面板（**Agent Center: Install Clash for Linux**）同样提供此入口。

- 默认安装目录为 `~/clash-for-linux`（回车即可确认），也可自定义其他 Linux 原生路径；WSL 环境会自动拦截 `/mnt/<盘符>` Windows 挂载目录。
- 默认优先按顺序轮询内置镜像（`gh-proxy.org` → `hk.gh-proxy.com` → `gh-proxy.com` → `ghproxy.net` → `ghfast.top` → GitHub 原地址）下载并解压 `master.tar.gz` 静态源码包（避开共享镜像 `git-upload-pack` 403/429 限流与极低速），全部失败时自动回退多镜像 `git clone --branch master --depth 1`；同时自动启用单次超时、低速中断、失败目录清理，并向 `install.sh` 注入增强 `CLASH_GH_PROXY_POOL` 镜像池以加速 Mihomo / `yq` / GeoIP 下载。也可在 `agentStatus.clash.installRepoUrl` 中指定优先使用的自定义 `.tar.gz` 或 `.git` 地址。
- 目标目录已有 `install.sh` 时，确认后会跳过克隆直接重新运行 `bash install.sh`，保留现有配置与订阅；遇到非空无关目录会拒绝覆盖。
- 安装在 VS Code 集成终端中执行，可直接看到下载进度并在提示时输入订阅链接（直接回车可稍后通过“添加订阅”配置）。安装成功退出后，插件会自动刷新 Clash 与 Google 联网状态。

## 打开 Codex 对话中的文件

更新 Agent Center 并重新加载 VS Code 窗口后，直接点击 Codex 对话中原有的文件绝对路径链接。如果 Codex 记录了受支持的打开失败日志，Agent Center 会执行 `code -r` 打开该路径。无需专用链接，也无需修改 Codex。默认支持以下 30 种扩展名：

| 类别 | 扩展名 |
| --- | --- |
| 图片、PDF | `.png`、`.jpg`、`.jpeg`、`.gif`、`.webp`、`.bmp`、`.ico`、`.pdf`、`.svg` |
| Markdown、文档 | `.md`、`.markdown`、`.mdx`、`.rst` |
| 表格数据 | `.csv`、`.tsv` |
| 网页 | `.html`、`.htm` |
| Notebook | `.ipynb` |
| 科研文档 | `.tex`、`.bib` |
| 配置与日志 | `.log`、`.json`、`.jsonl`、`.yaml`、`.yml`、`.toml`、`.xml` |
| Office 文档 | `.docx`、`.xlsx`、`.pptx` |

打开效果与手动执行 `code -r` 一致，由默认编辑器决定。PDF、Office 预览需要相应的查看器扩展；Markdown、CSV 和 HTML 不会被强制切换为渲染预览、表格或浏览器。

支持的文件也可能被 Codex 成功打开为纯文本，因此没有失败日志。Agent Center 会检测这种活动文本标签页，先关闭该文件未修改的文本标签页，再执行 `code -r`。这样 CLI 可以选择默认编辑器，而不是继续复用文本标签页。已有的预览、Notebook、差异对比及未保存修改会保留。监听启动时也会检查当前活动文本标签页。

VS Code 没有提供文本标签页的打开来源，因此这项检测适用于所有来源，不限 Codex。需要保留原有文本标签页时，可关闭 `agentStatus.codexImageLinks.reopenTextDocuments`，或从扩展名列表中移除特定格式。如果默认编辑器仍返回文本标签页，监听器会保留它供正常编辑，并防止重复重开，包括 CLI 启动较慢的情况。

Agent Center 在后台启动当前 VS Code 安装自带的命令行工具，将路径作为独立参数传入，不会向你的终端输入命令。远程会话沿用当前扩展宿主的 CLI 连接。Windows 上直接运行 `code.cmd` 对应的 CLI 入口，保留路径中的空格、中文和特殊字符。执行失败可在 Show Diagnostics 中查看。

使用 Remote SSH、WSL 或开发容器时，将 Agent Center 安装到 Codex 处理该文件的工作区环境中。两个扩展必须位于同一窗口、同一扩展宿主；此功能不会将远程路径转换为 Windows 本地路径。如果安装过单独的实验扩展 **Codex Image Opener**，请先禁用或卸载它，以免重复处理。

失败日志补开根据 Codex `26.917.62051` 中检查到的格式实现，并非 Codex 公开的点击事件接口；Codex 后续更改日志格式时可能需要适配。文本标签页补开独立使用 VS Code 编辑器事件，不依赖失败日志。网页 URL 和虚拟文档不处理。自动测试使用模拟 VS Code API 验证两条补开流程，并覆盖 CLI 定位和真实子进程的路径参数传递；远程 VS Code 会话中的真实点击尚未验证。

Agent Center 只读取当前窗口原有 `Codex.log` 的新增内容，启动时跳过历史记录，仅在窗口获得焦点且工作区受信任时打开文件。它不会复制、移动或写入该日志。补开诊断只在内存中保留最近 40 条，原始日志仍由 VS Code 管理。

- `agentStatus.codexImageLinks.enabled`：启用或关闭自动补开，默认 `true`。
- `agentStatus.codexImageLinks.extensions`：替换默认扩展名列表，同时控制日志与文本标签页两条补开流程。不区分大小写，可省略开头的点，归一化后去重；空列表表示不处理任何格式。
- `agentStatus.codexImageLinks.reopenTextDocuments`：补开配置列表内、任何来源的未修改文本标签页，默认 `true`；需要保留原有文本标签页时可关闭。
- **Agent Center: Show Diagnostics**：查看 `codexImageLinks.status`、`extensions`、`textEditorRecovery`、日志路径和最近结果；每条结果标明 `codex-log` 或 `text-editor` 来源。`watching` 表示已找到日志；`waiting for Codex.log` 表示预期位置尚未出现日志。等待日志时，编辑器事件补开仍可运行。
- **Agent Center: Restart Codex File Link Listener**：排查问题后重启监听，然后重新点击文件链接。
- `agentStatus.codexImageLinks.logFile`：高级设置，手动指定当前窗口、当前扩展宿主中的 `Codex.log` 绝对路径；留空自动定位。它指定读取来源，不会在该路径创建新日志。

## DNS 使用订阅配置（Linux/WSL）

在右下角原有 Clash 悬浮卡片点击 **DNS 使用订阅配置**，或运行 **Agent Center: Use Subscription DNS**。功能需要手动启用，只处理检测到的 clash-for-linux 安装；兼容新版运行目录、按主机隔离目录和旧版 `resources/mixin.yaml`。

点击时先下载当前订阅并提取 DNS 策略（总超时 15 秒）；下载失败、响应无效或没有可用 DNS 时，改用该订阅的本机缓存，提示缓存时间。即使超过 5 天，离线时仍可使用旧的有效缓存；首次安装尚未成功缓存且无法下载时，明确提示并保持原配置。

后台首次识别 clash-for-linux 时缓存当前订阅 DNS，此后每 5 天更新；在状态刷新时检查是否到期，VS Code 未运行期间不执行，重新连接后补更。失败保留旧缓存并限制为最多每小时重试一次。**后台只更新缓存，不应用 DNS、不更新节点、不启动或重启代理**；正常“更新当前订阅”成功后也会缓存下载到的 DNS。

缓存保存在当前 Linux/WSL 主机运行目录的 `.agent-center-dns-cache/<订阅标识哈希>.json`，Remote SSH 时在远程主机磁盘，不是 Windows 本地。不同主机运行目录、订阅标识、类型和地址分别隔离，改地址后不复用旧地址缓存。只保存 DNS 解析策略及下载时间，不保存节点、订阅链接或控制器密钥；目录权限 700，文件权限 600。关闭 Clash 功能、失去工作区信任或关闭扩展时取消后台下载。

操作前将当前配置、订阅状态和 Mixin 备份到当前运行目录的 `.agent-center-backups/<时间>-dns-<编号>/`，再移除本地解析服务器、DNS 分流、fallback、fake-IP 等解析策略覆写。DNS 的 `enable`、`listen`、`ipv6` 保留本机设置，代理端口、控制器凭据、TUN、节点和规则保留。共享的 Mixin 回退文件会复制到当前主机的运行目录处理，不直接修改共享文件。将已下载或已缓存的 DNS 策略写入当前运行配置及已有订阅来源文件，对比策略后强制加载到运行内核。此操作不依赖原生订阅更新下载整份配置，断网时也可恢复 DNS；不切换订阅或回退节点。核验或加载失败时恢复原文件和运行状态。

修改后的 Mixin 会在原生订阅更新、切换时继续生效。启用记录存在时，插件的启动/更新操作还会清除重新出现的解析覆写并核验结果。重装、手动恢复文件或更换配置生成流程后，可能需要重新应用。**恢复原 DNS 覆写** / **Agent Center: Restore Clash DNS Overrides** 只恢复备份中的解析策略，保留后续对其他设置及本机 DNS 监听、开关和 IPv6 的修改。下载、生成、核验或加载失败时，尝试恢复原文件、节点和开关状态；原来关闭的代理保持关闭。备份包含配置密钥，使用私有目录和文件权限。

运行中的内核重新加载后，插件会尝试清理其 DNS 缓存（接口支持时），再使用 `curl` 经过本机 HTTP 或 SOCKS 代理下载 Google 公开网页，限时 15 秒，要求成功状态码且下载内容非空。网页检查失败会单独报告：已经核验的 DNS 策略仍保留，节点和路由等其他问题仍需排查。这个结果不会改变现有绿色测速或扩展宿主联网图标的含义。缺少 curl、没有本机代理端口、代理需要认证或代理已关闭时，会明确标记未检测。不会使用 ChatGPT 登录或 API Key。诊断结果包含备份位置和最近网页检查结果。

## 全部命令

按 `Ctrl+Shift+P` / `Cmd+Shift+P` 打开命令面板，搜索 **Agent Center**。插件提供的全部命令如下：

| 命令 | 用途 |
| --- | --- |
| Agent Center: 添加或移除 Git 仓库扫描配置 | 切换当前文件夹的 Git 扫描默认配置。 |
| Agent Center: Start NVIDIA GPU Monitor | 显示原生 GPU/CPU 悬浮卡片并开始/继续监控。 |
| Agent Center: Pause NVIDIA GPU Monitor | 暂停并保留最后一帧。 |
| Agent Center: Refresh NVIDIA GPU Once | 读取一轮，暂停时不会自动恢复持续监控。 |
| Agent Center: Reload GPU Server List | 重新读取当前工作区根目录的 `可用服务器.md`。 |
| Agent Center: Switch Codex Provider | 选择官方 ChatGPT 或输入 API 服务商 ID，将全部已索引本地历史共用给所选服务商。 |
| Agent Center: Refresh Codex Usage | 立即刷新当前环境的 Codex 额度。 |
| Agent Center: Choose Codex Usage Display | 选择 Codex 显示剩余或已使用百分比。 |
| Agent Center: Refresh Claude Usage | 立即刷新当前环境的 Claude 额度。 |
| Agent Center: Refresh Gemini Usage | 通过 Antigravity CLI 立即刷新当前环境的 Gemini 额度。 |
| Agent Center: Choose Claude Usage Display | 选择 Claude 显示剩余或已使用百分比。 |
| Agent Center: Test Google Website Connectivity | 立即运行扩展宿主的 Google 联网检测。 |
| Agent Center: Refresh Clash Node Speed | 刷新 Clash 状态并检测当前选择节点的 Google 延迟。 |
| Agent Center: Test All Clash Nodes | 手动并行测试当前已加载全部实际节点，在原悬浮卡片显示结果。 |
| Agent Center: Test and Select Best Clash Node | 新测速后切换当前策略组可手动到达的最低延迟成功节点，并核验或恢复。 |
| Agent Center: Cancel Clash Node Tests | 取消本轮全部节点测速，保留已完成结果。 |
| Agent Center: Start Clash Proxy | 开启当前环境的 Clash 代理并核验配置加载。 |
| Agent Center: Stop Clash Proxy | 关闭 Clash 代理并确认控制器停止，保留订阅。 |
| Agent Center: Update Current Clash Subscription | 更新当前订阅并保留原开关状态；成功后立即刷新联网、当前节点与全部节点测速，失败恢复。 |
| Agent Center: Use Subscription DNS | 优先下载最新 DNS，失败使用本机缓存，持久应用并核验，报告经 Clash 的网页访问检查。 |
| Agent Center: Restore Clash DNS Overrides | 恢复备份中的 DNS 覆写，保留后续其他修改和代理开关状态。 |
| Agent Center: Choose Clash Node | 搜索并切换手动策略组中的节点。 |
| Agent Center: Add Clash Subscription | 粘贴链接识别名称，再选择保存或立即切换。 |
| Agent Center: Choose Clash Subscription | 选择并应用已保存订阅。 |
| Agent Center: Remove Clash Subscription | 确认删除订阅，必要时自动切换或停止 Clash。 |
| Agent Center: Install Clash for Linux | 在 Linux/WSL 集成终端一键克隆 `wnlen/clash-for-linux` 并运行 `bash install.sh`，完成后自动刷新状态。 |
| Agent Center: Restart Codex File Link Listener | 重启日志定位与文本标签页补开监听。 |
| Agent Center: Show Diagnostics | 在 Agent Center 输出面板查看全部功能的诊断结果。 |
| Agent Center: 远程 VS Code 堆内存 | 查看实际堆上限、设置上限或恢复原 `INSPECT` 项。 |
| Agent Center: Open Settings | 打开插件设置。 |

## 功能设置与诊断

在设置中搜索 **Agent Center**，或运行 **Agent Center: Open Settings**。各项功能均默认启用，可独立关闭：

| 设置分组 | 启用/关闭 | 其他选项 |
| --- | --- | --- |
| GPU/CPU 监控 | `agentStatus.gpu.enabled` | `nvidiaSmiPath` |
| Git 仓库扫描 | `agentStatus.gitScan.enabled` | — |
| 文件监视诊断 | `agentStatus.fileWatcher.enabled` | — |
| Codex 服务商切换 | `agentStatus.codexProvider.enabled` | `pythonPath` |
| Codex 额度 | `agentStatus.codex.enabled` | `credentialsPath`、`usageDisplayMode`、`usageUpdateIntervalSeconds`、`proxyUrl` |
| Claude 额度 | `agentStatus.claude.enabled` | `credentialsPath`、`usageDisplayMode`、`usageUpdateIntervalSeconds`、`proxyUrl` |
| 扩展宿主 Google 联网检测 | `agentStatus.network.enabled` | `testTimeoutMs`、`updateIntervalSeconds` |
| 远程服务器网速 | `agentStatus.networkSpeed.enabled` | `interface` |
| Gemini 额度 | `agentStatus.gemini.enabled` | `cliPath`、`usageUpdateIntervalSeconds` |
| Clash 节点与订阅 | `agentStatus.clash.enabled` | `configPath`、`controller`、`secret`、`installDirectory`、`installRepoUrl`、`group`、`testTimeoutMs`、`updateIntervalSeconds` |
| Codex 文件链接补开 | `agentStatus.codexImageLinks.enabled` | `extensions`、`reopenTextDocuments`、`logFile` |

最后一列的选项使用本行对应的设置前缀，例如 `agentStatus.network.updateIntervalSeconds`。Remote SSH、WSL 和容器中使用对应远程环境的设置与文件路径。未显式填写 Agent Center 额度设置时，会兼容读取已有的 Notifyer 旧版额度设置。

**Agent Center: Show Diagnostics** 会在输出面板显示 `codex`、`codexProvider`、`claude`、`network`、`clash` 和 `codexImageLinks`，用于查看当前服务商、处理的历史数量、备份位置及已有监控结果。输出不包含访问令牌、API Key、代理密码、控制器密钥或完整私密订阅链接。服务商切换、文件补开、联网检测和 Clash 操作需要受信任工作区。

## 完整源码、构建与下载

仓库包含 `src/` 全部 TypeScript 源码、`src/test/` 自动测试、`resources/` 运行资源、`scripts/` 手工验证工具，以及依赖锁文件。[GitHub Releases](https://github.com/mapengsen/Agent-Center/releases/latest) 提供可安装的 VSIX 和 **源码＋运行文件完整 ZIP**；完整 ZIP 还包含编译后的 `out/`、生产依赖 `node_modules/`、VSIX 和源码清单。生成文件随 Release 提供，开发依赖可从锁文件安装。

从全新克隆构建，使用 Node.js 20+ 和 npm：

```sh
git clone https://github.com/mapengsen/Agent-Center.git
cd Agent-Center
npm ci
npm run test:unit
npm run package
```

打包生成 `codex-claude-agent-status-<版本>.vsix`。如需完整 ZIP，在提交工作区后，用 Python 3.8+ 运行 `python scripts/build-full-bundle.py`。可选实机测试和完整包参数见[脚本说明](scripts/README.md)。

## 相关插件

[Notifyer](https://marketplace.visualstudio.com/items?itemName=pengsen.codex-task-companion) 是同一发布者的另一个扩展。

## 更新日志

各版本完整变更见[完整更新日志](CHANGELOG.md)。

### 0.1.52 - 2026-11-27

- 新增 Linux Remote SSH 堆内存设置与运行状态验证。

### 0.1.51 - 2026-11-22

- 修复自动生成的订阅标识含点号或空格时，旧版 clash-for-linux 无法切换订阅的问题。

### 0.1.50 - 2026-11-15

- 启动期间低频复测尚未收到文件事件的工作区，验证通过后自动清除提示并停止检查。

### 0.1.49 - 2026-11-14

- 以一次性文件事件自检判断监视状态，异常原因仅参考当前连接和对应工作区的日志。

### 0.1.48 - 2026-11-14

- 改为启动约 90 秒后只检查一次文件监视日志。

### 0.1.47 - 2026-11-14

- 状态栏提示当前工作区的递归文件监视报错，悬停可查看原因和重新加载窗口。

### 0.1.46 - 2026-10-28

- 在 GPU 服务器选择行增加常驻的 **重读服务器列表** 入口，重新读取文件并检查连接，修正旧连接标记。

### 0.1.45 - 2026-10-27

- nvidia-smi 超时改为 30 秒（SSH 采样 32 秒），兼容读取较慢的多 GPU 主机，并清除失败后错误保留的加载提示。

### 0.1.44 - 2026-10-26

- GPU 服务器的 `(不能连接)` 标记改为红色，保留点击重试，恢复后自动清除。

### 0.1.43 - 2026-10-26

- 放大 CPU 总占用并保留蓝色百分比，缩小核心数及全机占用一行，删除底部后台监控提示。

### 0.1.42 - 2026-10-26

- 载入列表时自动检查登录，在失败服务器名称后标注 `(不能连接)`；点击可重试，恢复后清除标注，GPU 命令报错与连接失败分开处理。

### 0.1.41 - 2026-10-26

- 读取工作区 `可用服务器.md`，在原有浮窗顶部点击服务器名称，一键切换当前机器及 SSH 服务器的 CPU/GPU 状态；保留蓝色 CPU 百分比、2 秒监控、暂停与单次刷新，自动重读列表，防止旧采样串入和凭据泄露。

### 0.1.40 - 2026-10-26

- CPU 总占用百分比显示为蓝色，删除浮窗中的主机信息行。

### 0.1.39 - 2026-10-26

- 删除浮窗标题、百分比说明、刷新提示及额外的更新时间，为 CPU/GPU 数据留出更多空间。

### 0.1.38 - 2026-10-26

- 监控改用更宽的原生代码浮窗布局，保留 GPU 表格列对齐，改善右侧列被截断的问题；保留悬停显示、CPU 信息和 2 秒监控。

### 0.1.37 - 2026-10-26

- GPU/CPU 改为原生浮动卡片，悬停显示、移开隐藏；保留 CPU/GPU 数据及暂停、继续、单次刷新，启用时后台每 2 秒自动监控。

### 0.1.36 - 2026-10-26

- GPU 改为独立的大编辑区域，鼠标进入后移出自动关闭，可固定或按 Escape 关闭；上方增加 CPU 总占用、折合满载逻辑核心数与整机百分比，每轮只更新文字，不闪烁。

### 0.1.35 - 2026-10-26

- GPU 改为右侧固定面板，每秒只更新文字，避免整块重建闪烁并保留滚动位置；隐藏时自动暂停。最低要求 VS Code 1.106。

### 0.1.34 - 2026-10-26

- 新增 GPU 按钮及原生 `nvidia-smi` 实时悬浮卡片，每秒采样，支持暂停、继续、单次刷新、远程主机、自定义工具路径、超时与取消保护。

### 0.1.33 - 2026-10-24

- 当前订阅 DNS 每 5 天缓存到所在 Linux/WSL 主机；手动应用先下载最新值，失败使用同一订阅的缓存，无需联网更新节点或规则。显示缓存时间，保留原来的备份、核验、失败恢复和代理开关状态。

### 0.1.32 - 2026-10-23

- Codex 额度默认刷新间隔改为 120 秒（2 分钟），保留已有自定义设置、启动刷新、失败重试和手动刷新。

### 0.1.31 - 2026-10-22

- 更新订阅成功后立即刷新 Google 联网、当前节点及全部节点测速；取消旧联网请求后重测，不自动切换节点。保留原定时频率、代理关闭状态与失败恢复行为。

### 0.1.30 - 2026-10-22

- 新增“测速并切换最佳节点”：新测一轮，选当前策略组可手动到达的最低延迟可用节点，支持嵌套手动组、切换核验和失败恢复；原纯测速与自动任务保持原行为。

### 0.1.29 - 2026-10-22

- 新增全部节点并行测速与取消，最多 5 个并行，原悬浮卡片显示每个节点的 Google 延迟和超时结果，不切换当前节点。

### 0.1.28 - 2026-10-22

- 原生 Clash 悬浮卡片新增手动启用“DNS 使用订阅配置”和恢复原 DNS 覆写，提供私有备份、生成策略核验、失败恢复，以及独立的完整网页代理测试。

### 0.1.27 - 2026-10-21

- Codex 额度默认改为每 3 分钟（180 秒）刷新，保留启动刷新、失败重试和手动刷新；Claude 仍为 15 分钟。

### 0.1.26 - 2026-10-21

- 服务商菜单自动列出已配置的 API，展示 ID、名称和当前选择，直接点击即可切换，无需重复输入 ID、网址或密钥。

### 0.1.25 - 2026-10-21

- 新增 Codex 服务商切换、首次 API 配置、全部本地历史共用、备份与失败恢复；GitHub 和插件市场补齐完整功能说明。

### 0.1.24 - 2026-10-21

- 原生悬浮卡片新增开启/关闭 Clash 和更新当前订阅，核验运行配置并支持失败恢复。

### 0.1.23 - 2026-10-19

- 支持自定义安装路径和按主机隔离的 clash-for-linux 运行目录。

### 0.1.22 - 2026-10-17

- 在 GitHub 和插件市场的中英文主页补齐全部功能、使用方式、刷新频率、设置及所有命令。

### 0.1.21 - 2026-10-17

- 扩展宿主的 Google 联网检测改为默认每 5 小时一次；Clash 节点测速仍默认每 5 分钟一次。

### 0.1.20 - 2026-10-17

- 在 Clash 地球图标前以单个 `✅️` / `❌` 显示 Google 联网结果，收到任意 HTTP 响应即视为连通。

### 0.1.10 - 2026-10-15

- 新增 clash-for-linux 订阅添加、保存或立即切换、当前订阅显示，以及切换失败后的恢复处理。

### 0.1.9 - 2026-10-15

- 新增 Clash/Mihomo Google 延迟、当前节点悬停提示和一键切换，支持自动读取远程配置。

### 0.1.8 - 2026-09-30

- 从默认 `code -r` 补开格式中移除 `.txt`，其他已配置格式保持不变。

### 0.1.7 - 2026-09-29

- 将 `code -r` 补开范围扩展到 31 种格式，新增 Markdown、CSV/TSV、HTML、Notebook、LaTeX/BibTeX、普通文本与配置（含 TOML），以及 Office 文档。
- 新增两条补开流程共用的扩展名配置列表，兼容原生 Notebook 编辑器，并防止 CLI 启动较慢时重复重开文本标签页。

### 0.1.6 - 2026-09-29

- 修复 PDF/SVG 被 Codex 当作文本成功打开、没有失败日志时无法补开的问题：先关闭未修改的文本标签页，再执行 `code -r`。
- 新增独立的文本标签页补开开关、未保存修改保护、防重复重开，以及诊断事件来源标记。

### 0.1.5 - 2026-09-29

- 补开方式改为通过 VS Code 自带 CLI 执行 `code -r`，支持远程窗口连接信息传递及进程执行时限。
- 新增 PDF、SVG 链接支持，以及 CLI 执行失败诊断。

### 0.1.4 - 2026-09-29

- 新增 Codex 图片绝对路径链接自动补开功能，支持诊断查看和开关设置。
- 增量读取日志并限制读取量，支持日志轮转与重复事件去重；补开诊断仅保存在内存中。

### 0.1.3 - 2026-08-24

- 将悬浮提示中的单色 Codicon 替换为一套独立的彩色 Emoji。
- 根据已使用额度增加绿、黄、橙、红动态百分比标记。

### 0.1.2 - 2026-08-24

- 将插件展示品牌改为 Agent Center，同时保留原有 Marketplace 扩展 ID。
- 为 Codex 和 Claude 悬浮详情的各信息段落增加 Codicon 图标。
- 源代码仓库迁移到 `mapengsen/Agent-Center`。

### 0.1.1 - 2026-08-20

- 优化启动刷新、常规刷新与失败重试调度。
- 仅在手动刷新期间显示旋转刷新动画。

### 0.1.0 - 2026-08-19

- 从 Notifyer 中拆分并首次独立发布。
- Codex/Claude 凭据读取、网络请求、状态栏、悬浮说明、刷新动画和定时刷新现在全部在当前工作区环境内运行。
