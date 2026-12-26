#!/usr/bin/env bash
# Copies both databases to deploy/backups, and to the private bucket if .env names one.
set -euo pipefail
cd "$(dirname "$0")"
umask 077

# The privacy policy promises that a deleted account is gone from here within 30 days.
keep_days=14

at="backups/$(date -u +%Y-%m-%dT%H%M%S)"
mkdir -p "$at.part"
docker compose exec -T postgres pg_dump -U saecula -Fc saecula >"$at.part/postgres.dump"
echo 'DUMP DATABASE;' | docker compose exec -T memgraph mgconsole --output-format=cypherl |
  gzip >"$at.part/memgraph.cypherl.gz"
mv "$at.part" "$at"
find backups -mindepth 1 -maxdepth 1 -mtime "+$((keep_days - 1))" -exec rm -rf {} +

settings="$(docker compose config --environment)"
if grep -q '^BACKUP_BUCKET=.' <<<"$settings"; then
  docker compose run --rm offsite copy /backups offsite: --exclude '*.part/**'
  docker compose run --rm offsite delete offsite: --min-age "${keep_days}d"
else
  echo "no BACKUP_BUCKET: the copy is only on this server" >&2
fi
echo "saved $at ($(du -sh "$at" | cut -f1))"
