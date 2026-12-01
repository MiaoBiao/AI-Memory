# AIMemory

[![CI](https://github.com/MiaoBiao/AI-Memory/actions/workflows/ci.yml/badge.svg)](https://github.com/MiaoBiao/AI-Memory/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![MiaoBiao/AI-Memory MCP server](https://glama.ai/mcp/servers/MiaoBiao/AI-Memory/badges/score.svg)](https://glama.ai/mcp/servers/MiaoBiao/AI-Memory)

**零云端、Git 原生的跨智能体共享长期记忆系统 + 轻量本地 MCP Server。**

[English](./README.md) | [主流 AI Harness 接入指南](./docs/harnesses.zh-CN.md)

让 **Antigravity、Codex、Claude Code、Gemini CLI、GitHub Copilot、Cursor、OpenCode / DeepSeek Harness、Windsurf** 等所有主流 AI 编程工具共用同一套最高规则、个人偏好与模块级项目记忆——换模型、换工具、换设备都不丢上下文，零额外 Token 费用。

---

## 核心架构：工具代码与私有数据彻底分离

```mermaid
flowchart LR
    A1["Antigravity"] --> GW["统一共享入口<br/>(幂等标记块 / 本地 stdio MCP)"]
    A2["Codex"] --> GW
    A3["Claude Code"] --> GW
    A4["Gemini CLI / Copilot / Cursor"] --> GW
    A5["OpenCode / DeepSeek Harness"] --> GW
    GW --> MEM["你的私有 Git 记忆库<br/>(纯 Markdown，随时 git diff 与回滚)"]
    MEM --> L1["RULES.md + profile.md<br/>(最高规则与个人偏好)"]
    MEM --> L2["projects/&lt;项目&gt;/overview.md<br/>(项目架构 + 模块关联图谱)"]
    MEM --> L3["projects/&lt;项目&gt;/modules/*.md<br/>(按模块隔离，多对话并行零冲突)"]
```

- **本仓库（`AIMemory`，公开）**：只放通用模板（`template/`）、多工具安装与安全同步脚本（`scripts/`）、TypeScript 本地 MCP Server（`mcp-server/`）以及标准 Agent Skill（`skills/ai-memory/SKILL.md`）。
- **你的私有记忆库（私有，如 `D:\AI-MEMORY`）**：只存你自己的真实记忆数据，不混进 `node_modules` 和源码。通过 `--root` 参数挂载，零泄密风险。

---

## 相比云端/重型向量记忆引擎（如 Supermemory / Mem0）的优势

| 维度 | AIMemory（Git + Markdown + 本地 MCP） | 重型向量 / 云端记忆服务 |
| :--- | :--- | :--- |
| **规则确定性** | 核心规范与当前模块 **100% 确定性加载**，不靠检索碰运气 | 模糊向量召回，关键工程约束可能漏检 |
| **隐私与合规** | 100% 本地 + 个人私有 Git 仓库；代码层与脚本双重密钥拦截 | 云端版需上传第三方 SaaS，公司项目有合规顾虑 |
| **额外成本** | **\$0** —— 零后台提取 LLM、零向量库集群、零 Ollama 显存占用 | 每次入库需消耗额外提取 Token 或订阅费 |
| **审计与回滚** | 原生 `git diff` 逐行审计、提交前敏感词拦截、一键回滚 | 图谱/向量黑盒，不如 Git 直观 |
| **多对话并行** | 3 层隔离（全局 → 项目总览 → 单模块）+ 写入文件锁 | 容易上下文串味或并发覆盖 |

---

## 1 分钟快速上手

### 1. 一条命令初始化私有记忆库 + 接通本机 AI 工具

加上 `-Init`（macOS/Linux 为 `--init`）会自动把 `template/` 复制到你的私有目录并初始化 `main` 分支（如果目录已有 `RULES.md` 会自动跳过，绝不覆盖已有记忆）；加上 `-PrintMcp` 会自动用你的**真实绝对路径**打印各工具可直接复制的 MCP 配置：

```powershell
# Windows：先预览并打印 MCP 配置（不改任何文件）
.\scripts\setup.ps1 -Init -MemoryRoot D:\AI-MEMORY -AutoDetect -PrintMcp -DryRun

# 正式初始化 + 接入指定工具 + 输出准确 MCP 配置
.\scripts\setup.ps1 -Init -MemoryRoot D:\AI-MEMORY -Targets antigravity,codex,claude,copilot,opencode -PrintMcp

# 如需接入自定义 Harness（如自建 DeepSeek Agent / Cline 规则文件）
.\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -CustomPath "C:\path\to\AGENTS.md"
```

macOS / Linux：

```bash
chmod +x scripts/setup.sh scripts/sync.sh
./scripts/setup.sh --init --memory-root ~/AI-MEMORY --auto-detect --print-mcp --dry-run
./scripts/setup.sh --init --memory-root ~/AI-MEMORY --targets antigravity,codex,claude,opencode --print-mcp
```

### 2. 编译本地 TypeScript MCP Server（可选进阶，零原生编译依赖）

```bash
cd mcp-server
npm install
npm run build
npm test
```

在任意支持 MCP 的客户端中配置同一条 `stdio` 命令即可（完整配置见 [docs/harnesses.zh-CN.md](./docs/harnesses.zh-CN.md)）：

```text
node D:/AIMemory/mcp-server/dist/src/index.js --root D:/AI-MEMORY
```

---

## 本地 MCP 提供的 6 个工具 + 5 个斜杠 Prompt

| 工具名 | 作用 |
| :--- | :--- |
| `get_core_context(project?)` | 一次性读取 `RULES.md`、`profile.md`（及指定项目的 `overview.md`） |
| `list_memory_index(project?)` | 列出所有项目、模块索引、`最后核对` 日期与「关联模块」关系 |
| `get_module_memory(project, module, include_related?)` | 支持按文件名或中文模块名精准读取模块，并自动带出 `overview.md` 中的关联模块 |
| `search_memory(query, project?, limit?, include_archive?)` | 纯 TS 中英文分词 + BM25 加权全文检索（毫秒级、零原生依赖、默认跳过 `archive/`） |
| `save_memory(...)` | 带 **密钥硬拦截**、**跨进程文件锁**、**UTF-8/LF 统一** 与 **自动刷新 `最后核对：YYYY-MM-DD`** 的安全写入（绝不自动 `git commit/push`） |
| `get_workflow_guide(action, project?, module?)` | **旧对话零路径直达**：自动打包 `RULES.md`、冷启动手册与模板（支持 `bootstrap_module` / `consolidate_project` / `takeover_module` / `new_module` / `distill_memory`） |

> 同时内置 5 个 **MCP Prompts**（`bootstrap-module`、`consolidate-project`、`takeover-module`、`new-module`、`distill-memory`），在支持 MCP Prompts 的客户端里可直接通过 `/` 斜杠菜单一键触发。

---

## 日常使用：极简短口令

接通后，在任意对话里直接发短口令即可，不用再贴长模板：

| 场景 | 直接发 | AI 自动执行 |
| :--- | :--- | :--- |
| **接手已有模块** | `接手 <项目>/<模块>：<需求>` | 自动读偏好 + 项目总览 + 对应模块（及必要关联模块）→ 只读查 `git status`/分支 → 先给方案等你确认再改代码 |
| **开发全新模块** | `新模块 <项目>/<新模块>：<需求>` | 自动读偏好 + 项目总览 → 参考同类标准模块 → 只读查 `git status`/分支 → 先给表/接口/拆分方案等你确认再写 |
| **收尾沉淀记忆** | `沉淀` 或 `记记忆` | 自动提炼长期结论 → 查冲突覆写目标模块 → 刷新 `最后核对` 日期 → 汇报改动（不自动 commit/push） |

每次更新记忆后，手动跑一次安全同步脚本即可多设备同步：

```powershell
# 严格顺序：git status -> git diff 预览 -> 选择文件 -> 敏感词检查 -> git commit -> git pull --rebase -> git push
.\scripts\sync.ps1 -MemoryRoot D:\AI-MEMORY
```

---

## 老项目首次批量整理记忆（短句冷启动）

冷启动细则收在按需加载的 `guides/bootstrap.md` 中（不占日常对话常驻 Token）。整理老项目或历史旧对话时，按你的环境发 **1 行短句**即可：

| 你的环境 | 第 1 步：各历史模块对话里提炼 | 第 2 步：总对话里汇总总览与关联模块 |
| :--- | :--- | :--- |
| **开了 MCP（支持 `/` Prompts）** | 敲 `/` 选 `bootstrap-module` 填项目与模块 | 敲 `/` 选 `consolidate-project` 填项目 |
| **开了 MCP（旧对话 / 任意客户端）** | `用 ai-memory 建档 <项目>/<模块>` | `用 ai-memory 汇总项目 <项目>` |
| **纯 Markdown 模式（新对话）** | `建档 <项目>/<模块>` | `汇总项目 <项目>` |
| **纯 Markdown 模式（未读规则的旧对话）** | `按 D:\AI-MEMORY\RULES.md 执行：建档 <项目>/<模块>` | `按 D:\AI-MEMORY\RULES.md 执行：汇总项目 <项目>` |

> 整理完后统一运行 `.\scripts\sync.ps1 -MemoryRoot D:\AI-MEMORY` 审查 `git diff`、过一遍敏感词检查再提交推送。

---

## 开源协议

[MIT](./LICENSE)
