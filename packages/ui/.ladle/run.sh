#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd ../.. && pwd)"
source "$ROOT_DIR/scripts/worktree/lib.sh"
PROJECT_NAME="$(project_name "$(main_checkout_root "$ROOT_DIR")")"
slot="$(worktree_marker_slot "$ROOT_DIR")"
load_registry_ports
LADLE_PORT="$(slot_port http "${slot:-0}")"
export LADLE_PORT

if [ "$1" = serve ]; then
  export NODE_ENV=development
  exec ladle serve --host 127.0.0.1 --port "$LADLE_PORT"
fi

exec playwright "$@"
