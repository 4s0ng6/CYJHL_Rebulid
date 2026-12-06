#!/usr/bin/env bash
set -euo pipefail
root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd -P)
target=/var/backups/maplebz
install -d -m 700 "$target"
# Briefly stop our own service for a coherent account/role snapshot.
was_active=0
if systemctl is-active --quiet maplebz; then was_active=1; systemctl stop maplebz; fi
trap 'if [[ $was_active == 1 ]]; then systemctl start maplebz; fi' EXIT
tar -czf "$target/$(date -u +%Y%m%d-%H%M%S).tar.gz" -C "$root" data
find "$target" -maxdepth 1 -type f -name '*.tar.gz' -mtime +7 -delete
