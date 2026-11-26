# 主流 AI Harness 接入指南

[English](./harnesses.md) | [返回中文 README](../README.zh-CN.md)

AIMemory 通过两层互补机制兼容市面上**任意** AI 编程工具 / Harness：

1. **全局规则入口（零后台模式）**：通过 `scripts/setup.ps1` 或 `scripts/setup.sh`，把各个工具的全局规则文件安全指向你私有记忆库里的 `RULES.md`。
2. **本地 stdio MCP Server（进阶增强，可选）**：挂载 `ai-memory-mcp --root <你的私有记忆库目录>`，获得中英文 BM25 全文检索、关联模块自动联动加载、跨进程写入文件锁与密钥硬拦截。

> 下文示例中的 `D:/AIMemory/mcp-server/dist/src/index.js` 和 `D:/AI-MEMORY` 请替换为你本机的实际路径（macOS / Linux 替换为如 `/Users/<你的用户名>/AIMemory/...` 和 `/Users/<你的用户名>/AI-MEMORY`）。

---

## 第 1 步：编译一次本地 MCP Server

```bash
cd /path/to/AIMemory/mcp-server
npm install
npm run build
```

---

## 第 2 步：按你使用的 AI Harness 对应配置

### 1. Antigravity

- **接入全局规则**（`~/.gemini/config/AGENTS.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets antigravity
  ```
- **接入本地 MCP**（`~/.gemini/config/mcp_config.json` 或 Antigravity 的 MCP Servers 设置）：
  ```json
  {
    "mcpServers": {
      "ai-memory": {
        "command": "node",
        "args": [
          "D:/AIMemory/mcp-server/dist/src/index.js",
          "--root",
          "D:/AI-MEMORY"
        ]
      }
    }
  }
  ```

---

### 2. OpenAI Codex（CLI / 桌面客户端）

- **接入全局规则**（`~/.codex/AGENTS.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets codex
  ```
- **接入本地 MCP**（`~/.codex/config.toml`）：
  ```toml
  [mcp_servers.ai-memory]
  command = "node"
  args = ["D:/AIMemory/mcp-server/dist/src/index.js", "--root", "D:/AI-MEMORY"]
  ```

---

### 3. Claude Code

- **接入全局规则**（`~/.claude/CLAUDE.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets claude
  ```
- **接入本地 MCP**（一条命令直接注册到用户级）：
  ```bash
  claude mcp add --scope user ai-memory -- node D:/AIMemory/mcp-server/dist/src/index.js --root D:/AI-MEMORY
  ```

---

### 4. Gemini CLI

- **接入全局规则**（`~/.gemini/GEMINI.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets gemini
  ```
- **接入本地 MCP**（`~/.gemini/settings.json`）：
  ```json
  {
    "mcpServers": {
      "ai-memory": {
        "command": "node",
        "args": [
          "D:/AIMemory/mcp-server/dist/src/index.js",
          "--root",
          "D:/AI-MEMORY"
        ]
      }
    }
  }
  ```

---

### 5. GitHub Copilot（VS Code & Copilot CLI）

- **接入全局规则**（Copilot CLI 为 `~/.copilot/copilot-instructions.md`；VS Code 也可把标记块加入用户级 Instructions 或项目 `.github/copilot-instructions.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets copilot
  ```
- **接入本地 MCP**（VS Code 用户级 `mcp.json` 或工作区 `.vscode/mcp.json`）：
  ```json
  {
    "servers": {
      "ai-memory": {
        "type": "stdio",
        "command": "node",
        "args": [
          "D:/AIMemory/mcp-server/dist/src/index.js",
          "--root",
          "D:/AI-MEMORY"
        ]
      }
    }
  }
  ```

---

### 6. Cursor

- **接入全局规则**（`~/.cursor/rules/ai-memory.mdc`，自动带 `alwaysApply: true`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets cursor
  ```
- **接入本地 MCP**（`~/.cursor/mcp.json`）：
  ```json
  {
    "mcpServers": {
      "ai-memory": {
        "command": "node",
        "args": [
          "D:/AIMemory/mcp-server/dist/src/index.js",
          "--root",
          "D:/AI-MEMORY"
        ]
      }
    }
  }
  ```

---

### 7. DeepSeek Harness / OpenCode / Cline / Roo Code / Windsurf

基于 DeepSeek 的主流编程 Harness（如 **OpenCode**、**Cline**、**Roo Code** 或自建 DeepSeek Agent Harness）均原生兼容 `AGENTS.md` 与标准 `stdio` MCP：

- **OpenCode / DeepSeek Harness**（`~/.config/opencode/AGENTS.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets opencode
  ```
  在 `~/.config/opencode/opencode.json` 中加入本地 MCP：
  ```json
  {
    "mcp": {
      "ai-memory": {
        "type": "local",
        "command": ["node", "D:/AIMemory/mcp-server/dist/src/index.js", "--root", "D:/AI-MEMORY"],
        "enabled": true
      }
    }
  }
  ```
- **Windsurf**（`~/.codeium/windsurf/memories/global_rules.md`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets windsurf
  ```
- **Cline / Roo Code / 任意自定义 DeepSeek Harness**：
  用 `-CustomPath`（macOS/Linux 用 `--custom-path`）将幂等入口块写入任意规则文件，并在 MCP 设置里填同一条 `stdio` 启动命令（`node .../index.js --root <你的记忆库路径>`）：
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -CustomPath "C:\path\to\harness\AGENTS.md"
  ```

---

## 小技巧：一键自动探测本机所有已安装的 Harness

```powershell
# 先预览会写入哪些工具（不改动任何文件）
.\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -AutoDetect -DryRun

# 确认无误后一键幂等写入（保留原有规则内容，重复运行不重复追加）
.\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -AutoDetect
```
