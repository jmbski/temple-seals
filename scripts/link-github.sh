#!/usr/bin/env bash
# Link this local repo to an (empty) GitHub repo and push the current branch.
#
# Usage: scripts/link-github.sh <github-repo-url> [remote-name]
#   e.g. scripts/link-github.sh git@github.com:youruser/temple-seals.git
#
# Create the GitHub repo first, EMPTY (no README, .gitignore or license), otherwise the
# first push is rejected because the histories differ. This script never commits for you:
# commit what you want pushed first.
set -euo pipefail

url="${1:-}"
remote="${2:-origin}"

if [[ -z "$url" ]]; then
    echo "Usage: $0 <github-repo-url> [remote-name]" >&2
    exit 1
fi

cd "$(git rev-parse --show-toplevel)"
branch="$(git branch --show-current)"

if [[ -z "$branch" ]]; then
    echo "Detached HEAD: check out a branch first." >&2
    exit 1
fi

if ! git rev-parse --verify HEAD >/dev/null 2>&1; then
    echo "No commits yet: make an initial commit first." >&2
    exit 1
fi

if [[ -n "$(git status --porcelain)" ]]; then
    echo "Note: uncommitted changes are NOT pushed (only commits are):"
    git status --short
    echo
fi

if git remote get-url "$remote" >/dev/null 2>&1; then
    current="$(git remote get-url "$remote")"
    if [[ "$current" == "$url" ]]; then
        echo "Remote '$remote' already points at $url"
    else
        echo "Remote '$remote' currently points at $current"
        read -r -p "Replace it with $url? [y/N] " answer
        [[ "$answer" =~ ^[Yy]$ ]] || { echo "Aborted."; exit 1; }
        git remote set-url "$remote" "$url"
    fi
else
    git remote add "$remote" "$url"
    echo "Added remote '$remote' -> $url"
fi

echo "Pushing '$branch' to '$remote' and setting it as upstream..."
git push -u "$remote" "$branch"
echo "Done. Future pushes: git push"
