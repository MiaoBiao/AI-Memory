# `ai-memory` MCP Tools & Prompts Reference

Load this reference when you need exact parameter details for the local `ai-memory` stdio MCP server (`https://github.com/MiaoBiao/AI-Memory`).

---

## MCP Tools (6)

### 1. `get_core_context`
Read global rules, personal preferences, and optionally a project's overview.
- `project` (`string`, optional): Project slug (e.g. `"example-app"`). Omit to read `RULES.md`, `profile.md`, and the list of available projects.

### 2. `list_memory_index`
List projects and their module metadata (`fileName`, `displayName`, `summary`, `lastVerified`, `relatedModules`).
- `project` (`string`, optional): Project slug. Omit to list all projects.

### 3. `get_module_memory`
Read a module's memory file and optionally auto-load its related modules from `overview.md`.
- `project` (`string`, required): Project slug.
- `module` (`string`, required): Filename (`"auth.md"`), stem (`"auth"`), or display name (`"Authentication"` / `"认证与登录"`).
- `include_related` (`boolean`, optional, default `true`): Auto-load related modules listed in `overview.md`.

### 4. `search_memory`
Bilingual (CJK + English) BM25 weighted search across memory files.
- `query` (`string`, required): Keywords, API field, module concept, or pitfall.
- `project` (`string`, optional): Narrow search to one project.
- `limit` (`integer`, optional, `1–25`, default `8`): Maximum ranked results.
- `include_archive` (`boolean`, optional, default `false`): Include `archive/` files.

### 5. `save_memory`
Safely write/update a Markdown memory file with secret blocking, cross-process file locking, UTF-8/LF normalization, and automatic verification date stamping. Never runs `git commit` or `git push`.
- `target_type` (`"profile" | "overview" | "module" | "archive"`, required)
- `project` (`string`, required for `"overview"` and `"module"`)
- `module` (`string`, required for `"module"`, slug without `.md`)
- `archive_name` (`string`, required for `"archive"`, slug without `.md`)
- `content` (`string`, required): Full Markdown content to write.
- `update_verified_date` (`boolean`, optional, default `true`): Auto-update `最后核对：YYYY-MM-DD` on module files.

### 6. `get_workflow_guide`
Return self-contained rules, templates, and current context for structured workflows — works even in older conversations that never loaded `RULES.md`.
- `action` (`"bootstrap_module" | "consolidate_project" | "takeover_module" | "new_module" | "distill_memory"`, required)
- `project` (`string`, optional)
- `module` (`string`, optional)
- `task` (`string`, optional)

---

## MCP Prompts (5)

Exposed as `/` slash commands in clients that support MCP Prompts:
- `bootstrap-module` (`project`, `module`)
- `consolidate-project` (`project`)
- `takeover-module` (`project`, `module`, `task?`)
- `new-module` (`project`, `module`, `task?`)
- `distill-memory` (`project?`, `module?`)
