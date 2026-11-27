---
name: ai-memory
description: >-
  Use this skill whenever the user wants to read, search, bootstrap, distill, or
  maintain shared long-term engineering memory across AI coding agents (Claude
  Code, Codex, Antigravity, Cursor, GitHub Copilot, Gemini CLI, OpenCode /
  DeepSeek, Windsurf) using a local Git-native Markdown memory repository and
  the optional local `ai-memory` MCP server. Activate when the user says
  "takeover / 接手", "new-module / 新模块", "distill / remember / 沉淀 / 记记忆",
  "bootstrap / 建档", "consolidate / 汇总项目", asks to search past project
  decisions/pitfalls, or wants to switch agents/devices without losing context.
license: MIT
compatibility: >-
  Works in pure Markdown mode on any coding agent. Optional local stdio MCP
  server (`ai-memory`) requires Node.js >= 18.18 with zero native compilation
  dependencies and zero cloud services.
metadata:
  author: MiaoBiao
  version: "0.1.0"
  repository: "https://github.com/MiaoBiao/AI-Memory"
---

# AI-Memory: Git-Native Shared Long-Term Memory & Local MCP Workflow

Keep durable engineering knowledge (personal preferences, project architecture, module boundaries, cross-module relationships, and hard-won pitfalls) in a **private Git-backed Markdown repository** shared across every AI coding agent.

Source repository & local MCP server: https://github.com/MiaoBiao/AI-Memory

---

## Core Architecture (3-Layer Isolation)

- **Layer 1 — Global (`RULES.md`, `profile.md`)**: Personal coding preferences, communication habits, and security redlines.
- **Layer 2 — Project Overview (`projects/<project>/overview.md`)**: Architecture, cross-module conventions, and a Module Index table with a **Related Modules** column.
- **Layer 3 — Module Memory (`projects/<project>/modules/<module>.md`)**: Stable boundaries, design decisions, external contracts, and recurring pitfalls for one module. One conversation updates only its active module to prevent concurrent overwrites.
- **Branch Handoffs**: Ephemeral branch progress and TODOs stay in the project's own code repo, never in long-term memory.

---

## When to Call Each `ai-memory` MCP Tool

If the `ai-memory` MCP server is connected, **prefer MCP tools over shell commands** for reading, searching, and writing memory files. See [references/mcp-tools.md](./references/mcp-tools.md) for full parameter schemas.

| User Intent / Trigger | Tool to Call First | Why |
| :--- | :--- | :--- |
| Starting a task on a project | `get_core_context(project?)` | Loads `RULES.md`, `profile.md`, and `projects/<project>/overview.md` in one deterministic call |
| Discovering available projects or checking `Last Verified` dates | `list_memory_index(project?)` | Returns project list, module index, verification dates, and related-module edges |
| Working on a specific module (or cross-module feature) | `get_module_memory(project, module, include_related=true)` | Matches by filename or display name and auto-loads related modules listed in `overview.md` |
| Looking up a past decision, field name, API contract, or pitfall | `search_memory(query, project?, limit?, include_archive?)` | Fast bilingual (CJK + English) BM25 ranked search across all memory files |
| Running a structured workflow (especially in an older conversation) | `get_workflow_guide(action, project?, module?, task?)` | Returns self-contained rules, templates, and current context without needing a local file path |
| Saving distilled long-term decisions | `save_memory(target_type, ..., content)` | Enforces built-in secret blocking, cross-process file locking, UTF-8/LF normalization, and auto-updates `Last Verified` date |

If the `ai-memory` MCP server is **not** installed yet, fall back to reading/writing the local Markdown files directly and guide the user with [references/harness-setup.md](./references/harness-setup.md).

---

## Standard Workflows & Short Command Triggers

### 1. Take Over an Existing Module (`takeover <project>/<module>: <task>` / `接手 <project>/<module>：<task>`)
1. Call `get_core_context(project)` and `get_module_memory(project, module, include_related=true)` (or `get_workflow_guide("takeover_module", ...)`).
2. Perform a **read-only** check of the target code repository's `git status` and current branch; preserve all unrelated changes.
3. Present your understanding, affected files, and implementation plan first. **Wait for user confirmation before editing code.**

### 2. Build a New Module (`new-module <project>/<new-module>: <task>` / `新模块 <project>/<new-module>：<task>`)
1. Call `get_core_context(project)` and inspect similar standard modules in the target code repository.
2. Perform a **read-only** check of `git status` and the current branch.
3. Present the schema, API, and module structure proposal first. **Wait for user confirmation before coding.**

### 3. Distill & Save Memory (`distill` / `remember` / `沉淀` / `记记忆`)
1. Extract **only** durable, reusable conclusions from the current conversation:
   - Confirmed personal preferences → `profile.md`
   - Cross-module conventions or module relationships → `projects/<project>/overview.md`
   - Module design decisions, external contracts, and recurring pitfalls → `projects/<project>/modules/<module>.md`
2. **Resolve contradictions before writing**: Read the existing target file first. Replace or remove superseded entries (optionally archiving rationale under `archive/`). Never leave conflicting old and new rules side-by-side.
3. Write via `save_memory` (auto-stamps `最后核对：YYYY-MM-DD` / `Last Verified` and blocks secrets).
4. Report concisely what was added, updated, or retired.

### 4. Cold-Start an Existing Project (`bootstrap <project>/<module>` / `建档` and `consolidate <project>` / `汇总项目`)
1. **Per-module extraction**: Call `get_workflow_guide("bootstrap_module", project, module)`. Write **only** `projects/<project>/modules/<module>.md`; do not edit `overview.md` or `profile.md` yet — list candidate preferences/conventions at the end of the reply.
2. **Project consolidation**: Call `get_workflow_guide("consolidate_project", project)`. Update `projects/<project>/overview.md` (keeping the Related Modules column high-signal: 1–4 direct strong couplings per row, never mechanically adding generic auth/RBAC to every row) and deduplicate candidate preferences into `profile.md`.

---

## Mandatory Guardrails

- **No Noise**: Never save one-time error logs, raw terminal dumps, trial-and-error debug transcripts, unconfirmed drafts, or short-term branch TODOs.
- **No Secrets**: Never write API keys, access tokens, passwords, private keys, certificates, cookies/sessions, or customer PII. If a secret is ever committed by mistake, instruct the user to revoke/rotate it first before scrubbing Git history.
- **No Automatic Git Commit or Push**: Never run `git commit` or `git push` on the memory repository automatically. Always let the user review the diff and sync manually via `scripts/sync.ps1` or `scripts/sync.sh`.
- **Explain Commands**: Before running any shell command, briefly explain its purpose, whether it is read-only or mutating, and its scope.
