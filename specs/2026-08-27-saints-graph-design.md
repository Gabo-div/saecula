# Saints in the graph + DB, compatible with romcal

Date: 2026-08-27
Branch: `feat/saints-graph`

## Problem

The Catechism cites 36 saints and 25 of their works (plus councils, papal
documents, Denzinger, liturgical texts). Those citations are scraped into
`apps/cli/data/citations_catechism.json` but never seeded, so the concept graph
has no `Saint`/`Work` nodes and `graph_related` can't surface "which Fathers
does this paragraph lean on". Separately, the app already renders a santoral
(saints calendar) from romcal, but its rows aren't tappable — there is no saint
entity behind a calendar day to open.

This is roadmap item 5 (populate graph relationships) scoped to saints, plus the
groundwork for the roadmap's "Santoral detail".

## Non-goals

- Biographies. `saints.json` carries no prose bio yet (dates/feast/title only).
- Seeding councils, documents, Denzinger, liturgical, or scripture citations as
  edges. The mechanism generalizes to them trivially, but this work is saints +
  works only. Noted as follow-up.
- A `type` column on `text_documents` (considered, rejected: the `entity_id`
  prefix already types every row and is parsed by the graph and verse regex).

## Source of truth: romcal owns the calendar

romcal (`apps/back/internal/calendar`, precomputed into `calendar.<lang>.json`)
is authoritative for every liturgical fact and is NOT duplicated:

- **feast date**, **localized name** (en/es/la), **rank**, and the
  **Doctor of the Church** flag (via `titles` containing `DOCTOR_OF_THE_CHURCH`).

Its stable per-day `id` (e.g. `augustine_of_hippo_bishop`) already reaches the
mobile client in `Celebration.id`. Our saint records bridge to it with a
`romcal_id`, and read date/name/rank/doctor from romcal at serve time.

### romcal cross-reference (36 cited saints)

- **27 map 1:1** to a romcal `id`.
- **3 sit in combined feasts**: Basil + Gregory Nazianzen →
  `basil_the_great_and_gregory_nazianzen_bishops` (Jan 2); Cyprian →
  `cornelius_i_pope_and_cyprian_of_carthage_bishop_martyrs` (Sep 16). Each keeps
  its own saint record; `romcal_id` points at the shared feast.
- **6 have no romcal feast** (not in the General Roman Calendar):
  Gregory of Nyssa, John Cassian, Fulgentius (canonized saints, no feast in the
  General Roman calendar) and Origen, Tertullian, Eusebius of Caesarea
  (`role='father'`, never canonized). `romcal_id` is null; their localized name
  is authored in `text_documents`.
- **Trap**: romcal's only Eusebius is *of Vercelli* (`eusebius_of_vercelli_bishop`),
  a different person from the *Eusebius of Caesarea* the CCC cites. Do not link
  them.

## Identity & data placement

| Fact | Where it lives |
|------|----------------|
| Saint node / row id | citation key, e.g. `SAINT.AUGUSTINE` (already the catalog key — nodes & CITES edges need no remap) |
| feast date, name, rank, Doctor flag | romcal, via `romcal_id` |
| role (`saint` \| `father`), born/died year, image, flexible extras | `saints` table (Postgres) + `Saint` node props |
| localized name for the 6 non-romcal saints | `text_documents` (entity_id = the `SAINT.*` id) |
| works & authorship | `Work` nodes + `(:Saint)-[:WROTE]->(:Work)` |
| paragraph → author/work citations | `(:CatechismParagraph)-[:CITES]->(:Saint\|:Work)` |

`role` deliberately does NOT encode "doctor" — that is derived from romcal so it
never drifts. `role` only records what romcal cannot: `father` = a venerated
Church Father who was never formally canonized; everything else is `saint`.

## Database

Migration `libs/db/migrations/012_saints.sql`:

```sql
-- +goose Up
CREATE TABLE IF NOT EXISTS saints (
    id         TEXT PRIMARY KEY,       -- citation key, e.g. "SAINT.AUGUSTINE"
    romcal_id  TEXT,                   -- General Roman calendar day id; NULL if no feast.
                                       -- May be a combined feast shared by two saints.
    role       TEXT NOT NULL,          -- 'saint' | 'father'
    born       INT,                    -- year; negative = BC
    died       INT,
    image_id   TEXT REFERENCES image_assets(id),
    meta       JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_saints_romcal ON saints (romcal_id);
```

`romcal_id` is indexed, not unique (combined feasts are shared). The santoral
detail lookup is `SELECT ... FROM saints WHERE romcal_id = $1`.

## Graph

New labels `Saint` and `Work`; new edge types `WROTE` and `CITES` (CITES already
exists for CatechismParagraph→Verse). All via the existing
`GraphStore.MergeNodes` / `MergeRelationships` — stubs are MERGEd, so ordering is
free.

```
(:CatechismParagraph {id:"CCC.1"})-[:CITES]->(:Saint {id:"SAINT.AUGUSTINE"})
(:CatechismParagraph {id:"CCC.1"})-[:CITES]->(:Work  {id:"WORK.AUGUSTINE.CONFESSIONES"})
(:Saint {id:"SAINT.AUGUSTINE"})-[:WROTE]->(:Work {id:"WORK.AUGUSTINE.CONFESSIONES"})
```

## Implementation slices

Each slice ships independently.

### Slice 1 — Graph wiring (no new content)

Seed `Saint`/`Work` nodes and `CITES` edges straight from the existing
`citations_catechism.json` (a `scrape.Catalog`).

- New `Seeder.SeedCitations(ctx, path)` reads the catalog and, via a pure
  `mapCitations(*scrape.Catalog) ([]GraphNode, []Relationship)` helper (mirrors
  `mapDocument`, unit-testable, no I/O), emits:
  - `MERGE (:Saint {id})` for every key in `Saints`.
  - `MERGE (:Work {id})` for every key in `Works`.
  - `(:CatechismParagraph {id:"CCC.<n>"})-[:CITES]->(:Saint|:Work)` for every
    paragraph in each entity's `Paragraphs`.
- New `seed --citations <path>` flag on `cmd/seed.go`.
- No Postgres, no `WROTE` (authorship is authored in slice 2).

Test: `mapCitations` on a small catalog → expected nodes + edges (incl. the
`CCC.<n>` id shape and both labels).

### Slice 2 — `saints` table + basic data

- Migration `012_saints.sql` (above).
- Hand-authored `apps/cli/data/saints.json` — a standalone file (NOT a
  `model.Document`; it is language-spanning structured data, not per-language
  text). Shape per saint:
  ```json
  {
    "id": "SAINT.AUGUSTINE",
    "romcal_id": "augustine_of_hippo_bishop",
    "role": "saint",
    "born": 354, "died": 430,
    "image_id": "augustine-of-hippo",
    "names": { "en": null, "es": null, "la": null },
    "works": ["WORK.AUGUSTINE.CONFESSIONES", "WORK.AUGUSTINE.CIVITATE_DEI"]
  }
  ```
  `names` is populated only for the 6 non-romcal saints (else null → name comes
  from romcal). `works` lists the saint's cited works for `WROTE` edges.
- New `Seeder.SeedSaints(ctx, path)` + `SaintStore` (Postgres upsert) via a pure
  `mapSaints` helper. Emits:
  - Postgres `saints` rows (upsert on id).
  - `Saint` node prop enrichment (`SET` born/died/role/romcal_id/image_id).
  - `Work` nodes + `(:Saint)-[:WROTE]->(:Work)`.
  - `text_documents` name rows (en/es/la) for the 6 non-romcal saints.
- `seed --saints <path>`.

Authorship note: the `WROTE` author cannot be derived from the `WORK.<TOKEN>.`
prefix (`WORK.JOHN_CROSS.*` → `SAINT.JOHN_OF_THE_CROSS`, `WORK.THOMAS.*` →
`SAINT.THOMAS_AQUINAS`), so it is authored explicitly in `saints.json.works`.

Test: `mapSaints` → expected rows/nodes/edges/text records, including a
non-romcal saint (name rows present, `romcal_id` null).

### Slice 3 — Images for the non-doctors

~10 Wikimedia public-domain profile portraits added to `images.json`
(role-aware, `saints/` prefix, existing `images publish` flow): Ignatius of
Antioch, Cyprian, Clement of Rome, Gregory of Nyssa, Justin Martyr, John
Cassian, Polycarp, Fulgentius, + the 3 Fathers (Origen, Tertullian, Eusebius of
Caesarea). Each `image_id` wired into `saints.json`.

### Slice 4 — Explore index + SaintDetail (implemented)

- **Work titles**: `saints.json` works became `{id, names:{en,es,la}}`; `mapSaints`
  emits localized title text records (translation `saecula`). 25 works × 3 langs.
- **Backend** `/api/saints` module (chi + sqlc, mirrors `images`):
  - `GET /api/saints?lang=` → index `{id, name, role, image_url}` for all 49.
  - `GET /api/saints/{key}?lang=` → detail `{id, romcal_id, name, role, born,
    died, image_url, works:[{id,title}]}`; `key` matches our id or a romcal id
    (`WHERE id=$1 OR romcal_id=$1`). Works from the graph `WROTE` edges, titles
    from the authored text store.
  - Name resolves from romcal (via a `NameByID` lookup added to `calendar`) or
    the authored name for the 7 non-romcal saints. Image URL built from the
    `image_assets` variants + `R2_PUBLIC_BASE`.
- **Mobile**: Explore became a stack — `ExploreHome` (Saints card) → `SaintsIndex`
  (the 49) → `SaintDetail` (portrait, dates, role, **works list**). Santoral rows
  are tappable → `SaintDetail` (by romcal id); 404 → "no details yet". Contract
  types + `fetchSaints`/`fetchSaint` added; i18n in en/es/la.
- Citing CCC paragraphs in the detail: still deferred (the `CITES` edges exist).

## Data-quality note (already fixed on this branch)

`SAINT.CYRIL` was a scraper phantom (exact union of Cyril of Alexandria + Cyril
of Jerusalem, from a `strings.Contains` double-match). Fixed in `ee4eb8d`:
`matchDict` now keeps the most specific alias, the phantom is removed from the
catalog, and the bare `cirilo`/`cyril` dict keys are gone.
