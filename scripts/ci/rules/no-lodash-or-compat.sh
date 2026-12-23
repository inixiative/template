#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="${1:-$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)}"
cd "$ROOT_DIR"

scan_roots=()
for dir in apps packages; do
  if [[ -d "$dir" ]]; then
    scan_roots+=("$dir")
  fi
done

if [[ "${#scan_roots[@]}" -eq 0 ]]; then
  echo "No scan roots (apps/packages) found."
  exit 0
fi

pattern="from ['\"](lodash|lodash/.*|lodash-es|lodash-es/.*|es-toolkit/compat|es-toolkit/compat/.*)['\"]|require\\(['\"](lodash|lodash/.*|lodash-es|lodash-es/.*|es-toolkit/compat|es-toolkit/compat/.*)['\"]\\)"

if grep -rnE --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' "$pattern" "${scan_roots[@]}" >/dev/null 2>&1; then
  echo "Found forbidden lodash or es-toolkit/compat import (use es-toolkit core or @template/shared/utils instead):"
  grep -rnE --include='*.ts' --include='*.tsx' --include='*.js' --include='*.mjs' "$pattern" "${scan_roots[@]}"
  exit 1
fi

echo "No lodash or es-toolkit/compat imports found."
