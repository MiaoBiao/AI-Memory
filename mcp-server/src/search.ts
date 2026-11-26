import fs from "node:fs";
import path from "node:path";
import {
  extractLastVerified,
  extractTitle,
  getProjectSummary,
  listProjects,
} from "./store.js";

export interface SearchResultItem {
  relativePath: string;
  scope: "rules" | "profile" | "overview" | "module" | "archive";
  project: string | null;
  module: string | null;
  title: string;
  lastVerified: string | null;
  relatedModules: string[];
  score: number;
  snippets: string[];
}

interface IndexedDoc {
  relativePath: string;
  scope: SearchResultItem["scope"];
  project: string | null;
  module: string | null;
  title: string;
  lastVerified: string | null;
  relatedModules: string[];
  headingsText: string;
  content: string;
  lines: string[];
}

/**
 * Zero-dependency bilingual tokenizer:
 * - Latin/alphanumeric/identifier words (lowercased, plus sub-parts split on `_`, `-`, `.`)
 * - CJK bigrams + unigrams for accurate Chinese phrase & keyword retrieval
 */
export function tokenize(text: string): string[] {
  const tokens: string[] = [];
  const lower = text.toLowerCase();

  // Extract Latin/code words
  const latinMatches = lower.match(/[a-z0-9][a-z0-9_.-]*/g);
  if (latinMatches) {
    for (const w of latinMatches) {
      tokens.push(w);
      if (/[_.-]/.test(w)) {
        for (const part of w.split(/[_.-]+/)) {
          if (part.length >= 2) tokens.push(part);
        }
      }
    }
  }

  // Extract CJK sequences -> bigrams + unigrams
  const cjkRuns = lower.match(/[\u4e00-\u9fff]+/g);
  if (cjkRuns) {
    for (const run of cjkRuns) {
      for (let i = 0; i < run.length; i++) {
        tokens.push(run[i]);
        if (i + 1 < run.length) {
          tokens.push(run.slice(i, i + 2));
        }
      }
    }
  }

  return tokens;
}

function collectDocuments(
  memoryRoot: string,
  projectFilter?: string,
  includeArchive = false,
): IndexedDoc[] {
  const docs: IndexedDoc[] = [];

  const pushFile = (
    fullPath: string,
    relativePath: string,
    scope: IndexedDoc["scope"],
    project: string | null,
    moduleName: string | null,
    relatedModules: string[] = [],
  ) => {
    if (!fs.existsSync(fullPath)) return;
    const content = fs.readFileSync(fullPath, "utf8");
    const lines = content.split(/\r?\n/);
    const headingsText = lines
      .filter((l) => /^#{1,6}\s+/.test(l))
      .map((l) => l.replace(/^#{1,6}\s+/, ""))
      .join(" ");

    docs.push({
      relativePath,
      scope,
      project,
      module: moduleName,
      title: extractTitle(content, path.basename(relativePath, ".md")),
      lastVerified: extractLastVerified(content),
      relatedModules,
      headingsText,
      content,
      lines,
    });
  };

  if (!projectFilter) {
    pushFile(path.join(memoryRoot, "RULES.md"), "RULES.md", "rules", null, null);
    pushFile(path.join(memoryRoot, "profile.md"), "profile.md", "profile", null, null);
  }

  const projects = projectFilter ? [projectFilter] : listProjects(memoryRoot);
  for (const proj of projects) {
    const overviewFull = path.join(memoryRoot, "projects", proj, "overview.md");
    pushFile(overviewFull, `projects/${proj}/overview.md`, "overview", proj, null);

    try {
      const summary = getProjectSummary(memoryRoot, proj);
      for (const m of summary.modules) {
        const modFull = path.join(memoryRoot, "projects", proj, "modules", m.fileName);
        pushFile(
          modFull,
          `projects/${proj}/modules/${m.fileName}`,
          "module",
          proj,
          m.fileName,
          m.relatedModules,
        );
      }
    } catch {
      // ignore missing/invalid project directory
    }
  }

  if (includeArchive) {
    const archiveDir = path.join(memoryRoot, "archive");
    if (fs.existsSync(archiveDir)) {
      for (const entry of fs.readdirSync(archiveDir, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith(".md")) {
          pushFile(
            path.join(archiveDir, entry.name),
            `archive/${entry.name}`,
            "archive",
            null,
            entry.name,
          );
        }
      }
    }
  }

  return docs;
}

function buildSnippets(doc: IndexedDoc, queryTokens: Set<string>, rawQuery: string): string[] {
  const scoredLines: Array<{ idx: number; score: number; text: string }> = [];
  const lowerQuery = rawQuery.trim().toLowerCase();

  for (let i = 0; i < doc.lines.length; i++) {
    const line = doc.lines[i].trim();
    if (!line || line.startsWith("> 适用范围") || line.startsWith("> 最后核对")) continue;

    let lineScore = 0;
    const lowerLine = line.toLowerCase();
    if (lowerQuery.length >= 2 && lowerLine.includes(lowerQuery)) {
      lineScore += 6;
    }

    const lineTokens = new Set(tokenize(line));
    for (const qt of queryTokens) {
      if (lineTokens.has(qt)) {
        lineScore += qt.length >= 2 ? 2 : 0.6;
      }
    }

    if (lineScore > 0) {
      scoredLines.push({ idx: i, score: lineScore, text: line });
    }
  }

  scoredLines.sort((a, b) => b.score - a.score || a.idx - b.idx);
  return scoredLines.slice(0, 3).map((item) =>
    item.text.length > 220 ? `${item.text.slice(0, 220)}...` : item.text,
  );
}

/**
 * BM25-weighted search across memory markdown files.
 */
export function searchMemory(
  memoryRoot: string,
  query: string,
  options?: { project?: string; limit?: number; includeArchive?: boolean },
): SearchResultItem[] {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const limit = Math.max(1, Math.min(options?.limit ?? 8, 25));
  const docs = collectDocuments(memoryRoot, options?.project, options?.includeArchive ?? false);
  if (docs.length === 0) return [];

  const queryTokensList = tokenize(trimmed);
  const queryTokens = new Set(queryTokensList);
  if (queryTokens.size === 0) return [];

  // Build weighted term frequencies per doc
  const docTFs: Array<Map<string, number>> = [];
  const docLengths: number[] = [];
  const df = new Map<string, number>();

  for (const doc of docs) {
    const tf = new Map<string, number>();
    const addTokens = (text: string, weight: number) => {
      for (const tok of tokenize(text)) {
        tf.set(tok, (tf.get(tok) ?? 0) + weight);
      }
    };

    addTokens(`${doc.title} ${doc.relativePath}`, 3.0);
    addTokens(doc.headingsText, 2.0);
    addTokens(doc.content, 1.0);

    let totalLen = 0;
    for (const [tok, count] of tf.entries()) {
      totalLen += count;
      if (queryTokens.has(tok)) {
        df.set(tok, (df.get(tok) ?? 0) + 1);
      }
    }

    docTFs.push(tf);
    docLengths.push(totalLen || 1);
  }

  const avgdl = docLengths.reduce((a, b) => a + b, 0) / docs.length;
  const k1 = 1.5;
  const b = 0.75;
  const N = docs.length;
  const lowerQuery = trimmed.toLowerCase();

  const results: SearchResultItem[] = [];

  for (let i = 0; i < docs.length; i++) {
    const doc = docs[i];
    const tf = docTFs[i];
    const dl = docLengths[i];
    let score = 0;

    for (const tok of queryTokens) {
      const f = tf.get(tok) ?? 0;
      if (f === 0) continue;
      const nq = df.get(tok) ?? 0;
      const idf = Math.log(1 + (N - nq + 0.5) / (nq + 0.5));
      const tokenWeight = tok.length >= 2 ? 1.4 : 0.5;
      score += tokenWeight * idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * dl) / avgdl)));
    }

    // Exact phrase boost
    if (lowerQuery.length >= 2) {
      if (doc.title.toLowerCase().includes(lowerQuery)) score += 6;
      if (doc.content.toLowerCase().includes(lowerQuery)) score += 3;
    }

    if (score > 0) {
      results.push({
        relativePath: doc.relativePath,
        scope: doc.scope,
        project: doc.project,
        module: doc.module,
        title: doc.title,
        lastVerified: doc.lastVerified,
        relatedModules: doc.relatedModules,
        score: Number(score.toFixed(3)),
        snippets: buildSnippets(doc, queryTokens, trimmed),
      });
    }
  }

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, limit);
}
