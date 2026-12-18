#!/usr/bin/env bash
# Installs third-party agent skills into every agent's skills dir. Idempotent: replaces each copy.
# Skills are instructions (and scripts) that run with your keys in reach, so each one is pinned
# to a reviewed commit. Bump the SHA deliberately after reading the diff.
set -euo pipefail

# name|repo|commit. Comment a line out to skip that skill; add lines for more.
SKILLS=(
  "icm-architect|https://github.com/RinDig/icm-architect.git|8bc2f5610d3843b3ffa31a142effe6b6337fef3c"
)

# Claude Code, then ~/.agents (Codex, Gemini CLI, OpenCode), then Hermes. Remove any you don't use.
TARGETS=("$HOME/.claude/skills" "$HOME/.agents/skills" "$HOME/.hermes/skills")

tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT

for entry in "${SKILLS[@]}"; do
  IFS='|' read -r name repo commit <<<"$entry"
  git clone -q "$repo" "$tmp/$name"
  git -C "$tmp/$name" checkout -q "$commit"
  rm -rf "$tmp/$name/.git"
  for t in "${TARGETS[@]}"; do
    mkdir -p "$t"
    rm -rf "$t/$name"
    cp -r "$tmp/$name" "$t/$name"
  done
  echo "skill: installed $name@${commit:0:7} -> ${#TARGETS[@]} agent dirs"
done
