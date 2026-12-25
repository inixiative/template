#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
TARGET_ROOT="${1:-$REPO_ROOT}"

"$REPO_ROOT/node_modules/.bin/inixiative-config" go-style "$TARGET_ROOT"
