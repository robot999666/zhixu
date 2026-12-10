#!/usr/bin/env bash
set -euo pipefail

archive="${1:?usage: sync-server-release.sh <release.tar>}"
target="${ZHIXU_SERVER_ROOT:-/opt/night}"
backup="${ZHIXU_LEGACY_BACKUP:-/home/ubuntu/zhixu-old-v1-20261210}"

mkdir -p "$backup/scripts" "$backup/apps-server-scripts" "$backup/deploy"

move_legacy() {
  local source="$1"
  local destination="$2"
  if [ -e "$source" ]; then
    mkdir -p "$(dirname "$destination")"
    mv "$source" "$destination"
  fi
}

move_legacy "$target/scripts/clean-v1.ps1" "$backup/scripts/clean-v1.ps1"
move_legacy "$target/scripts/render-v1-pdfs.py" "$backup/scripts/render-v1-pdfs.py"
move_legacy "$target/apps/server/scripts/seed-v1-demos.ts" "$backup/apps-server-scripts/seed-v1-demos.ts"
move_legacy "$target/apps/server/scripts/build-v1-demos.ts" "$backup/apps-server-scripts/build-v1-demos.ts"
move_legacy "$target/deploy/Dockerfile.v1-runtime" "$backup/deploy/Dockerfile.v1-runtime"
move_legacy "$target/deploy/compose.v1-volumes.yaml" "$backup/deploy/compose.v1-volumes.yaml"

tar -xf "$archive" -C "$target"
sudo systemctl restart zhixu
sleep 2
systemctl is-active zhixu
curl -fsS -m 10 http://127.0.0.1:3000/healthz
printf '\n'

find "$target" -path "$target/node_modules" -prune -o -type f \
  \( -iname 'clean-v1*' -o -iname 'render-v1*' -o -iname 'seed-v1*' \
  -o -iname 'build-v1*' -o -iname 'Dockerfile.v1*' -o -iname 'compose.v1*' \) -print
