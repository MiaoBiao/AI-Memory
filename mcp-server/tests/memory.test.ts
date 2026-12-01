import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { searchMemory } from "../src/search.js";
import { resolveSafePath, scanForSecrets } from "../src/security.js";
import {
  getProjectSummary,
  parseOverviewTable,
  readCoreContext,
  readModuleMemory,
  saveMemory,
} from "../src/store.js";
import { registerMemoryTools } from "../src/tools.js";
import { buildWorkflowGuide } from "../src/workflows.js";

describe("AIMemory MCP Server core", () => {
  let tmpRoot: string;

  before(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ai-memory-test-"));
    fs.mkdirSync(path.join(tmpRoot, "projects", "demo", "modules"), { recursive: true });
    fs.mkdirSync(path.join(tmpRoot, "archive"), { recursive: true });

    fs.writeFileSync(path.join(tmpRoot, "RULES.md"), "# Top Rules\n- Never store secrets.\n", "utf8");
    fs.writeFileSync(path.join(tmpRoot, "profile.md"), "# Profile\n- Prefer concise Chinese replies.\n", "utf8");
    fs.writeFileSync(
      path.join(tmpRoot, "projects", "demo", "overview.md"),
      [
        "# demo 项目概览",
        "",
        "## 模块索引",
        "",
        "| 模块名 | 记忆文件 | 职责简述 | 关联模块 |",
        "| --- | --- | --- | --- |",
        "| 认证与登录 | [auth.md](modules/auth.md) | 登录与令牌 | `billing.md` |",
        "| 计费订阅 | [billing.md](modules/billing.md) | 订阅与账单 | `auth.md` |",
        "",
      ].join("\n"),
      "utf8",
    );

    fs.writeFileSync(
      path.join(tmpRoot, "projects", "demo", "modules", "auth.md"),
      [
        "# 认证与登录 模块记忆",
        "",
        "> 适用范围：仅记录稳定设计。",
        "> 最后核对：2026-01-10",
        "",
        "## 关键设计决策",
        "- JWT access token expires in 15 minutes; refresh token rotates on reuse.",
        "- 钉钉免登仅匹配已有业务身份，不自动注册。",
        "",
      ].join("\n"),
      "utf8",
    );

    fs.writeFileSync(
      path.join(tmpRoot, "projects", "demo", "modules", "billing.md"),
      [
        "# 计费订阅 模块记忆",
        "",
        "> 适用范围：仅记录稳定设计。",
        "> 最后核对：2026-01-11",
        "",
        "## 已知坑点",
        "- Stripe webhook 验签必须使用原始 raw body，不能先经过 JSON 解析。",
        "",
      ].join("\n"),
      "utf8",
    );

    fs.writeFileSync(
      path.join(tmpRoot, "archive", "old-decision.md"),
      "# Old Decision\n- Legacy XML gateway deprecated in 2025.\n",
      "utf8",
    );
  });

  after(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("parses overview module tables with related modules", () => {
    const overview = fs.readFileSync(path.join(tmpRoot, "projects", "demo", "overview.md"), "utf8");
    const rows = parseOverviewTable(overview);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].fileName, "auth.md");
    assert.deepEqual(rows[0].relatedModules, ["billing.md"]);
  });

  it("reads core context and project summary", () => {
    const core = readCoreContext(tmpRoot, "demo");
    assert.ok(core.rules?.includes("Top Rules"));
    assert.ok(core.profile?.includes("concise Chinese"));
    assert.ok(core.projectOverview?.includes("demo 项目概览"));
    assert.deepEqual(core.projects, ["demo"]);

    const summary = getProjectSummary(tmpRoot, "demo");
    assert.equal(summary.moduleCount, 2);
    assert.equal(summary.modules[0].lastVerified, "2026-01-10");
  });

  it("loads a module by Chinese display name and auto-loads related modules", () => {
    const { primary, related } = readModuleMemory(tmpRoot, "demo", "认证与登录", true);
    assert.equal(primary.fileName, "auth.md");
    assert.equal(related.length, 1);
    assert.equal(related[0].fileName, "billing.md");
  });

  it("ranks bilingual Chinese and English queries with BM25 and respects archive flag", () => {
    const zhHits = searchMemory(tmpRoot, "钉钉免登", { project: "demo" });
    assert.ok(zhHits.length > 0);
    assert.equal(zhHits[0].module, "auth.md");

    const enHits = searchMemory(tmpRoot, "Stripe webhook raw body", { project: "demo" });
    assert.ok(enHits.length > 0);
    assert.equal(enHits[0].module, "billing.md");

    const hiddenArchive = searchMemory(tmpRoot, "Legacy XML gateway");
    assert.equal(hiddenArchive.length, 0);

    const withArchive = searchMemory(tmpRoot, "Legacy XML gateway", { includeArchive: true });
    assert.equal(withArchive.length, 1);
    assert.equal(withArchive[0].scope, "archive");
  });

  it("blocks path traversal and sensitive filenames", () => {
    assert.throws(() => resolveSafePath(tmpRoot, "../outside.md"), /escapes memory root/i);
    assert.throws(() => resolveSafePath(tmpRoot, ".env"), /Blocked sensitive/i);
    assert.throws(() => resolveSafePath(tmpRoot, ".git/config"), /Blocked sensitive/i);
  });

  it("blocks secrets on save_memory and stamps Last Verified date on clean writes", async () => {
    const secretContent = "# Bad\napi_key = \"sk-1234567890abcdefghijklmnop\"\n";
    assert.ok(scanForSecrets(secretContent).length > 0);

    await assert.rejects(
      () =>
        saveMemory(tmpRoot, {
          targetType: "module",
          project: "demo",
          module: "secret-test",
          content: secretContent,
        }),
      /Write blocked by secret scanner/i,
    );

    const saved = await saveMemory(tmpRoot, {
      targetType: "module",
      project: "demo",
      module: "notifications",
      content: "# 通知模块\r\n\r\n> 适用范围：仅记录稳定设计。\r\n\r\n- 异步重试最多 3 次。",
    });

    assert.equal(saved.relativePath, "projects/demo/modules/notifications.md");
    assert.match(saved.lastVerified ?? "", /^\d{4}-\d{2}-\d{2}$/);

    const diskContent = fs.readFileSync(
      path.join(tmpRoot, "projects", "demo", "modules", "notifications.md"),
      "utf8",
    );
    assert.equal(diskContent.includes("\r\n"), false);
    assert.ok(diskContent.includes(`> 最后核对：${saved.lastVerified}`));
  });

  it("builds self-contained workflow guides for bootstrap, consolidate, and takeover", () => {
    const boot = buildWorkflowGuide(tmpRoot, "bootstrap_module", {
      project: "demo",
      module: "auth",
    });
    assert.ok(boot.includes("bootstrap_module"));
    assert.ok(boot.includes("RULES.md"));
    assert.ok(boot.includes("Existing Module Content"));

    const consolidate = buildWorkflowGuide(tmpRoot, "consolidate_project", {
      project: "demo",
    });
    assert.ok(consolidate.includes("Current Module Index for demo"));
    assert.ok(consolidate.includes("billing.md"));

    const takeover = buildWorkflowGuide(tmpRoot, "takeover_module", {
      project: "demo",
      module: "认证与登录",
      task: "refresh token rotation",
    });
    assert.ok(takeover.includes("Primary Module (projects/demo/modules/auth.md)"));
    assert.ok(takeover.includes("Related Module (projects/demo/modules/billing.md)"));
  });

  it("exposes all 6 MCP tools with explicit boolean annotations and handles end-to-end calls", async () => {
    const server = new McpServer({ name: "ai-memory-test", version: "0.1.0" });
    registerMemoryTools(server, tmpRoot);

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-client", version: "0.1.0" });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      const { tools } = await client.listTools();
      const toolNames = tools.map((t) => t.name).sort();
      assert.deepEqual(toolNames, [
        "get_core_context",
        "get_module_memory",
        "get_workflow_guide",
        "list_memory_index",
        "save_memory",
        "search_memory",
      ]);

      for (const tool of tools) {
        assert.equal(typeof tool.annotations?.readOnlyHint, "boolean", `${tool.name} readOnlyHint`);
        assert.equal(typeof tool.annotations?.destructiveHint, "boolean", `${tool.name} destructiveHint`);
        assert.equal(typeof tool.annotations?.idempotentHint, "boolean", `${tool.name} idempotentHint`);
        assert.equal(typeof tool.annotations?.openWorldHint, "boolean", `${tool.name} openWorldHint`);
        assert.equal(tool.annotations?.openWorldHint, false, `${tool.name} openWorldHint=false`);
        assert.equal(tool.annotations?.destructiveHint, false, `${tool.name} destructiveHint=false`);
        if (tool.name === "save_memory") {
          assert.equal(tool.annotations?.readOnlyHint, false);
        } else {
          assert.equal(tool.annotations?.readOnlyHint, true);
        }
      }

      const textOf = (res: Awaited<ReturnType<typeof client.callTool>>): string => {
        const content = res.content as Array<{ type: string; text?: string }>;
        return content.map((c) => c.text ?? "").join("\n");
      };

      const coreRes = await client.callTool({ name: "get_core_context", arguments: { project: "demo" } });
      assert.ok(textOf(coreRes).includes("demo 项目概览"));

      const indexRes = await client.callTool({ name: "list_memory_index", arguments: { project: "demo" } });
      assert.ok(textOf(indexRes).includes("auth.md"));

      const modRes = await client.callTool({
        name: "get_module_memory",
        arguments: { project: "demo", module: "auth", include_related: true },
      });
      assert.ok(textOf(modRes).includes("billing.md"));

      const searchRes = await client.callTool({
        name: "search_memory",
        arguments: { query: "钉钉免登", project: "demo", limit: 3 },
      });
      assert.ok(textOf(searchRes).includes("auth.md"));

      const guideRes = await client.callTool({
        name: "get_workflow_guide",
        arguments: { action: "distill_memory", project: "demo", module: "auth" },
      });
      assert.ok(textOf(guideRes).includes("distill_memory"));

      const saveRes = await client.callTool({
        name: "save_memory",
        arguments: {
          target_type: "module",
          project: "demo",
          module: "mcp-e2e",
          content: "# MCP E2E Module\n\n> 适用范围：端到端测试。\n\n- Verified via MCP client.\n",
        },
      });
      assert.ok(textOf(saveRes).includes("projects/demo/modules/mcp-e2e.md"));
    } finally {
      await Promise.all([client.close(), server.close()]);
    }
  });
});
