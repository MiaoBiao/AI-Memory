# AI Harness Integration Guide

[简体中文](./harnesses.zh-CN.md) | [Back to README](../README.md)

AIMemory works with **any** coding agent or AI harness through two complementary layers:

1. **Global Rules Entrypoint (Zero-Server Mode)** — Point each harness's global instruction file to your private memory repository's `RULES.md` (using `scripts/setup.ps1` or `scripts/setup.sh`).
2. **Local stdio MCP Server (Enhanced Mode, Optional)** — Mount `ai-memory-mcp --root <your-private-memory-dir>` to gain bilingual BM25 search, automatic related-module loading, file locking, and hard secret blocking.

> Replace `/path/to/AIMemory/mcp-server/dist/src/index.js` and `/path/to/your-private-memory` (e.g. `D:/AI-MEMORY`) with your actual local paths.

---

## Step 1: Build the Local MCP Server Once

```bash
cd /path/to/AIMemory/mcp-server
npm install
npm run build
```

---

## Step 2: Configure Each AI Harness

### 1. Antigravity

- **Global Rules**:
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets antigravity
  ```
- **MCP (`~/.gemini/config/mcp_config.json` or Antigravity MCP settings)**:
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

### 2. OpenAI Codex (CLI / Desktop App)

- **Global Rules** (`~/.codex/AGENTS.md`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets codex
  ```
- **MCP (`~/.codex/config.toml`)**:
  ```toml
  [mcp_servers.ai-memory]
  command = "node"
  args = ["D:/AIMemory/mcp-server/dist/src/index.js", "--root", "D:/AI-MEMORY"]
  ```

---

### 3. Claude Code

- **Global Rules** (`~/.claude/CLAUDE.md`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets claude
  ```
- **MCP (one-line CLI command)**:
  ```bash
  claude mcp add --scope user ai-memory -- node D:/AIMemory/mcp-server/dist/src/index.js --root D:/AI-MEMORY
  ```

---

### 4. Gemini CLI

- **Global Rules** (`~/.gemini/GEMINI.md`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets gemini
  ```
- **MCP (`~/.gemini/settings.json`)**:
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

### 5. GitHub Copilot (VS Code & Copilot CLI)

- **Global Rules** (`~/.copilot/copilot-instructions.md` for Copilot CLI, or add the marker block into your VS Code user instructions / `.github/copilot-instructions.md`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets copilot
  ```
- **MCP (VS Code user `mcp.json` or workspace `.vscode/mcp.json`)**:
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

- **Global Rules** (`~/.cursor/rules/ai-memory.mdc` with `alwaysApply: true`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets cursor
  ```
- **MCP (`~/.cursor/mcp.json`)**:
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

DeepSeek-backed coding harnesses (such as **OpenCode**, **Cline**, **Roo Code**, or custom DeepSeek agent harnesses) all speak standard `AGENTS.md` + `stdio` MCP:

- **OpenCode / DeepSeek Harness** (`~/.config/opencode/AGENTS.md`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets opencode
  ```
  `~/.config/opencode/opencode.json`:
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
- **Windsurf** (`~/.codeium/windsurf/memories/global_rules.md`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -Targets windsurf
  ```
- **Cline / Roo Code / Any Custom DeepSeek Harness**:
  Use `-CustomPath` (or `--custom-path`) to inject the idempotent entrypoint into any rules file, and register the same `stdio` MCP server command (`node .../index.js --root <your-memory-root>`):
  ```powershell
  .\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -CustomPath "C:\path\to\harness\AGENTS.md"
  ```

---

## Tip: Auto-Detect All Installed Harnesses

```powershell
# Preview first without modifying anything
.\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -AutoDetect -DryRun

# Apply idempotently to all detected harnesses
.\scripts\setup.ps1 -MemoryRoot D:\AI-MEMORY -AutoDetect
```
