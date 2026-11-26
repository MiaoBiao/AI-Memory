#!/usr/bin/env bash
set -euo pipefail

MEMORY_ROOT=""
SKIP_PUSH=0
COMMIT_MSG=""

while [[ $# -gt 0 ]]; do
  case "$1" in
    --memory-root)
      MEMORY_ROOT="${2:-}"
      shift 2
      ;;
    -m|--message)
      COMMIT_MSG="${2:-}"
      shift 2
      ;;
    --skip-push)
      SKIP_PUSH=1
      shift
      ;;
    -h|--help)
      echo "Usage: $0 [--memory-root <dir>] [-m <message>] [--skip-push]"
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      exit 1
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PARENT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ -z "$MEMORY_ROOT" ]]; then
  if [[ -f "$PARENT_DIR/RULES.md" ]]; then
    MEMORY_ROOT="$PARENT_DIR"
  else
    MEMORY_ROOT="$(pwd)"
  fi
fi

cd "$MEMORY_ROOT"

git rev-parse --is-inside-work-tree >/dev/null 2>&1 || {
  echo "Not a git repository: $MEMORY_ROOT" >&2
  exit 1
}

GIT_DIR="$(git rev-parse --git-dir)"
if [[ -d "$GIT_DIR/rebase-merge" || -d "$GIT_DIR/rebase-apply" || -f "$GIT_DIR/MERGE_HEAD" ]]; then
  echo "Unfinished rebase/merge detected. Resolve it first." >&2
  exit 1
fi

echo -e "\n=== 1. Status (git status) ==="
git status -sb

if [[ -n "$(git status --porcelain)" ]]; then
  echo -e "\n=== 2. Diff preview (git diff) ==="
  git diff
  if [[ -n "$(git diff --cached --name-only)" ]]; then
    echo -e "\n--- Staged diff ---"
    git diff --cached
  fi

  untracked="$(git ls-files --others --exclude-standard)"
  if [[ -n "$untracked" ]]; then
    echo -e "\n--- Untracked files ---"
    echo "$untracked"
  fi

  echo -e "\n=== 3. Select files to stage ==="
  read -r -p "Enter file paths (space-separated), 'all' for all changes, Enter for already-staged, or 'q' to quit: " choice
  if [[ "$choice" == "q" ]]; then
    echo "Cancelled."
    exit 0
  elif [[ "$choice" == "all" ]]; then
    git add -A
  elif [[ -n "$choice" ]]; then
    # shellcheck disable=SC2086
    git add -- $choice
  fi

  staged_files="$(git diff --cached --name-only)"
  if [[ -n "$staged_files" ]]; then
    echo -e "\n=== 4. Pre-commit secret check ==="
    if echo "$staged_files" | grep -Eq '(^|/)\.env(\.|$)|\.(pem|key|p12|pfx)$|(^|/)id_(rsa|ed25519)$'; then
      echo "Blocked: sensitive filename detected." >&2
      exit 1
    fi

    if git diff --cached -U0 | grep -E '^\+[^+]' | grep -Eq '(-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|\bsk-[A-Za-z0-9_-]{20,}\b|\bAKIA[0-9A-Z]{16}\b|\bAIza[0-9A-Za-z_-]{35}\b|\bxox[baprs]-[A-Za-z0-9-]{10,}\b)'; then
      echo "Blocked: potential secret/token detected in staged diff." >&2
      exit 1
    fi

    echo "Secret check passed. Staged files:"
    echo "$staged_files"

    if [[ -z "$COMMIT_MSG" ]]; then
      default_msg="memory: sync $(date '+%Y-%m-%d %H:%M')"
      read -r -p "Commit message (Enter for '$default_msg', 'q' to cancel): " input_msg
      if [[ "$input_msg" == "q" ]]; then
        echo "Cancelled."
        exit 0
      fi
      COMMIT_MSG="${input_msg:-$default_msg}"
    fi

    git commit -m "$COMMIT_MSG"
  fi
fi

if [[ -n "$(git status --porcelain)" ]]; then
  echo -e "\nUncommitted changes remain; skipping pull --rebase and push."
  exit 0
fi

if [[ -z "$(git remote)" ]]; then
  echo -e "\nNo git remote configured yet; local commit completed."
  exit 0
fi

echo -e "\n=== 5. Pull remote updates (git pull --rebase) ==="
if ! git pull --rebase; then
  echo -e "\nConflict during git pull --rebase. Resolve manually (watch RULES.md), then run git rebase --continue && git push." >&2
  exit 1
fi

if [[ $SKIP_PUSH -eq 1 ]]; then
  exit 0
fi

echo -e "\n=== 6. Push to remote (git push) ==="
git push
echo -e "\nSync completed."
