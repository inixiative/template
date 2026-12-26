#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
ROOT_DIR="$PWD"
source scripts/worktree/lib.sh
PROJECT_NAME="$(project_name "$(main_checkout_root "$ROOT_DIR")")"
slot="$(worktree_marker_slot "$ROOT_DIR")"
is_valid_slot "$slot" || die "Run the authenticated tests from a prepared worktree."
slot_resources "$slot"

exec bun run with test api env IS_E2E=1 E2E_DATABASE="$DB_TEST" PORT="$API_PORT" \
  VITE_PROJECT_NAME="$PROJECT_NAME" WEB_URL="$(slot_url WEB_URL)" API_URL="$(slot_url API_URL)" \
  packages/ui/node_modules/.bin/playwright test --config tests/e2e/playwright.config.ts "$@"
