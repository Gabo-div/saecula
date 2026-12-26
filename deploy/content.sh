#!/bin/sh
# Fills empty databases. Not for later: it would undo what was changed in the panel.
set -eu
set -- --pg-dsn "$POSTGRES_DSN"

# The saints point to their pictures.
cli images seed "$@" --file data/images.json
cli seed "$@" --neo4j-uri "$NEO4J_URI" \
  --file data/bible_cee.json \
  --file data/bible_web_ce.json \
  --file data/bible_nova_vulgata.json \
  --file data/catechism_ccc_es.json \
  --file data/catechism_ccc_en.json \
  --file data/catechism_ccc_la.json \
  --file data/readings_vaticannews.json \
  --file data/readings_usccb.json \
  --citations data/citations_catechism.json \
  --saints data/saints.json
cli daily "$@" --file data/daily_feasts.json --year 2027
cli daily "$@" --file data/daily_2027.json
