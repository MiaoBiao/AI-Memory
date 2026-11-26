# Shared Top-Level Rules / 全局共享最高规则

> This file lives at the root of your **private** memory repository. All relative paths (`profile.md`, `projects/...`, `archive/`) are resolved relative to this repository root — never hardcode machine-specific drive letters or usernames.
> 本文件位于你的**私有**记忆库根目录。文中所有相对路径均以本目录为基准，不依赖特定盘符或用户名。

## 1. Memory Layers & Boundaries / 记忆分层与边界

- **This private memory repo (Long-Term Memory / 长期记忆)**: Store only distilled, reusable facts across sessions and devices:
  - `profile.md`: Personal preferences, coding style, communication and approval habits.
  - `projects/<project>/overview.md`: Project entrypoint, architecture, cross-module conventions, and module index with related-module edges.
  - `projects/<project>/modules/<module>.md`: Stable module boundaries, design decisions, external contracts, and recurring pitfalls.
- **Project code repos (Branch Handoff / 分支交接)**: Keep short-lived branch progress, TODOs, and task handoffs inside the project's own repository so they stay coupled with code changes.

## 2. Read & Interaction Rules / 读取与交互规则

1. Before starting substantive work, read `profile.md`.
2. When working on a specific project, read `projects/<project>/overview.md`. Check the **Related Modules / 关联模块** column and load related modules only when cross-module coordination is involved.
3. When a project has multiple parallel conversations (one per module), **read and write only the active `projects/<project>/modules/<module>.md`** to avoid context pollution and concurrent overwrites.
4. Do not load `archive/` by default; inspect it only when explicitly tracing deprecated decisions.
5. **Explain shell commands before execution / 执行终端命令前必须先说明**: Before invoking any terminal/shell command, state briefly in the user's language what it does, whether it is **[Read-Only / 只读]** or **[Modifies/Writes/Deletes / 会修改写入删除]**, and its scope.

## 3. Write, Deduplication & Decay Rules / 写入、矛盾消解与过期淘汰

### What to Record / 允许沉淀
- Confirmed long-term personal preferences or collaboration conventions → `profile.md`.
- Cross-module architecture, shared conventions, or module relationships → `projects/<project>/overview.md`.
- Stable module design decisions, API/data contracts, and hard-won pitfalls → `projects/<project>/modules/<module>.md`.

### Contradiction Resolution & Freshness / 矛盾消解与核对日期
- **Compare before writing / 写前比对冲突**: Always check existing entries in the target file first. When a new decision supersedes an older one, **replace or remove the old entry** (optionally archiving rationale under `archive/`). Never leave contradictory rules side-by-side.
- **Maintain verification date / 维护核对日期**: Keep `> 最后核对：YYYY-MM-DD` (or `> Last Verified: YYYY-MM-DD`) at the top of each module memory file when creating or updating it.

### Strictly Forbidden / 严禁写入
- One-time temporary error logs, raw terminal dumps, or trial-and-error debug transcripts.
- Unconfirmed drafts or ephemeral branch TODO lists.
- Appending chronological chat logs instead of distilling concise rules.

### Short Command Triggers / 统一短口令
- **Take over existing module / 接手已有模块**: `接手 <project>/<module>：<task>` (or `takeover <project>/<module>: <task>`)
  1. Load `profile.md`, `projects/<project>/overview.md`, and the matching `modules/<module>.md` (plus related modules if needed).
  2. Inspect the target repo's `git status` and current branch (read-only), preserving unrelated changes.
  3. Present understanding, affected files, and plan first; **wait for confirmation before editing code**.
- **Build new module / 开发全新模块**: `新模块 <project>/<new-module>：<task>` (or `new-module <project>/<new-module>: <task>`)
  1. Load `profile.md` and `projects/<project>/overview.md`, and inspect similar modules in the target repo.
  2. Inspect the target repo's `git status` and current branch (read-only).
  3. Present schema/API/module structure proposal first; **wait for confirmation before coding**.
- **Distill & save memory / 收尾沉淀记忆**: `沉淀` / `记记忆` (or `distill` / `remember`)
  1. Distill only long-term reusable conclusions from the current conversation (filtering out logs, drafts, short-term TODOs, and secrets).
  2. Resolve conflicts against the target memory file and update `最后核对：YYYY-MM-DD`.
  3. Summarize what was added, updated, or retired.
- **Cold-start existing project / 老项目冷启动建档** (on-demand — read `guides/bootstrap.md` only when triggered):
  - `建档 <project>/<module>` (or `bootstrap <project>/<module>`) → follow Step 1 in `guides/bootstrap.md`.
  - `汇总项目 <project>` (or `consolidate <project>`) → follow Step 2 in `guides/bootstrap.md`.
- Never silently rewrite the memory repo, and **never run `git commit` or `git push` automatically** — let the user review and sync via `scripts/sync.ps1` or `scripts/sync.sh`.

## 4. Security & Compliance Redlines / 安全与合规红线

- **Never store secrets**: No API keys, access tokens, passwords, private keys, certificates, cookies/sessions, or customer PII.
- **Employer compliance**: Only sync internal code paths, intranet addresses, or proprietary company material to a personal private repo if permitted by your organization's policy.
- **Incident response**: If a secret is ever committed or pushed by mistake, **revoke/rotate the credential first**, then scrub Git history. Adding a path to `.gitignore` does not untrack files already committed to Git.
