#!/usr/bin/env bash
# Sourced by the scripts that destroy data: stops unless DATABASE_URL is on this machine.

case "${DATABASE_URL:-}" in
  *@localhost[:/]*|*@127.0.0.1[:/]*|*@host.docker.internal[:/]*) ;;
  *)
    echo "  $(basename "$0" .sh) refuses a non-local DATABASE_URL" >&2
    exit 3
    ;;
esac
