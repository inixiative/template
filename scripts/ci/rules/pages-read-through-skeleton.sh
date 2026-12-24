#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)}"
cd "$ROOT_DIR"

# Pages and components read data through `Skeleton`, which shows the loading shape, a failed read and
# "Try again" in the part of the page that asked. A page that calls a query hook itself has to handle
# all three by hand, and the case it forgets is an empty table that looks like "no rows". A page that
# sets `SkeletonContext` tells the parts inside it that they are loaded when they are not.
#
# Hooks in `packages/ui/src/{hooks,lib}` may call query hooks and are not scanned: they serve the login
# page, dialogs and the shell, which carry on when a read fails. Exempt: `Skeleton`, `ErrorCard` (which is never itself loading) and tests.
search_dirs=()
for d in packages/ui/src/pages packages/ui/src/components apps/*/app; do
  [[ -d "$d" ]] && search_dirs+=("$d")
done

VIOLATIONS=""
if [[ "${#search_dirs[@]}" -gt 0 ]]; then
  VIOLATIONS=$(
    grep -rEn "(^|[^[:alnum:]_])(use(Suspense)?(Infinite)?Quer(y|ies)|<SkeletonContext)([^[:alnum:]_]|$)" "${search_dirs[@]}" --include='*.ts' --include='*.tsx' 2>/dev/null \
    | grep -vE "^packages/ui/src/components/utility/(Skeleton|ErrorCard)\.tsx:|\.test\.tsx?:" \
    | awk -F: '{ content = ""; for(i=3;i<=NF;i++) content = content (i>3?":":"") $i; if (content ~ /^[[:space:]]*\/\//) next; if (content ~ /^[[:space:]]*\/?\*/ && content !~ /\*\/[[:space:]]*[^[:space:]]/) next; print }' \
    || true
  )
fi

if [[ -n "$VIOLATIONS" ]]; then
  echo "Found a page or component that reads data, or marks it loaded, without Skeleton:"
  echo "Wrap the part that shows the data: <Skeleton query={…}>{(data) => …}</Skeleton>."
  echo "To use loaded data outside the wrapper, such as in a page title, call useLoadedData."
  echo "See docs/claude/FRONTEND/COMPONENTS.md (Loading states)."
  echo ""
  echo "$VIOLATIONS"
  exit 1
fi

echo "Every page and component reads data through Skeleton."
