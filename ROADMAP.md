# Roadmap

Planned work, roughly ordered by dependency, not date. Each item is a sketch —
promote it to a dated design doc in `specs/` before implementing.

---

## 1. Friends & shared streaks

**Problem.** Streaks are solo. A social layer (friends, seeing each other's
streaks) is a strong retention driver.

**Approach.**
- **Friendships** — `friendships(requester_id, addressee_id, status,
  created_at)` with `status` pending/accepted/blocked; request / accept /
  remove endpoints in a new `internal/friends` module (follows the existing
  `server.API` pattern).
- **Find friends** — by email or a share link/code; no public directory to start.
- **Shared streak view** — read friends' current/best streak and today's state
  (reuse the streak summary). Consider a "group streak" (everyone active today)
  as a later add-on.
- **Contracts + mobile** — friend list, requests, and a friends section in the
  streak sheet / a dedicated screen.

**Privacy.** Streak visibility is friends-only; requests require acceptance;
support block/remove. Decide what a friend can see (counts only vs which days).

**Open questions.** Invite mechanism (email vs link/code); group-streak rules;
notification hooks (the shipped notifications feature) for friend requests
and "a friend kept their streak".

---

## 2. Concept graph, Timeline & public MCP

**Problem.** The Neo4j concept graph is thin, so graph-backed features are
stubbed: the `graph_related` tool and cross-reference queries have little to
return, and the **Timeline (Explore)** screen — the app's namesake
chronological view over the graph — is not built yet (its `/timeline`
endpoint and `fetchTimeline` client already exist).

**Approach.**
- **Populate relationships** — saints ↔ verses, councils ↔ dogmas, etc., so
  `graph_related` and cross-reference queries become useful.
- **Scripture cross-references in the Catechism** — map CCC footnotes to verse
  entity IDs (`(:CatechismParagraph)-[:CITES]->(:Verse)`).
- **Timeline (Explore)** — build the screen on the existing endpoint/client.
- **Public MCP server** — expose the existing Genkit tools (`search_scripture`,
  `get_verses`, `search_catechism`, `get_catechism`, `graph_related`) as a
  public MCP endpoint for external hosts (Claude, etc.).

**Progress (saints slice, [`specs/2026-08-27-saints-graph-design.md`](specs/2026-08-27-saints-graph-design.md)).**
Done: `Saint`/`Work` nodes + `CITES`/`WROTE` edges seeded from the catechism
citation catalog; `(:CatechismParagraph)-[:CITES]->(:Verse)` scripture edges;
a thin romcal-compatible `saints` table + 49 curated portraits; a generic
`GET /api/related?ids=&kinds=` endpoint (reused by the catechism reader's
citation row, the verse selection sheet's Related tab, and the Explore saints
index/detail); public MCP endpoint is mounted (`/mcp`).

Also done: `graph_related` (MCP) and `/api/related` share one `related.Service`
(one traversal + labeling path); the verse Related tab's neighbors navigate
(saint → SaintDetail, verse → Bible, paragraph → Catechism).

Remaining in this area:
- **Other citation types as edges + labels** — councils, papal documents,
  Denzinger, liturgical are in the catalog but not yet seeded as `CITES` edges;
  `/api/related` labels them by id until they have resolution (and detail pages).
- **Timeline (Explore)** — Explore only hosts the saints index so far; saints now carry `born`/`died`,
  so `Saint` nodes can populate it.
- **"Cited in the Catechism" on SaintDetail** — the endpoint already answers it
  (`ids=SAINT.X&kinds=CatechismParagraph`); surface it on the profile.
- **LiturgicalDay neighbors** — not yet tappable (need a calendar-day target).

---

## 3. Original-language texts (Hebrew, Aramaic, Greek)

**Goal.** Add the source-language text alongside the modern translations, so a
verse can be read in its original — Hebrew (OT), Aramaic (the Aramaic portions
of Daniel/Ezra/Jeremiah), and Greek (NT, plus LXX Greek for the deuterocanon).

**Candidate sources (PD / open, structured — no HTML scrape needed).**
- **Hebrew OT** — Westminster Leningrad Codex (openscriptures/morphhb,
  tanach.us); the Aramaic passages live inside it.
- **Greek NT** — Nestle 1904 or Byzantine/Robinson-Pierpont (public domain), or
  SBLGNT (free under its own licence — check terms).
- **Greek OT / deuterocanon** — Swete LXX (public domain); Rahlfs is copyright.

**Alignment.** These use their own versification (esp. Psalms, Sirach, the
Greek additions), so this rides on the same `(code, chapter, verse)` remap
problem flagged for the Vulgata-based texts — expect a per-book mapping layer,
not a drop-in. See [`SOURCES.md`](SOURCES.md) for the current version/license
inventory.

**Open questions.** Right-to-left rendering + Hebrew/Greek fonts in the reader;
whether to show morphology/interlinear or plain text first; storage size.

---

## Content & smaller backlog

- **Santoral detail** — *done.* Santoral rows that have a saint profile are
  tappable → `SaintDetail` (portrait hero, dates, works); non-saint feasts stay
  inert. Explore also has a searchable/paginated saints index.
- **Saint bios** — `saints.json`/`saints.meta` (JSONB) is ready but carries no
  prose bio yet; author short bios and show them on `SaintDetail`.
- **Saint name sort** — the index sorts by the full display name, so "San
  Agustín" sorts under S; add a sort key that ignores the San/Santo/Santa
  honorific for A-based ordering.
- **More guided prayers** — Stations of the Cross, Divine Mercy, Angelus.
- **Feast art** — extend curated images beyond the current fixed feasts (rides
  on the shipped image storage/CDN).
- **Profile editing** — edit account profile (ties into the shipped account
  verification work).

---

## Dependencies

- Item 1 (Friends)'s friend-request and streak-nudge alerts layer directly
  on the shipped notifications feature and mailer — both already exist.
- The **Feast art** backlog item depends on the shipped image storage/CDN.

---

## Shipped

- **Account verification & password recovery.** Mandatory 6-digit emailed
  code before a new account can log in; the same code mechanism resets a
  forgotten password, invalidating existing sessions. Resend-backed mailer
  (`internal/mailer`, dev-mode logging fallback so no real account is needed
  locally), a purpose-scoped `auth_codes` table, four new `/auth/verify/*`
  and `/auth/password/*` endpoints, session revocation on password change,
  and the mobile `LoginScreen` verify/forgot/reset flow. See
  [`specs/2026-08-29-account-verification-design.md`](specs/2026-08-29-account-verification-design.md).
- **Own image service (off Wikimedia).** Backgrounds, share images, and
  daily/feast art ship from Cloudflare R2 via the `image_assets` catalog and
  `saecula-cli images` (seed/publish); the daily response carries attribution.
  A dev-only `/img` proxy (`IMAGE_PUBLIC_BASE`) fronts R2 for clients without
  direct internet. No runtime Wikimedia dependency remains.
- **Saints slice of the concept graph** (see item 2 and
  [`specs/2026-08-27-saints-graph-design.md`](specs/2026-08-27-saints-graph-design.md)) —
  `Saint`/`Work` nodes + `CITES`/`WROTE`/scripture edges, a romcal-compatible
  `saints` table, 49 curated portraits, the generic `/api/related` (shared with
  the `graph_related` MCP tool), catechism-reader citations, the santoral
  detail + Explore saints index, and the verse Related tab.
- **Notifications (local).** Streak-reminder, daily-verse, and prayer-prompt
  local notifications (`expo-notifications`), a declarative scheduler that
  reconciles the desired set against what's scheduled, a permission flow, and
  Settings toggles. Backed by a general per-user `user_preferences` store
  (EAV, `GET`/`PATCH /api/preferences`) and a `device_tokens` table + Expo
  push sender built but not yet wired to any trigger (no server-initiated
  content source — liturgical calendar changes, app news — exists yet; that's
  the deferred remote-push half of this item). The same preferences store
  now also carries theme/language/reader-accessibility settings, synced
  across devices/reinstalls. See
  [`specs/2026-08-29-notifications-design.md`](specs/2026-08-29-notifications-design.md).
