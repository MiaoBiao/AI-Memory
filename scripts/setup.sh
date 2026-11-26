#!/usr/bin/env bash
set -euo pipefail

MEMORY_ROOT=""
TARGETS="antigravity,codex"
INIT_REPO=0
AUTO_DETECT=0
MODE="marker"
PRINT_MCP=0
DRY_RUN=0
CUSTOM_PATHS=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --memory-root)
      MEMORY_ROOT="${2:-}"
      shift 2
      ;;
    --targets)
      TARGETS="${2:-antigravity,codex}"
      shift 2
      ;;
    --init)
      INIT_REPO=1
      shift
      ;;
    --auto-detect)
      AUTO_DETECT=1
      shift
      ;;
    --custom-path)
      CUSTOM_PATHS+=("${2:-}")
      shift 2
      ;;
    --symlink)
      MODE="symlink"
      shift
      ;;
    --print-mcp)
      PRINT_MCP=1
      shift
      ;;
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    -h|--help)
      cat <<'HELP'
Usage: setup.sh [options]
  --memory-root <dir>   Path to your private memory repository (contains RULES.md)
  --init                Initialize a fresh private memory repo from template/ if RULES.md does not exist
  --targets <list>      Comma-separated: all | antigravity,codex,claude,gemini,copilot,cursor,opencode,windsurf
  --auto-detect         Auto-detect installed harness directories under $HOME
  --custom-path <file>  Add a custom harness rules file path (repeatable)
  --symlink             Use symlink mode instead of idempotent marker blocks
  --print-mcp           Print ready-to-copy MCP snippets with resolved local paths
  --dry-run             Preview actions without modifying any files
HELP
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KIT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
TEMPLATE_DIR="$KIT_ROOT/template"

if [[ -z "$MEMORY_ROOT" ]]; then
  if [[ -f "$KIT_ROOT/RULES.md" ]]; then
    MEMORY_ROOT="$KIT_ROOT"
  elif [[ -f "$(pwd)/RULES.md" ]]; then
    MEMORY_ROOT="$(pwd)"
  else
    echo "Please specify --memory-root <dir> (e.g. ./scripts/setup.sh --init --memory-root ~/AI-MEMORY)" >&2
    exit 1
  fi
fi

# Expand leading ~ if passed quoted
MEMORY_ROOT="${MEMORY_ROOT/#\~/$HOME}"
RULES_PATH="$MEMORY_ROOT/RULES.md"

if [[ $INIT_REPO -eq 1 ]]; then
  if [[ ! -d "$TEMPLATE_DIR" ]]; then
    echo "Template directory not found: $TEMPLATE_DIR" >&2
    exit 1
  fi
  if [[ -f "$RULES_PATH" ]]; then
    echo "[Init] RULES.md already exists in $MEMORY_ROOT; skipping template copy."
  elif [[ $DRY_RUN -eq 1 ]]; then
    echo "[DryRun][Init] Copy template $TEMPLATE_DIR -> $MEMORY_ROOT and run git init -b main"
  else
    mkdir -p "$MEMORY_ROOT"
    cp -R "$TEMPLATE_DIR"/. "$MEMORY_ROOT"/
    echo "[Init] Initialized private memory repo at: $MEMORY_ROOT"
    if [[ ! -d "$MEMORY_ROOT/.git" ]]; then
      (cd "$MEMORY_ROOT" && git init -b main >/dev/null)
      echo "[Init] Initialized git repository on branch main."
    fi
  fi
fi

if [[ $DRY_RUN -eq 0 ]]; then
  if [[ ! -f "$RULES_PATH" ]]; then
    echo "RULES.md not found in $MEMORY_ROOT. Re-run with --init to initialize from template/." >&2
    exit 1
  fi
  MEMORY_ROOT="$(cd "$MEMORY_ROOT" && pwd)"
  RULES_PATH="$MEMORY_ROOT/RULES.md"
fi

BEGIN_MARKER="<!-- BEGIN: ai-memory -->"
END_MARKER="<!-- END: ai-memory -->"

MARKER_BLOCK=$(cat <<EOF
$BEGIN_MARKER
## Shared Long-Term Memory Entrypoint / 共享长期记忆入口 (managed by AIMemory)
- Memory Root / 记忆库根目录: \`$MEMORY_ROOT\`
- Read & follow before tasks / 开始任务前请先阅读并遵守: \`$RULES_PATH\`
- All relative paths in RULES.md (\`profile.md\`, \`projects/...\`, \`archive/\`) resolve relative to \`$MEMORY_ROOT\`.
$END_MARKER
EOF
)

apply_marker() {
  local name="$1"
  local file="$2"
  local is_mdc="$3"
  local dir
  dir="$(dirname "$file")"

  if [[ -L "$file" ]]; then
    echo "[$name] $file is currently a symlink; skipping."
    return
  fi

  if [[ -f "$file" ]] && grep -Fq "$BEGIN_MARKER" "$file" && grep -Fq "$END_MARKER" "$file"; then
    if [[ $DRY_RUN -eq 1 ]]; then
      echo "[DryRun][$name] Update marker block -> $file"
      return
    fi
    python3 - "$file" "$BEGIN_MARKER" "$END_MARKER" "$MARKER_BLOCK" <<'PY'
import re, sys
path, begin, end, block = sys.argv[1:5]
with open(path, 'r', encoding='utf-8') as f:
    text = f.read()
pattern = re.compile(re.escape(begin) + r'.*?' + re.escape(end), re.S)
new_text = pattern.sub(lambda _: block, text, count=1)
with open(path, 'w', encoding='utf-8') as f:
    f.write(new_text)
PY
    echo "[$name] Updated marker block -> $file"
  elif [[ -f "$file" ]] && [[ -s "$file" ]]; then
    if [[ $DRY_RUN -eq 1 ]]; then
      echo "[DryRun][$name] Preserve existing content and append marker block -> $file"
      return
    fi
    printf "\n%s\n" "$MARKER_BLOCK" >> "$file"
    echo "[$name] Appended marker block -> $file"
  else
    if [[ $DRY_RUN -eq 1 ]]; then
      echo "[DryRun][$name] Create entrypoint with marker block -> $file"
      return
    fi
    mkdir -p "$dir"
    if [[ "$is_mdc" == "1" ]]; then
      printf -- "---\ndescription: Shared long-term AI memory entrypoint\nalwaysApply: true\n---\n\n%s\n" "$MARKER_BLOCK" > "$file"
    else
      printf "%s\n" "$MARKER_BLOCK" > "$file"
    fi
    echo "[$name] Created entrypoint -> $file"
  fi
}

apply_symlink() {
  local name="$1"
  local file="$2"
  local dir
  dir="$(dirname "$file")"

  if [[ -L "$file" ]] && [[ "$(readlink "$file")" == "$RULES_PATH" ]]; then
    echo "[$name] Symlink already points to $RULES_PATH"
    return
  fi

  if [[ -e "$file" || -L "$file" ]]; then
    local backup="${file}.bak.$(date +%Y%m%d%H%M%S)"
    if [[ $DRY_RUN -eq 1 ]]; then
      echo "[DryRun][$name] Backup $file -> $backup and symlink -> $RULES_PATH"
      return
    fi
    mv "$file" "$backup"
    echo "[$name] Backed up existing file to $backup"
  elif [[ $DRY_RUN -eq 1 ]]; then
    echo "[DryRun][$name] Create symlink $file -> $RULES_PATH"
    return
  fi

  mkdir -p "$dir"
  ln -s "$RULES_PATH" "$file"
  echo "[$name] Created symlink: $file -> $RULES_PATH"
}

resolve_target() {
  case "$1" in
    antigravity) echo "Antigravity|$HOME/.gemini/config/AGENTS.md|$HOME/.gemini|0" ;;
    codex)       echo "Codex|$HOME/.codex/AGENTS.md|$HOME/.codex|0" ;;
    claude)      echo "Claude Code|$HOME/.claude/CLAUDE.md|$HOME/.claude|0" ;;
    gemini)      echo "Gemini CLI|$HOME/.gemini/GEMINI.md|$HOME/.gemini|0" ;;
    copilot)     echo "GitHub Copilot|$HOME/.copilot/copilot-instructions.md|$HOME/.copilot|0" ;;
    cursor)      echo "Cursor|$HOME/.cursor/rules/ai-memory.mdc|$HOME/.cursor|1" ;;
    opencode)    echo "OpenCode/DeepSeek|$HOME/.config/opencode/AGENTS.md|$HOME/.config/opencode|0" ;;
    windsurf)    echo "Windsurf|$HOME/.codeium/windsurf/memories/global_rules.md|$HOME/.codeium/windsurf|0" ;;
    *)           echo "Unknown target: $1" >&2; exit 1 ;;
  esac
}

print_mcp_snippets() {
  local mcp_entry="$KIT_ROOT/mcp-server/dist/src/index.js"
  cat <<EOF

=== MCP Config Snippets (resolved local paths) ===
Make sure you have built mcp-server once: cd "$KIT_ROOT/mcp-server" && npm install && npm run build

[Antigravity / Gemini CLI / Cursor]
{
  "mcpServers": {
    "ai-memory": {
      "command": "node",
      "args": ["$mcp_entry", "--root", "$MEMORY_ROOT"]
    }
  }
}

[Codex (~/.codex/config.toml)]
[mcp_servers.ai-memory]
command = "node"
args = ["$mcp_entry", "--root", "$MEMORY_ROOT"]

[Claude Code]
claude mcp add --scope user ai-memory -- node "$mcp_entry" --root "$MEMORY_ROOT"

[GitHub Copilot (.vscode/mcp.json)]
{
  "servers": {
    "ai-memory": {
      "type": "stdio",
      "command": "node",
      "args": ["$mcp_entry", "--root", "$MEMORY_ROOT"]
    }
  }
}

[OpenCode / DeepSeek Harness (~/.config/opencode/opencode.json)]
{
  "mcp": {
    "ai-memory": {
      "type": "local",
      "command": ["node", "$mcp_entry", "--root", "$MEMORY_ROOT"],
      "enabled": true
    }
  }
}
EOF
}

echo "Memory root: $MEMORY_ROOT"
echo "Mode: $MODE"

ALL_KEYS=(antigravity codex claude gemini copilot cursor opencode windsurf)
SELECTED=()

if [[ $AUTO_DETECT -eq 1 ]]; then
  for k in "${ALL_KEYS[@]}"; do
    IFS='|' read -r name path probe mdc <<< "$(resolve_target "$k")"
    if [[ -d "$probe" ]]; then
      SELECTED+=("$name|$path|$mdc")
    fi
  done
else
  if [[ "$TARGETS" == "all" ]]; then
    KEYS=("${ALL_KEYS[@]}")
  else
    IFS=',' read -r -a KEYS <<< "$TARGETS"
  fi
  for k in "${KEYS[@]}"; do
    IFS='|' read -r name path probe mdc <<< "$(resolve_target "$k")"
    SELECTED+=("$name|$path|$mdc")
  done
fi

for cp in ${CUSTOM_PATHS[@]+"${CUSTOM_PATHS[@]}"}; do
  if [[ -n "$cp" ]]; then
    is_mdc=0
    [[ "$cp" == *.mdc ]] && is_mdc=1
    SELECTED+=("Custom Harness|$cp|$is_mdc")
  fi
done

for entry in ${SELECTED[@]+"${SELECTED[@]}"}; do
  IFS='|' read -r name path mdc <<< "$entry"
  if [[ "$MODE" == "marker" ]]; then
    apply_marker "$name" "$path" "$mdc"
  else
    apply_symlink "$name" "$path"
  fi
done

if [[ $PRINT_MCP -eq 1 ]]; then
  print_mcp_snippets
fi
