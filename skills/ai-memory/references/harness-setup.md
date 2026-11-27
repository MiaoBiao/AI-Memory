# Setup Reference: Private Memory Repo & Local `ai-memory` MCP Server

Full source & documentation: https://github.com/MiaoBiao/AI-Memory

---

## 1. Clone & Initialize Your Private Memory Repo (1 Command)

```bash
git clone https://github.com/MiaoBiao/AI-Memory.git
cd AI-Memory
```

Windows PowerShell:
```powershell
.\scripts\setup.ps1 -Init -MemoryRoot D:\AI-MEMORY -AutoDetect -PrintMcp
```

macOS / Linux:
```bash
./scripts/setup.sh --init --memory-root ~/AI-MEMORY --auto-detect --print-mcp
```

---

## 2. Build the Local stdio MCP Server (Zero Native Dependencies)

```bash
cd mcp-server
npm install
npm run build
npm test
```

---

## 3. Connect Your AI Harness

- **Antigravity / Gemini CLI / Cursor** (`mcp_config.json` / `settings.json` / `mcp.json`):
  ```json
  {
    "mcpServers": {
      "ai-memory": {
        "command": "node",
        "args": ["/path/to/AI-Memory/mcp-server/dist/src/index.js", "--root", "/path/to/AI-MEMORY"]
      }
    }
  }
  ```
- **Codex** (`~/.codex/config.toml`):
  ```toml
  [mcp_servers.ai-memory]
  command = "node"
  args = ["/path/to/AI-Memory/mcp-server/dist/src/index.js", "--root", "/path/to/AI-MEMORY"]
  ```
- **Claude Code**:
  ```bash
  claude mcp add --scope user ai-memory -- node /path/to/AI-Memory/mcp-server/dist/src/index.js --root /path/to/AI-MEMORY
  ```
- **GitHub Copilot (VS Code `.vscode/mcp.json`)**:
  ```json
  {
    "servers": {
      "ai-memory": {
        "type": "stdio",
        "command": "node",
        "args": ["/path/to/AI-Memory/mcp-server/dist/src/index.js", "--root", "/path/to/AI-MEMORY"]
      }
    }
  }
  ```
- **OpenCode / DeepSeek Harness** (`~/.config/opencode/opencode.json`):
  ```json
  {
    "mcp": {
      "ai-memory": {
        "type": "local",
        "command": ["node", "/path/to/AI-Memory/mcp-server/dist/src/index.js", "--root", "/path/to/AI-MEMORY"],
        "enabled": true
      }
    }
  }
  ```

---

## 4. Safe Multi-Device Git Sync

Always review diffs and run the built-in secret scanner before pushing your private memory repo:

```powershell
.\scripts\sync.ps1 -MemoryRoot D:\AI-MEMORY
```
```bash
./scripts/sync.sh --memory-root ~/AI-MEMORY
```
