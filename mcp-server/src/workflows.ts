import fs from "node:fs";
import path from "node:path";
import { getProjectSummary, readCoreContext, readModuleMemory } from "./store.js";

export type WorkflowAction =
  | "bootstrap_module"
  | "consolidate_project"
  | "takeover_module"
  | "new_module"
  | "distill_memory";

export interface WorkflowOptions {
  project?: string;
  module?: string;
  task?: string;
}

function readOptionalFile(memoryRoot: string, relPath: string): string | null {
  const full = path.join(memoryRoot, relPath);
  if (!fs.existsSync(full)) return null;
  return fs.readFileSync(full, "utf8");
}

const DEFAULT_BOOTSTRAP_MODULE_STEPS = `## Step 1: Bootstrap Single Module Memory (建档单模块)
1. Extract ONLY long-term reusable knowledge from this conversation/codebase: responsibilities & boundaries, key design decisions, external APIs/contracts, and recurring pitfalls.
2. Strictly exclude one-time error logs, debug transcripts, drafts, short-term branch TODOs/progress, and any secrets/tokens/passwords/internal URLs/PII.
3. Call \`save_memory\` with \`target_type: "module"\` to create or update \`projects/<project>/modules/<module>.md\` (it automatically checks for secrets and updates \`最后核对：YYYY-MM-DD\`). Compare with any existing content first and overwrite/retire superseded rules instead of keeping contradictions.
4. Do NOT modify \`overview.md\` or \`profile.md\` during single-module extraction; list candidate cross-module conventions or personal preferences concisely at the end of your reply.
5. Never run \`git commit\` or \`git push\`.`;

const DEFAULT_CONSOLIDATE_PROJECT_STEPS = `## Step 2: Consolidate Project Overview & Related Modules (汇总项目)
1. Review all existing module files under \`projects/<project>/modules/\` (use \`list_memory_index\` / \`get_module_memory\`) and cross-check the codebase structure read-only.
2. Create or update \`projects/<project>/overview.md\` via \`save_memory\` (\`target_type: "overview"\`) with Architecture & Tech Stack, Cross-Module Conventions, and the Module Index table.
3. Fill the Related Modules / 关联模块 column with restraint: 1–4 direct strong couplings per row; do NOT mechanically add generic auth/RBAC to every row; keep \`—\` for standalone modules; keep mutual links consistent.
4. If the user provides candidate personal preferences, deduplicate and merge them into \`profile.md\` via \`save_memory\` (\`target_type: "profile"\`), flagging conflicts first.
5. Never run \`git commit\` or \`git push\`.`;

/**
 * Build a self-contained workflow instruction payload so even an OLD conversation
 * that never loaded AGENTS.md/RULES.md gets the exact rules, templates, and context
 * in a single MCP tool or prompt call — with zero local path needed from the user.
 */
export function buildWorkflowGuide(
  memoryRoot: string,
  action: WorkflowAction,
  options: WorkflowOptions = {},
): string {
  const core = readCoreContext(memoryRoot, options.project);
  const bootstrapGuide = readOptionalFile(memoryRoot, path.join("guides", "bootstrap.md"));
  const moduleTemplate = readOptionalFile(
    memoryRoot,
    path.join("projects", "_template", "modules", "_module-template.md"),
  );
  const overviewTemplate = readOptionalFile(
    memoryRoot,
    path.join("projects", "_template", "overview.md"),
  );

  const sections: string[] = [
    `# AIMemory Workflow: ${action}`,
    `Memory Root: ${core.memoryRoot}`,
    `Available Projects: ${core.projects.length > 0 ? core.projects.join(", ") : "(none)"}`,
  ];

  if (options.project) sections.push(`Target Project: ${options.project}`);
  if (options.module) sections.push(`Target Module: ${options.module}`);
  if (options.task) sections.push(`Task: ${options.task}`);

  if (action === "bootstrap_module") {
    sections.push(
      "\n---\n## Execution Instructions\n",
      bootstrapGuide ? bootstrapGuide.trim() : DEFAULT_BOOTSTRAP_MODULE_STEPS,
    );
    if (moduleTemplate) {
      sections.push(`\n---\n## Module Template\n\n${moduleTemplate.trim()}`);
    }
    if (options.project && options.module) {
      try {
        const existing = readModuleMemory(memoryRoot, options.project, options.module, false);
        sections.push(
          `\n---\n## Existing Module Content (${existing.primary.relativePath} — check for conflicts before updating)\n\n${existing.primary.content.trim()}`,
        );
      } catch {
        sections.push(
          `\n---\n(No existing module file found for "${options.project}/${options.module}" yet; creating a new one.)`,
        );
      }
    }
  } else if (action === "consolidate_project") {
    sections.push(
      "\n---\n## Execution Instructions\n",
      bootstrapGuide ? bootstrapGuide.trim() : DEFAULT_CONSOLIDATE_PROJECT_STEPS,
    );
    if (overviewTemplate) {
      sections.push(`\n---\n## Overview Template\n\n${overviewTemplate.trim()}`);
    }
    if (options.project) {
      try {
        const summary = getProjectSummary(memoryRoot, options.project);
        sections.push(
          `\n---\n## Current Module Index for ${summary.project} (${summary.moduleCount} modules)\n\n${JSON.stringify(summary.modules, null, 2)}`,
        );
      } catch {
        // ignore if project directory doesn't exist yet
      }
    }
    if (core.projectOverview) {
      sections.push(`\n---\n## Current overview.md\n\n${core.projectOverview.trim()}`);
    }
  } else if (action === "takeover_module") {
    sections.push(
      "\n---\n## Execution Instructions (接手已有模块)",
      "1. Follow RULES.md, profile.md, overview.md, and the module memory loaded below.",
      "2. Run a read-only check on the target code repo's `git status` and current branch (preserve unrelated changes).",
      "3. Present your understanding, affected files, and plan first; WAIT for user confirmation before editing code.",
    );
    if (core.projectOverview) {
      sections.push(`\n---\n## projects/${options.project}/overview.md\n\n${core.projectOverview.trim()}`);
    }
    if (options.project && options.module) {
      try {
        const loaded = readModuleMemory(memoryRoot, options.project, options.module, true);
        sections.push(
          `\n---\n## Primary Module (${loaded.primary.relativePath})\n\n${loaded.primary.content.trim()}`,
        );
        for (const rel of loaded.related) {
          sections.push(
            `\n---\n## Related Module (${rel.relativePath})\n\n${rel.content.trim()}`,
          );
        }
      } catch (err) {
        sections.push(
          `\n---\n(Could not auto-load module "${options.module}": ${err instanceof Error ? err.message : String(err)})`,
        );
      }
    }
  } else if (action === "new_module") {
    sections.push(
      "\n---\n## Execution Instructions (开发全新模块)",
      "1. Follow RULES.md, profile.md, and overview.md below, and inspect similar standard modules in the target repo.",
      "2. Run a read-only check on the target code repo's `git status` and current branch (preserve unrelated changes).",
      "3. Present your schema/API/module structure proposal first; WAIT for user confirmation before coding.",
    );
    if (core.projectOverview) {
      sections.push(`\n---\n## projects/${options.project}/overview.md\n\n${core.projectOverview.trim()}`);
    }
  } else if (action === "distill_memory") {
    sections.push(
      "\n---\n## Execution Instructions (收尾沉淀记忆)",
      "1. Distill ONLY durable, reusable conclusions from this conversation (filter out error logs, drafts, short-term branch TODOs, and any secrets).",
      "2. Read the target memory file first, resolve conflicts by replacing/removing superseded entries (never leave contradictory rules side-by-side).",
      "3. Write updates using `save_memory` (auto-stamps `最后核对：YYYY-MM-DD` and enforces secret blocking).",
      "4. Summarize what was added, updated, or retired. Never run `git commit` or `git push`.",
    );
    if (options.project && options.module) {
      try {
        const existing = readModuleMemory(memoryRoot, options.project, options.module, false);
        sections.push(
          `\n---\n## Existing Module Content (${existing.primary.relativePath})\n\n${existing.primary.content.trim()}`,
        );
      } catch {
        // ignore
      }
    }
  }

  if (core.rules) {
    sections.push(`\n---\n## RULES.md\n\n${core.rules.trim()}`);
  }
  if (core.profile) {
    sections.push(`\n---\n## profile.md\n\n${core.profile.trim()}`);
  }

  return sections.join("\n");
}
