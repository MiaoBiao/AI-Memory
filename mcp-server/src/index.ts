#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { registerMemoryTools } from "./tools.js";

function parseMemoryRoot(argv: string[]): string {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--root" || arg === "--memory-root") {
      const next = argv[i + 1];
      if (!next) {
        throw new Error(`Missing directory path after ${arg}`);
      }
      return path.resolve(next);
    }
    if (arg.startsWith("--root=")) {
      return path.resolve(arg.slice("--root=".length));
    }
    if (arg.startsWith("--memory-root=")) {
      return path.resolve(arg.slice("--memory-root=".length));
    }
  }

  if (process.env.AGENT_MEMORY_ROOT) {
    return path.resolve(process.env.AGENT_MEMORY_ROOT);
  }
  if (process.env.AI_MEMORY_ROOT) {
    return path.resolve(process.env.AI_MEMORY_ROOT);
  }

  throw new Error(
    "Memory repository root not specified. Pass --root <path> or set AGENT_MEMORY_ROOT.",
  );
}

async function main(): Promise<void> {
  const memoryRoot = parseMemoryRoot(process.argv.slice(2));
  if (!fs.existsSync(memoryRoot) || !fs.statSync(memoryRoot).isDirectory()) {
    throw new Error(`Memory root does not exist or is not a directory: ${memoryRoot}`);
  }

  const server = new McpServer({
    name: "ai-memory-mcp",
    version: "0.1.0",
  });

  registerMemoryTools(server, memoryRoot);

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`[ai-memory-mcp] Running on stdio with memory root: ${memoryRoot}`);
}

main().catch((err) => {
  console.error(`[ai-memory-mcp] Fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
