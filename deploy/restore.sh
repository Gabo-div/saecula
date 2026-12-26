#!/usr/bin/env bash
# Puts both databases back as they were: deploy/restore.sh deploy/backups/<date>
set -euo pipefail
from="$(realpath "${1:?which folder of deploy/backups?}")"
cd "$(dirname "$0")"

docker compose up -d --wait postgres memgraph
# Before anything is deleted.
docker compose exec -T postgres pg_restore --list <"$from/postgres.dump" >/dev/null
gzip -t "$from/memgraph.cypherl.gz"

read -rp "Everything saved after $(basename "$from") will be lost. Write yes to go on: " answer
[ "$answer" = yes ]

docker compose stop back
docker compose exec -T postgres dropdb -U saecula --force saecula
docker compose exec -T postgres createdb -U saecula saecula
docker compose exec -T postgres pg_restore -U saecula -d saecula --exit-on-error <"$from/postgres.dump"
echo 'MATCH (n) DETACH DELETE n;' | docker compose exec -T memgraph mgconsole
gzip -dc "$from/memgraph.cypherl.gz" | docker compose exec -T memgraph mgconsole
docker compose up -d
