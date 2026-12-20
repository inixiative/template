#!/usr/bin/env bash
# Empty this checkout's local database and replay the migrations; Prisma asks first. Other worktrees
# keep theirs, unlike reset:db. Before launch there are no migrations: run db:push:dev afterwards.
#
# Usage: bun run db:reset:local
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
source "$REPO_ROOT/scripts/db/require-local-database.sh"

exec bun run --cwd "$REPO_ROOT/packages/db" prisma migrate reset
