#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)}"
cd "$ROOT_DIR"

# A front-end component's `@kind` is `component` and exactly one of `componentPrimitive`,
# `componentSection` and `componentShell`. A page is `page` alone, and so is every file in
# `packages/ui/src/pages`. The roles are defined in docs/claude/FRONTEND/COMPONENTS.md (Component roles).
search_dirs=()
for d in packages/ui/src apps/*/app; do
  [[ -d "$d" ]] && search_dirs+=("$d")
done

VIOLATIONS=""
if [[ "${#search_dirs[@]}" -gt 0 ]]; then
  VIOLATIONS=$(
    { grep -rEm1 "^ \* @kind " "${search_dirs[@]}" --include='*.ts' --include='*.tsx' 2>/dev/null || true; } \
    | awk -F' [*] @kind ' '{
        file = $1; sub(/:$/, "", file)
        count = split($2, kinds, /, */)
        component = page = roles = 0
        for (i = 1; i <= count; i++) {
          if (kinds[i] == "component") component = 1
          if (kinds[i] == "page") page = 1
          if (kinds[i] ~ /^component(Primitive|Section|Shell)$/) roles++
        }
        if (file ~ /^packages\/ui\/src\/pages\//) page = 1
        if (page && (component || roles)) print file ": a page is `page` only, found `" $2 "`"
        else if (component && roles != 1) print file ": needs exactly one role, found `" $2 "`"
        else if (!component && roles) print file ": has a role without `component`, found `" $2 "`"
      }'
  )
fi

if [[ -n "$VIOLATIONS" ]]; then
  echo "Found a component without exactly one role:"
  echo "componentPrimitive: a building block that would work in any app; its caller passes in what it shows."
  echo "componentSection: a part of a page that knows this app, such as a model, a feature or who is signed in."
  echo "componentShell: the frame around the pages, drawn by a root or layout route."
  echo "See docs/claude/FRONTEND/COMPONENTS.md (Component roles)."
  echo ""
  echo "$VIOLATIONS"
  exit 1
fi

echo "Every component has exactly one role."
