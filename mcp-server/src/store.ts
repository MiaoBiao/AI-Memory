import fs from "node:fs";
import path from "node:path";
import { assertSafeSlug, resolveSafePath, scanForSecrets } from "./security.js";

export interface ModuleIndexEntry {
  displayName: string;
  fileName: string;
  summary: string;
  relatedModules: string[];
}

export interface ModuleDocument {
  project: string;
  fileName: string;
  relativePath: string;
  title: string;
  lastVerified: string | null;
  relatedModules: string[];
  content: string;
}

export interface ProjectSummary {
  project: string;
  hasOverview: boolean;
  moduleCount: number;
  modules: Array<{
    fileName: string;
    displayName: string;
    summary: string;
    lastVerified: string | null;
    relatedModules: string[];
  }>;
}

export interface SaveMemoryOptions {
  targetType: "profile" | "overview" | "module" | "archive";
  project?: string;
  module?: string;
  archiveName?: string;
  content: string;
  updateVerifiedDate?: boolean;
}

export interface SaveMemoryResult {
  relativePath: string;
  bytesWritten: number;
  lastVerified: string | null;
}

function readUtf8IfExists(filePath: string): string | null {
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, "utf8");
}

export function extractTitle(markdown: string, fallback: string): string {
  const m = markdown.match(/^#\s+(.+)$/m);
  return m ? m[1].trim() : fallback;
}

export function extractLastVerified(markdown: string): string | null {
  const m = markdown.match(/^>\s*(?:最后核对|Last Verified)\s*[:：]\s*(\d{4}-\d{2}-\d{2})\s*$/im);
  return m ? m[1] : null;
}

/**
 * Parse the module index Markdown table inside `projects/<project>/overview.md`.
 * Supports both 3-column and 4-column tables (with Related Modules / 关联模块).
 */
export function parseOverviewTable(overviewMarkdown: string): ModuleIndexEntry[] {
  const entries: ModuleIndexEntry[] = [];
  const lines = overviewMarkdown.split(/\r?\n/);

  let inTable = false;
  let headerParsed = false;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line.startsWith("|")) {
      if (inTable && headerParsed) {
        // End of the current table; keep scanning in case module table is later
        inTable = false;
        headerParsed = false;
      }
      continue;
    }

    const cells = line
      .slice(1, line.endsWith("|") ? -1 : undefined)
      .split("|")
      .map((c) => c.trim());

    if (cells.length < 3) continue;

    // Separator row like | --- | --- |
    if (cells.every((c) => /^:?-{3,}:?$/.test(c))) {
      headerParsed = true;
      continue;
    }

    // Header row detection
    if (!inTable && /模块|module/i.test(cells[0]) && /文件|file/i.test(cells[1])) {
      inTable = true;
      continue;
    }

    if (!inTable || !headerParsed) continue;

    const displayName = cells[0];
    const fileCell = cells[1];
    const summary = cells[2] ?? "";
    const relatedCell = cells[3] ?? "";

    // Extract filename from `[foo.md](modules/foo.md)` or `` `modules/foo.md` `` or `foo.md`
    const linkMatch = fileCell.match(/\[([^\]]+\.md)\]\([^)]+\)/i) || fileCell.match(/([a-zA-Z0-9._-]+\.md)/i);
    if (!linkMatch) continue;
    const fileName = path.basename(linkMatch[1]);

    const relatedModules: string[] = [];
    if (relatedCell && relatedCell !== "—" && relatedCell !== "-") {
      const mdMatches = relatedCell.match(/[a-zA-Z0-9._-]+\.md/gi);
      if (mdMatches) {
        for (const m of mdMatches) {
          const base = path.basename(m);
          if (!relatedModules.includes(base)) {
            relatedModules.push(base);
          }
        }
      }
    }

    entries.push({ displayName, fileName, summary, relatedModules });
  }

  return entries;
}

export function listProjects(memoryRoot: string): string[] {
  const projectsDir = path.join(memoryRoot, "projects");
  if (!fs.existsSync(projectsDir)) return [];
  return fs
    .readdirSync(projectsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_") && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();
}

export function getProjectSummary(memoryRoot: string, project: string): ProjectSummary {
  const safeProject = assertSafeSlug(project, "project");
  const overviewPath = resolveSafePath(memoryRoot, path.join("projects", safeProject, "overview.md"));
  const overviewContent = readUtf8IfExists(overviewPath);
  const indexEntries = overviewContent ? parseOverviewTable(overviewContent) : [];
  const indexMap = new Map(indexEntries.map((e) => [e.fileName.toLowerCase(), e]));

  const modulesDir = path.join(memoryRoot, "projects", safeProject, "modules");
  const diskFiles = fs.existsSync(modulesDir)
    ? fs
        .readdirSync(modulesDir, { withFileTypes: true })
        .filter((f) => f.isFile() && f.name.endsWith(".md") && !f.name.startsWith("_"))
        .map((f) => f.name)
        .sort()
    : [];

  const modules = diskFiles.map((fileName) => {
    const fullPath = resolveSafePath(memoryRoot, path.join("projects", safeProject, "modules", fileName));
    const content = readUtf8IfExists(fullPath) ?? "";
    const meta = indexMap.get(fileName.toLowerCase());
    return {
      fileName,
      displayName: meta?.displayName ?? extractTitle(content, fileName.replace(/\.md$/i, "")),
      summary: meta?.summary ?? "",
      lastVerified: extractLastVerified(content),
      relatedModules: meta?.relatedModules ?? [],
    };
  });

  return {
    project: safeProject,
    hasOverview: overviewContent !== null,
    moduleCount: modules.length,
    modules,
  };
}

export function readCoreContext(
  memoryRoot: string,
  project?: string,
): {
  memoryRoot: string;
  rules: string | null;
  profile: string | null;
  projectOverview: string | null;
  projects: string[];
} {
  const rulesPath = resolveSafePath(memoryRoot, "RULES.md");
  const profilePath = resolveSafePath(memoryRoot, "profile.md");
  let projectOverview: string | null = null;

  if (project) {
    const safeProject = assertSafeSlug(project, "project");
    const overviewPath = resolveSafePath(memoryRoot, path.join("projects", safeProject, "overview.md"));
    projectOverview = readUtf8IfExists(overviewPath);
  }

  return {
    memoryRoot: path.resolve(memoryRoot),
    rules: readUtf8IfExists(rulesPath),
    profile: readUtf8IfExists(profilePath),
    projectOverview,
    projects: listProjects(memoryRoot),
  };
}

export function readModuleMemory(
  memoryRoot: string,
  project: string,
  moduleQuery: string,
  includeRelated = true,
): {
  primary: ModuleDocument;
  related: ModuleDocument[];
} {
  const summary = getProjectSummary(memoryRoot, project);
  const normalizedQuery = moduleQuery.trim().toLowerCase();
  const normalizedNoExt = normalizedQuery.replace(/\.md$/i, "");

  // Match by exact filename, stem, displayName, or substring
  let matched =
    summary.modules.find((m) => m.fileName.toLowerCase() === normalizedQuery) ||
    summary.modules.find((m) => m.fileName.replace(/\.md$/i, "").toLowerCase() === normalizedNoExt) ||
    summary.modules.find((m) => m.displayName.toLowerCase() === normalizedQuery) ||
    summary.modules.find(
      (m) =>
        m.displayName.toLowerCase().includes(normalizedQuery) ||
        m.fileName.toLowerCase().includes(normalizedNoExt),
    );

  if (!matched) {
    const available = summary.modules.map((m) => `${m.displayName} (${m.fileName})`).join(", ");
    throw new Error(
      `Module "${moduleQuery}" not found in project "${summary.project}". Available: ${available || "(none)"}`,
    );
  }

  const loadDoc = (fileName: string): ModuleDocument | null => {
    const relPath = path.posix.join("projects", summary.project, "modules", fileName);
    const fullPath = resolveSafePath(memoryRoot, relPath);
    const content = readUtf8IfExists(fullPath);
    if (content === null) return null;
    const meta = summary.modules.find((m) => m.fileName.toLowerCase() === fileName.toLowerCase());
    return {
      project: summary.project,
      fileName,
      relativePath: relPath,
      title: extractTitle(content, meta?.displayName ?? fileName),
      lastVerified: extractLastVerified(content),
      relatedModules: meta?.relatedModules ?? [],
      content,
    };
  };

  const primary = loadDoc(matched.fileName);
  if (!primary) {
    throw new Error(`Failed to read module file: ${matched.fileName}`);
  }

  const related: ModuleDocument[] = [];
  if (includeRelated && primary.relatedModules.length > 0) {
    for (const relFile of primary.relatedModules) {
      if (relFile.toLowerCase() === primary.fileName.toLowerCase()) continue;
      const doc = loadDoc(relFile);
      if (doc) related.push(doc);
    }
  }

  return { primary, related };
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function upsertVerifiedDate(markdown: string, dateStr: string): string {
  const lf = markdown.replace(/\r\n/g, "\n");
  if (/^>\s*(?:最后核对|Last Verified)\s*[:：]\s*.*$/im.test(lf)) {
    return lf.replace(/^(>\s*(?:最后核对|Last Verified)\s*[:：]\s*).*$/im, `$1${dateStr}`);
  }
  if (/^>\s*适用范围[:：].*$/m.test(lf)) {
    return lf.replace(/^(>\s*适用范围[:：].*)$/m, `$1\n> 最后核对：${dateStr}`);
  }
  if (/^#\s+.+$/m.test(lf)) {
    return lf.replace(/^(#\s+.+)$/m, `$1\n\n> 最后核对：${dateStr}`);
  }
  return `> 最后核对：${dateStr}\n\n${lf}`;
}

async function withFileLock<T>(targetPath: string, fn: () => T): Promise<T> {
  const lockPath = `${targetPath}.lock`;
  const maxAttempts = 20;
  const delayMs = 50;

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const fd = fs.openSync(lockPath, "wx");
      fs.writeSync(fd, `${process.pid}\n${Date.now()}\n`);
      fs.closeSync(fd);
      try {
        return fn();
      } finally {
        try {
          fs.unlinkSync(lockPath);
        } catch {
          // ignore cleanup failure
        }
      }
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code !== "EEXIST") throw err;

      // Recover stale lock older than 15 seconds
      try {
        const stat = fs.statSync(lockPath);
        if (Date.now() - stat.mtimeMs > 15_000) {
          fs.unlinkSync(lockPath);
          continue;
        }
      } catch {
        continue;
      }

      await new Promise((r) => setTimeout(r, delayMs));
    }
  }

  throw new Error(`Timed out waiting for lock on ${path.basename(targetPath)}`);
}

/**
 * Safely write memory markdown with secret scanning, cross-process locking,
 * UTF-8 + LF normalization, atomic rename, and automatic verification date updates.
 */
export async function saveMemory(
  memoryRoot: string,
  options: SaveMemoryOptions,
): Promise<SaveMemoryResult> {
  let relativePath: string;
  if (options.targetType === "profile") {
    relativePath = "profile.md";
  } else if (options.targetType === "overview") {
    if (!options.project) throw new Error("`project` is required when targetType is 'overview'");
    const p = assertSafeSlug(options.project, "project");
    relativePath = path.posix.join("projects", p, "overview.md");
  } else if (options.targetType === "module") {
    if (!options.project || !options.module) {
      throw new Error("`project` and `module` are required when targetType is 'module'");
    }
    const p = assertSafeSlug(options.project, "project");
    const m = assertSafeSlug(options.module, "module");
    relativePath = path.posix.join("projects", p, "modules", `${m}.md`);
  } else {
    if (!options.archiveName) {
      throw new Error("`archiveName` is required when targetType is 'archive'");
    }
    const a = assertSafeSlug(options.archiveName, "archiveName");
    relativePath = path.posix.join("archive", `${a}.md`);
  }

  const findings = scanForSecrets(options.content, relativePath);
  if (findings.length > 0) {
    const details = findings.map((f) => `[${f.rule}] ${f.preview}`).join("; ");
    throw new Error(`Write blocked by secret scanner: ${details}`);
  }

  const fullPath = resolveSafePath(memoryRoot, relativePath);
  let normalized = options.content.replace(/\r\n/g, "\n");
  if (!normalized.endsWith("\n")) normalized += "\n";

  const shouldStampDate =
    options.updateVerifiedDate !== false && options.targetType === "module";
  const today = getTodayDateString();
  if (shouldStampDate) {
    normalized = upsertVerifiedDate(normalized, today);
  }

  await withFileLock(fullPath, () => {
    const tmpPath = `${fullPath}.tmp.${process.pid}.${Date.now()}`;
    fs.writeFileSync(tmpPath, normalized, { encoding: "utf8" });
    fs.renameSync(tmpPath, fullPath);
  });

  return {
    relativePath,
    bytesWritten: Buffer.byteLength(normalized, "utf8"),
    lastVerified: extractLastVerified(normalized),
  };
}
