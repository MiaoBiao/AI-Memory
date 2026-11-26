import fs from "node:fs";
import path from "node:path";

export interface SecretFinding {
  rule: string;
  preview: string;
}

const BLOCKED_FILENAME_PATTERNS: RegExp[] = [
  /(^|[\\/])\.env(\.|$)/i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|[\\/])id_(rsa|ed25519)$/i,
  /(^|[\\/])\.git([\\/]|$)/i,
];

const SECRET_RULES: Array<{ name: string; regex: RegExp }> = [
  { name: "Private Key Header", regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/ },
  { name: "GitHub Token", regex: /(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/ },
  { name: "OpenAI/Generic sk- Key", regex: /\bsk-[A-Za-z0-9_-]{20,}\b/ },
  { name: "AWS Access Key", regex: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: "Google API Key", regex: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { name: "Slack Token", regex: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/ },
  {
    name: "Plaintext Credential Assignment",
    regex: /\b(api[_-]?key|access[_-]?token|secret[_-]?key|password|passwd)\b\s*[:=]\s*["']?[A-Za-z0-9_\-/+=]{12,}["']?/i,
  },
];

/**
 * Resolve a relative path strictly inside memoryRoot, blocking directory traversal,
 * absolute escapes, `.git`, and sensitive filenames.
 */
export function resolveSafePath(memoryRoot: string, relativePath: string): string {
  const normalizedRoot = fs.realpathSync(path.resolve(memoryRoot));
  if (!relativePath || path.isAbsolute(relativePath)) {
    throw new Error(`Invalid relative path: "${relativePath}"`);
  }

  for (const pat of BLOCKED_FILENAME_PATTERNS) {
    if (pat.test(relativePath)) {
      throw new Error(`Blocked sensitive or restricted path: "${relativePath}"`);
    }
  }

  const candidate = path.resolve(normalizedRoot, relativePath);
  const rel = path.relative(normalizedRoot, candidate);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    throw new Error(`Path escapes memory root: "${relativePath}"`);
  }

  // If the file or its parent directory exists, verify realpath also stays inside root
  if (fs.existsSync(candidate)) {
    const realCandidate = fs.realpathSync(candidate);
    const realRel = path.relative(normalizedRoot, realCandidate);
    if (realRel.startsWith("..") || path.isAbsolute(realRel)) {
      throw new Error(`Resolved symlink escapes memory root: "${relativePath}"`);
    }
  }

  return candidate;
}

/**
 * Scan content and optional path for sensitive credentials before writing to disk.
 */
export function scanForSecrets(content: string, relativePath?: string): SecretFinding[] {
  const findings: SecretFinding[] = [];

  if (relativePath) {
    for (const pat of BLOCKED_FILENAME_PATTERNS) {
      if (pat.test(relativePath)) {
        findings.push({ rule: "Blocked Filename", preview: relativePath });
      }
    }
  }

  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    for (const rule of SECRET_RULES) {
      if (rule.regex.test(line)) {
        const redacted = line.length > 80 ? `${line.slice(0, 80)}...` : line;
        findings.push({
          rule: rule.name,
          preview: `line ${i + 1}: ${redacted}`,
        });
      }
    }
  }

  return findings;
}

/**
 * Validate safe slug names for project/module/archive identifiers.
 */
export function assertSafeSlug(value: string, label: string): string {
  const trimmed = value.trim().replace(/\.md$/i, "");
  if (!trimmed || !/^[a-zA-Z0-9._-]+$/.test(trimmed) || trimmed.includes("..")) {
    throw new Error(
      `Invalid ${label} "${value}". Use alphanumeric characters, hyphens, underscores, or dots only.`,
    );
  }
  return trimmed;
}
