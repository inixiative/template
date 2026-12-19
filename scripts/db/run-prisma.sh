#!/usr/bin/env bash
# Ensure required PostgreSQL extensions (packages/db/prisma/extensions.sql) are
# installed before running a Prisma schema/migration command. Skips DB setup on
# zero arguments or help/version flags.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DB_DIR="$REPO_ROOT/packages/db"

SKIP_EXTENSIONS=0
if [ "$#" -eq 0 ]; then
  SKIP_EXTENSIONS=1
else
  for arg in "$@"; do
    case "$arg" in
      -h|--help|-v|--version) SKIP_EXTENSIONS=1 ;;
    esac
  done
fi

if [ "$SKIP_EXTENSIONS" -eq 0 ]; then
  bun run --cwd "$DB_DIR" prisma db execute --file prisma/extensions.sql
fi

exec bun run --cwd "$DB_DIR" prisma ${@+"$@"}
