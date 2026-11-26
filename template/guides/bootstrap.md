# Cold-Start Bootstrap Guide / 老项目冷启动整理手册

> Loaded on demand when running `建档 <project>/<module>` (`bootstrap-module`) or `汇总项目 <project>` (`consolidate-project`). Kept separate from `RULES.md` so daily conversations pay zero extra context tokens.

---

## Step 1: `建档 <project>/<module>` / `bootstrap-module`（从历史对话或模块代码提炼单模块记忆）

1. Read `RULES.md` and `projects/_template/modules/_module-template.md` (if present).
2. Create or update **only** `projects/<project>/modules/<module>.md` (prefer `save_memory` when the `ai-memory` MCP is available; otherwise write the Markdown file directly with UTF-8 + LF).
3. Include today's `> 最后核对：YYYY-MM-DD` (or `> Last Verified: YYYY-MM-DD`) at the top and keep only durable knowledge:
   - Module responsibilities & boundaries
   - Key design decisions
   - External APIs, schemas, and contracts
   - Hard-won pitfalls
4. **Strictly exclude**:
   - One-time error logs, terminal dumps, debug transcripts, unconfirmed drafts
   - Short-term branch TODOs / progress (those stay in the project's own repo)
   - Any secrets, tokens, passwords, private keys, internal URLs, or customer PII
5. **Do NOT modify `overview.md` or `profile.md` during single-module extraction** (avoids concurrent overwrites across parallel conversations). List any candidate cross-module conventions or personal preferences concisely at the end of your reply for Step 2.
6. **Never run `git commit` or `git push` automatically.** Summarize the core entries written.

---

## Step 2: `汇总项目 <project>` / `consolidate-project`（汇总项目总览、关联模块与个人偏好）

1. Read `RULES.md`, `profile.md`, `projects/_template/overview.md` (if present), and all existing module files under `projects/<project>/modules/`.
2. Cross-check the project's codebase structure (read-only) if available, then create or update `projects/<project>/overview.md` with:
   - Architecture & Tech Stack
   - Cross-Module Conventions
   - Module Index table (`模块名 | 记忆文件 | 职责简述 | 关联模块`)
3. Fill the **Related Modules / 关联模块** column with restraint and high signal:
   - List only direct, strong business/data/auth couplings (1–4 module filenames per row, comma-separated, e.g. `` `auth.md`, `billing.md` ``); keep `—` for standalone modules.
   - Do **not** mechanically add generic auth/RBAC modules to every row; only include them when special login/public-route/permission coupling exists.
   - Keep mutual couplings consistent across paired rows.
4. If the user provides candidate personal preferences from Step 1, deduplicate and merge them into `profile.md` (flag any conflicts before overwriting).
5. **Never run `git commit` or `git push` automatically.** Summarize key cross-module links and changes so the user can review and sync via `scripts/sync`.
