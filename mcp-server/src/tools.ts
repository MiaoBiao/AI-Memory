import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { searchMemory } from "./search.js";
import {
  getProjectSummary,
  listProjects,
  readCoreContext,
  readModuleMemory,
  saveMemory,
} from "./store.js";
import { buildWorkflowGuide } from "./workflows.js";

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const SAFE_WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

export function registerMemoryTools(server: McpServer, memoryRoot: string): void {
  server.registerTool(
    "get_core_context",
    {
      title: "Get Core Memory Context",
      description:
        "Read RULES.md, profile.md, and optionally a project's overview.md from the local shared memory repository.",
      inputSchema: {
        project: z
          .string()
          .optional()
          .describe("Optional project slug (e.g. 'example-app') to also include its overview.md"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ project }) => {
      const ctx = readCoreContext(memoryRoot, project);
      const sections: string[] = [
        `# Memory Repository: ${ctx.memoryRoot}`,
        `Available projects: ${ctx.projects.length > 0 ? ctx.projects.join(", ") : "(none)"}`,
      ];

      if (ctx.rules) {
        sections.push(`\n---\n## RULES.md\n\n${ctx.rules.trim()}`);
      }
      if (ctx.profile) {
        sections.push(`\n---\n## profile.md\n\n${ctx.profile.trim()}`);
      }
      if (project) {
        sections.push(
          ctx.projectOverview
            ? `\n---\n## projects/${project}/overview.md\n\n${ctx.projectOverview.trim()}`
            : `\n---\n(No overview.md found for project "${project}")`,
        );
      }

      return {
        content: [{ type: "text", text: sections.join("\n") }],
      };
    },
  );

  server.registerTool(
    "list_memory_index",
    {
      title: "List Memory Index",
      description:
        "List available projects and their module index (including last verified dates and related modules).",
      inputSchema: {
        project: z
          .string()
          .optional()
          .describe("Optional project slug. Omit to list all projects."),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ project }) => {
      const targetProjects = project ? [project] : listProjects(memoryRoot);
      const summaries = targetProjects.map((p) => getProjectSummary(memoryRoot, p));
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(summaries, null, 2),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_module_memory",
    {
      title: "Get Module Memory",
      description:
        "Read a specific module's long-term memory file and optionally auto-load its related modules from overview.md.",
      inputSchema: {
        project: z.string().describe("Project slug (e.g. 'example-app')"),
        module: z
          .string()
          .describe("Module filename, stem, or display name (e.g. 'auth', 'auth.md', or '认证与登录')"),
        include_related: z
          .boolean()
          .optional()
          .default(true)
          .describe("Whether to also return related modules listed in overview.md (default: true)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ project, module: moduleQuery, include_related }) => {
      const { primary, related } = readModuleMemory(
        memoryRoot,
        project,
        moduleQuery,
        include_related,
      );

      const parts: string[] = [
        `# Primary Module: ${primary.relativePath}`,
        `Last Verified: ${primary.lastVerified ?? "unknown"}`,
        `Related Modules: ${primary.relatedModules.length > 0 ? primary.relatedModules.join(", ") : "none"}`,
        "",
        primary.content.trim(),
      ];

      if (related.length > 0) {
        parts.push("\n---\n# Auto-Loaded Related Modules");
        for (const doc of related) {
          parts.push(
            `\n## ${doc.relativePath} (Last Verified: ${doc.lastVerified ?? "unknown"})\n\n${doc.content.trim()}`,
          );
        }
      }

      return {
        content: [{ type: "text", text: parts.join("\n") }],
      };
    },
  );

  server.registerTool(
    "search_memory",
    {
      title: "Search Memory",
      description:
        "Search across all local memory markdown files using bilingual (CJK + English) BM25 ranking.",
      inputSchema: {
        query: z.string().min(1).describe("Keywords, module concept, field name, or pitfall to search for"),
        project: z.string().optional().describe("Optional project slug to narrow search scope"),
        limit: z.number().int().min(1).max(25).optional().default(8).describe("Max results (default: 8)"),
        include_archive: z
          .boolean()
          .optional()
          .default(false)
          .describe("Include archive/ files in search (default: false)"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ query, project, limit, include_archive }) => {
      const results = searchMemory(memoryRoot, query, {
        project,
        limit,
        includeArchive: include_archive,
      });

      if (results.length === 0) {
        return {
          content: [{ type: "text", text: `No memory matches found for query: "${query}".` }],
        };
      }

      return {
        content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
      };
    },
  );

  server.registerTool(
    "save_memory",
    {
      title: "Save Memory",
      description:
        "Safely write/update a memory Markdown file with built-in secret blocking, file locking, UTF-8/LF normalization, and automatic Last Verified date stamping. Does NOT run git commit or git push.",
      inputSchema: {
        target_type: z
          .enum(["profile", "overview", "module", "archive"])
          .describe("Which memory layer to write"),
        project: z
          .string()
          .optional()
          .describe("Required for 'overview' and 'module'"),
        module: z
          .string()
          .optional()
          .describe("Module slug (without .md) — required for 'module'"),
        archive_name: z
          .string()
          .optional()
          .describe("Archive filename slug (without .md) — required for 'archive'"),
        content: z.string().min(1).describe("Full Markdown content to write"),
        update_verified_date: z
          .boolean()
          .optional()
          .default(true)
          .describe("Auto-update '最后核对：YYYY-MM-DD' on module files (default: true)"),
      },
      annotations: SAFE_WRITE_ANNOTATIONS,
    },
    async ({ target_type, project, module: moduleSlug, archive_name, content, update_verified_date }) => {
      const result = await saveMemory(memoryRoot, {
        targetType: target_type,
        project,
        module: moduleSlug,
        archiveName: archive_name,
        content,
        updateVerifiedDate: update_verified_date,
      });

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                status: "saved",
                ...result,
                note: "File written locally. Review and sync via scripts/sync.ps1 or scripts/sync.sh (no automatic git commit/push).",
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  server.registerTool(
    "get_workflow_guide",
    {
      title: "Get Workflow Guide",
      description:
        "Get complete self-contained rules, templates, and current context for AIMemory workflows without needing the user to provide a memory path. Call this immediately when the user asks to 整理旧记忆 / 建档 / 汇总项目 / 接手模块 / 新模块 / 沉淀 / bootstrap / consolidate / takeover / distill — especially in existing or older conversations.",
      inputSchema: {
        action: z
          .enum([
            "bootstrap_module",
            "consolidate_project",
            "takeover_module",
            "new_module",
            "distill_memory",
          ])
          .describe("Workflow action to execute"),
        project: z.string().optional().describe("Target project slug (e.g. 'example-app')"),
        module: z
          .string()
          .optional()
          .describe("Target module slug or display name (e.g. 'auth')"),
        task: z.string().optional().describe("Optional task description"),
      },
      annotations: READ_ONLY_ANNOTATIONS,
    },
    async ({ action, project, module: moduleQuery, task }) => {
      const text = buildWorkflowGuide(memoryRoot, action, {
        project,
        module: moduleQuery,
        task,
      });
      return {
        content: [{ type: "text", text }],
      };
    },
  );

  // Register MCP Prompts (exposed as slash commands in clients that support MCP Prompts)
  server.prompt(
    "bootstrap-module",
    "整理旧记忆 / 建档单模块：从当前对话或代码提炼单模块长期记忆并安全写入（不改 overview/profile）",
    {
      project: z.string().describe("Project slug (e.g. 'example-app')"),
      module: z.string().describe("Module slug (e.g. 'auth')"),
    },
    async ({ project, module: moduleSlug }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: buildWorkflowGuide(memoryRoot, "bootstrap_module", {
              project,
              module: moduleSlug,
            }),
          },
        },
      ],
    }),
  );

  server.prompt(
    "consolidate-project",
    "汇总项目总览、关联模块与个人偏好（结合现有模块记忆与只读代码结构更新 overview.md）",
    {
      project: z.string().describe("Project slug (e.g. 'example-app')"),
    },
    async ({ project }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: buildWorkflowGuide(memoryRoot, "consolidate_project", { project }),
          },
        },
      ],
    }),
  );

  server.prompt(
    "takeover-module",
    "接手开发已有模块：自动加载偏好、项目总览、目标模块及关联模块，检查 git 状态后先给方案",
    {
      project: z.string().describe("Project slug"),
      module: z.string().describe("Module filename, slug, or display name"),
      task: z.string().optional().describe("Task description"),
    },
    async ({ project, module: moduleQuery, task }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: buildWorkflowGuide(memoryRoot, "takeover_module", {
              project,
              module: moduleQuery,
              task,
            }),
          },
        },
      ],
    }),
  );

  server.prompt(
    "new-module",
    "开发全新模块：加载偏好与项目总览，检查 git 状态后先给表结构/接口/模块拆分方案",
    {
      project: z.string().describe("Project slug"),
      module: z.string().describe("New module name"),
      task: z.string().optional().describe("Task description"),
    },
    async ({ project, module: moduleName, task }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: buildWorkflowGuide(memoryRoot, "new_module", {
              project,
              module: moduleName,
              task,
            }),
          },
        },
      ],
    }),
  );

  server.prompt(
    "distill-memory",
    "收尾沉淀记忆：提炼本次对话的长期有效结论，查冲突覆写并刷新最后核对日期（不自动 commit/push）",
    {
      project: z.string().optional().describe("Optional project slug"),
      module: z.string().optional().describe("Optional module slug"),
    },
    async ({ project, module: moduleSlug }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: buildWorkflowGuide(memoryRoot, "distill_memory", {
              project,
              module: moduleSlug,
            }),
          },
        },
      ],
    }),
  );
}
