# Saecula

A Catholic study and historical application where everything — Bible verses,
Catechism paragraphs, Saints, Councils, Dogmas, and Historical Events — is
connected via a knowledge graph and mapped onto a master chronological
timeline.

## Core architectural principle: concept–text separation

Saecula supports multiple languages and historical text editions without ever
duplicating structural relationships, via a strict dual-database pattern:

| Store | Role | Contents |
|---|---|---|
| **Memgraph** (Bolt/Cypher, Neo4j-compatible) | Language-agnostic **Concept Graph** | Objective historical realities, temporal placement (`start_year`/`end_year`/`era`), theological connections. **No long-form body text.** |
| **PostgreSQL** | Localized **Translation Store** | Multilingual text payloads keyed by `(entity_id, language_code, translation_id)`. |

The two stores are joined by a universal alphanumeric slug, the `entity_id`
(e.g. `JHN.3.16`, `CCC.1422`, `COUNCIL.NICEA.I`), which is the `id` property
of every graph node and the first component of the composite primary key in
PostgreSQL's `text_documents` table.

## Monorepo layout

```
saecula/
├── apps/
│   ├── back/       # Go REST API (chi) + public MCP endpoint — modular APIs, DI composition root
│   ├── cli/        # Go CLI (cobra) — scrape → generic JSON, seed as a separate step
│   ├── mobile/     # React Native app (Expo + TypeScript, Tamagui v2, Zustand, Axios)
│   ├── web/        # Next.js 15 site: landing, the full app, admin panel (plain CSS)
│   └── thesis/     # Thesis proposal sources + JS tool to render them to Word
├── packages/
│   ├── config/     # Shared TS/ESLint/Prettier configs (@saecula/config)
│   ├── contracts/  # Shared API contract types + prayer texts (@saecula/contracts) — single source of truth
│   └── shared/     # Logic, palettes and UI texts the phone and the web share (@saecula/shared), no components
├── libs/
│   ├── apikey/     # Shared Go module: API key minting + hashing (back & cli)
│   ├── canon/      # Shared Go module: canonical catalog of the 73 books
│   ├── db/         # Shared Go module: goose migrations + sqlc queries
│   ├── env/        # Shared Go module: root .env loader
│   └── images/     # Shared Go module: picture sizes + R2 upload (back & cli)
├── deploy/         # Dockerfiles, Compose file, backups: how to run it on a server
├── scripts/
│   └── e2e.sh      # Repo-wide E2E orchestrator (compose + seed + back → delegates Maestro)
├── package.json    # bun workspaces + Turborepo root
├── turbo.json      # Turborepo task pipeline
├── bun.lock        # single lockfile for all JS/TS workspaces
├── go.work         # Go workspace tying back + cli + libs together
├── .mcp.json       # Local MCP server for agents (points at the dev backend)
└── README.md
```

### Tooling

- **bun** — the package manager and script runner. One `bun.lock` at the root
  covers every `apps/*` and `packages/*` workspace; `bun install` at the root
  links them.
- **Turborepo** — task pipeline (`build`, `typecheck`, `lint`, `format`,
  `test`, `dev`) with caching and parallelism: `bun run typecheck`,
  `bun run lint`, `bun run test`.
- **Go workspace** (`go.work`) — ties `apps/back`, `apps/cli` and `libs/*`
  together for `go build`/`go test`.
- **Database** — schema is [goose](https://github.com/pressly/goose) migrations
  in `libs/db/migrations/`, applied with `bun run migrate`; query code is
  [sqlc](https://sqlc.dev)-generated from `libs/db/queries/` into `libs/db/gen`
  (regenerate with `sqlc generate` in `libs/db`). Both live in the `libs/db`
  module so back (and future services) share one schema + query layer.
- **Extra Go tools** — `bun run dev` needs [`air`](https://github.com/air-verse/air)
  (backend hot reload), `bun run lint` needs
  [`golangci-lint`](https://golangci-lint.run) v2 (config in `.golangci.yml`),
  and regenerating queries needs the [`sqlc`](https://sqlc.dev) CLI. Install
  them with `go install` (they land in `$(go env GOPATH)/bin`, which must be on
  `PATH`). goose runs as a library via `bun run migrate`, so no goose CLI is
  needed.

Common commands from the repo root:

```bash
bun install           # install + link all workspaces
bun run typecheck     # tsc across the packages, the mobile app and the web
bun run lint          # golangci-lint (back + cli) + eslint (mobile)
bun run format        # gofmt (back + cli) + eslint --fix (mobile)
bun run test          # go test (back + cli), jest (mobile), bun test (web + shared)
bun run e2e           # full pipeline: compose + seed + back + Maestro (dev build)
```

The backend integration tests need the seeded databases: with them down,
`go test` in `apps/back` skips the whole suite and still prints `ok`. Run it
with `-v` to see which happened.

The mobile app's Maestro runner is **independent** — from `apps/mobile`:

```bash
bun run maestro          # build + install the dev build, then run flows
bun run maestro:fast     # reuse the installed dev build (skip the rebuild)
```

The runner builds a dev build (`expo run:android`) and loads the Metro bundle
through the dev-client deep link (`saecula://expo-development-client/?url=…`),
which skips the launcher/dev-menu screen — no overlay to dismiss.
`maestro:fast` (or `--no-build` / `E2E_BUILD=0`) skips the native rebuild and
reuses whatever dev build is already installed — use it whenever only JS
changed (Metro reloads it), rebuild only when native deps or config change.

`scripts/e2e.sh` (the repo-wide orchestrator) brings up the infrastructure
(databases, seed, backend) and then **delegates** the device/Metro/Maestro
phase to `apps/mobile/scripts/maestro.sh`, so the mobile suite can be run on
its own without the full pipeline.

## Dependency injection

Both Go apps follow constructor injection everywhere:

- **Backend** — `main.go` is the single composition root. Infrastructure
  (`pgxpool.Pool`, Neo4j driver) is built once and injected into
  repositories (`auth.UserRepository`, `timeline.GraphRepository`,
  `timeline.TextRepository`), which are injected as **interfaces** into the
  API handlers. The HTTP server receives fully-built `server.API` modules —
  adding a new API is: implement `Pattern() + Routes()`, add one line in
  `main.go`. No globals, no singletons.
- **CLI** — the scraper receives an injected `Fetcher` (swappable for
  fixtures/caching); the seeder receives `TextStore` and `GraphStore`
  interfaces whose Postgres/Neo4j implementations are wired in the command
  layer. Document→store mapping is pure and unit-testable.

## Getting started

### 1. Start the databases

```bash
docker compose up -d
bun run migrate          # apply the schema (goose)
```

- PostgreSQL on `localhost:5432` (user `saecula`, password `saecula_dev_password`, db `saecula`).
  The schema lives in `libs/db/migrations/` (goose) and is applied by
  `bun run migrate` — one owner, run it after the database is up and whenever
  new migrations land. Query code is generated from `libs/db/queries/` with
  sqlc (`sqlc generate` in `libs/db`).
- Memgraph on `bolt://localhost:7687` (Bolt/Cypher, Neo4j-compatible; the
  `neo4j-go-driver` connects to it unchanged). Community edition runs with
  auth off, so the configured `NEO4J_USER`/`NEO4J_PASSWORD` are accepted and
  ignored. For a browser UI, run the optional Memgraph Lab image.

### 2. Run the backend

```bash
cd apps/back
go mod tidy
go run .
```

The API listens on `:8080`. Configuration is environment-driven
(`HTTP_ADDR`, `POSTGRES_DSN`, `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`,
`JWT_SECRET`, `JWT_EXPIRATION`); defaults match docker-compose. The
backend rate-limits `/auth` per client IP (`AUTH_RATE_PER_MIN`, default 10).
**Behind a reverse proxy, set `TRUSTED_PROXIES`** to its CIDRs (e.g.
`10.0.0.0/8`): unset, `X-Forwarded-For` is ignored and every user would share
the proxy's budget. The Next.js server counts as a proxy for web users.

The chat assistant is enabled only when `GEMINI_API_KEY` is set — with `CHAT_MODEL`
(default `googleai/gemini-flash-latest`), `CHAT_MAX_TOOL_ITERS`,
`CHAT_MAX_OUTPUT_TOKENS` and `CHAT_RATE_PER_MIN` as the tuning knobs. Each user can ask
`CHAT_PER_DAY` questions a day (default 30, `0` for no limit).

**Google sign-in** is on only when `GOOGLE_CLIENT_ID` is set; without it the
endpoint answers 503, the phone hides its button and the web shows it disabled. In
Google Cloud, under *Google Auth Platform*:

1. Fill in the branding (consent screen) with the domain and the links to
   `/privacidad`, and publish it. The app asks only for the basic profile.
2. Create a client of type **Web application**. Its authorized JavaScript
   origins are the site's address, `http://localhost` and `http://localhost:3000`
   (Google wants both for a local site). This one id goes in the three
   variables: `GOOGLE_CLIENT_ID` (backend), `EXPO_PUBLIC_GOOGLE_CLIENT_ID`
   (phone) and `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (web).
3. Create a client of type **Android** for the package `com.saecula.app` with the
   SHA-1 of each key that signs the app: the upload key (`eas credentials`) and
   the app signing key (Play Console, *App integrity*). Its id is not used
   anywhere, but without it Google rejects the phone with `DEVELOPER_ERROR`.

### 3. Scrape and seed data

Every scraped text, its edition, and its copyright status is inventoried in
[`SOURCES.md`](SOURCES.md).

**Interactive mode** — running `saecula-cli` with no arguments in a
terminal (or `saecula-cli interactive`) starts a guided wizard. Its menus are
built from the commands and flags below, so everything they can do is there:
pick a command, change the flags you need, choose "▶ Run". It then prints the
equivalent command line and executes exactly that. A new command or flag needs
no wizard code; register it with `choiceVar`, `markJSONFile` or `markSecret`
(`apps/cli/cmd/flags.go`) to get a select, file suggestions or a hidden value.

The CLI is a two-stage pipeline with a strict separation:

**Stage 1 — scrape (default command, no database involved).** Downloads a
**complete Bible** into **one generic JSON document**: 73 books → chapters →
verses. Pick the source with `--source`:

- `cee` (default) — Sagrada Biblia CEE 2011 (Spanish, `conferenciaepiscopal.es`)
- `nova` — Nova Vulgata (official Latin, `vatican.va`)
- `web` — World English Bible, Catholic Edition (English, `ebible.org`)

```bash
cd apps/cli
go mod tidy

go run . scrape bible                 # CEE (Spanish), → data/bible_cee.json
go run . scrape bible --source nova   # Nova Vulgata (Latin)
go run . scrape bible --source web    # WEB-CE (English)
```

See [`SOURCES.md`](SOURCES.md) for editions, licensing, and cross-language
versification notes.

Books are identified by the **canonical catalog** (`libs/canon`, a shared
Go module used by both the CLI and the backend): USFM codes (`GEN`, `JHN`,
`1CO`…) and shared English slugs (`genesis`, `john`, `1-corinthians`…)
that are identical for every Bible source — each source only maps its own
URLs onto the catalog (see `ceeSlugByCode` in `internal/scrape/cee.go`).
Composition years and era per book also come from the catalog. Adding a
new Bible source = one scraper that maps its pages to the same catalog.

**Stage 2 — seed (separate command).** Loads generic JSON documents
(scraped or handwritten — see `data/` samples) into both stores:

```bash
go run . seed --file data/bible_cee.json --file data/bible_web_ce.json
go run . seed --file data/catechism_ccc_es.json --file data/catechism_ccc_en.json --file data/catechism_ccc_la.json
go run . seed --file data/readings_vaticannews.json --file data/readings_usccb.json
```

The English Bible (`bible_web_ce.json`) is what the app reads in English, and
where the assistant looks when a tool call names no language.

**The Mass readings run out.** The files hold a fixed range of dates (see
[`SOURCES.md`](SOURCES.md)); extend it before the last one, then seed again:

```bash
go run . scrape readings --from 2027-04-04 --to 2027-07-31   # published ~3 months ahead
```

Seeding a day replaces its readings, so when two files cover the same date the
last one wins. Load `readings_usccb.json` last: it is the lectionary itself.
Vatican News does not publish the psalm, so `scrape readings` adds it from the
lectionary table in `internal/scrape/lectionary_psalms.json`.

Seeding is idempotent: PostgreSQL texts upsert via `ON CONFLICT`, Neo4j
nodes and relationships via `MERGE`.

**Basic seed + dev logins.** `--test-user` seeds `test@saecula.app` and
`--test-admin` seeds `admin@saecula.app`, both with password `saecula123` and
already verified (Postgres only, no graph needed). Combine with a data file for
a one-shot basic setup, or run them alone:

```bash
go run . seed --file data/bible_cee.json --test-user   # basic data + login
go run . seed --test-user --test-admin                 # just the logins
```

**Verse & image of the day.** `daily` upserts curated rows into
`daily_features` (Postgres); a date without a row gets the built-in rotation
(`libs/canon/daily.go`), the same one `--fill` writes. A verse may be one reference or a
same-chapter range. `data/daily_feasts.json` covers the major fixed feasts (its
`MM-DD` dates apply to `--year`); the rest of the year uses the fallback.

```bash
go run . daily --file data/daily_feasts.json --year 2027         # the feasts of a year
go run . daily --file data/daily_feasts.json --year 2027 --fill  # every day of it
go run . daily --file data/daily_2027.json                       # hand-picked, January to July 2027
go run . daily --date 2026-08-06 --verse MAT.17.2 --image https://…
```

`--fill` seeds all 365 days: feast days from the file, every other day from a
built-in verse rotation pool.

**Image catalog.** Curated art (Home backgrounds, daily feature images) lives
in Cloudflare R2 with metadata in the `image_assets` table, tracked in
`data/images.json`:

```bash
go run . images seed --file data/images.json     # local dev: metadata only, no R2 creds
go run . images publish --file data/images.json  # curator-only: resize + upload to R2
```

`images seed` upserts the manifest's rows (including the already-published R2
URLs) into `image_assets` — no binaries, no R2 access, safe for local dev and
CI. `images publish` is curator-only: it downloads each source image, resizes
it to the configured variant widths, uploads the results to R2, and rewrites
`data/images.json` in place with the published URLs. It needs `R2_ENDPOINT`,
`R2_ACCESS_KEY`, `R2_SECRET`, `R2_BUCKET`, and `R2_PUBLIC_BASE` in the
environment. Local dev never needs those — it reads the public R2 URLs
straight out of the (committed) manifest, so there's no MinIO and no image
binaries in git.

### 4. Run the mobile app

UI built with **Tamagui v2** (React 19 + React Native 0.81 / Expo SDK 54,
New Architecture; config preset `@tamagui/config/v5`, babel plugin for
compile-time optimization), navigation with React Navigation bottom tabs,
state with Zustand, HTTP with Axios, i18n with **i18next/react-i18next**
(`src/i18n/` — English, Spanish and Ecclesiastical Latin UI locales; the
first launch follows the device language via `expo-localization`, and the
persisted language switcher drives both the UI locale and the `?lang=`
content parameter from a single store). Translation keys are typed against
the English reference locale — a typo in `t('...')` is a compile error.

Five tabs in a liturgical theme (mode × accent):

- **Home** — daily rotating sacred-art background (curated art served from
  our own Cloudflare R2 bucket, picked deterministically by day) with the
  verse of the day, quick actions and a highlighted card for the day's
  celebration and saint.
- **Bible** — full reader: book + version picker (from `/api/bible`),
  chapter grid, verse-numbered text, prev/next chapter navigation that
  crosses book boundaries. Reading position persists across launches.
- **Catechism** — infinite-scroll reader of the numbered CCC paragraphs
  (from `/api/catechism`).
- **Explore** — searchable saints index with profiles; the chronological
  timeline will live here too (see Roadmap).
- **Calendar** — a hub of dated sections: daily Mass readings (with a date
  picker), the santoral (saints by month), and celebrations (the liturgical
  year by month, each tappable for a detail sheet linking to its readings),
  all from `/api/readings` and `/api/calendar`.
**Ask**, the AI chat (streaming thread, tool calls with friendly labels, a
details sheet with model + tools + references, suggested questions, a floating
input with a bottom fade, and per-message actions), opens from Home rather than
from a tab.

Profile/settings (theme, accent, language, translation) is reached from a
button in the Home header, not a tab. **Prayers** are opened the same way
(Home header / quick action): a hub of individual prayers — each on its own
page with an EN/ES/LA selector — and a full-screen, step-by-step guided
Rosary that walks the day's mysteries bead by bead. From Profile, users can
access **Saved Verses** — a personal collection of bookmarked Bible verses
with optional highlights (5 colours) and personal notes. Tapping any verse
in the Bible reader opens a context menu to save, highlight, annotate, or
share it. Sharing offers three options: a styled image card (via
react-native-view-shot), a deep link, or plain text. Profile also has the
feedback form, the store rating, the privacy policy and the account deletion.

The app targets Android and iOS only; the browser has its own app in `apps/web`.

```bash
cd apps/mobile
bun install
bun run start
```

The backend URL comes from `.env` (`EXPO_PUBLIC_API_URL`, default
`http://localhost:8080` — copy `.env.example` to `.env` and adjust).
`localhost` works for the iOS simulator; the Android emulator (AVD)
needs `http://10.0.2.2:8080`; a physical device or Waydroid needs
your machine's LAN IP, e.g. `http://192.168.1.9:8080` (the `e2e.sh`
orchestrator detects this automatically). Expo inlines the
variable at bundle time, so **restart `expo start` after editing `.env`**.
Every request is logged to the Metro/browser console in dev
(`[api] → …` / `[api] ← …`).

**Crash reports** come from Google Play alone (Play Console, *Android vitals*):
no crash SDK, and nothing to configure. A build uploaded as an app bundle carries
its R8 mapping, so native stack traces arrive readable; a crash in JavaScript
shows its message and the position in the Hermes bundle. There is no error
boundary on purpose: a caught error would never reach the console.

### 5. Run the web

`apps/web` is a **Next.js 15** App Router site with the same features as the
phone app, written for the browser: plain CSS, its own components, and only data
and pure logic shared through `packages/shared`. Push notifications are the one
thing it does not have.

The app's pages ask for a login (the same account as the phone): the seeded texts
are copyrighted and not cleared for public distribution, see
[`SOURCES.md`](SOURCES.md).

| Route | Content |
|---|---|
| `/` | Public landing; a signed-in user goes to `/hoy` |
| `/login`, `/privacidad`, `/privacy`, `/eliminar-cuenta` | Public: sign-in and recovery, privacy policy (ES/EN), account deletion |
| `/bienvenida` | The five steps with Ignis, shown once, after the first sign-in of an account |
| `/hoy` | Celebration, image and verse of the day, readings, Catechism, saint |
| `/biblia/[book]/[chapter]/[verse]`, `/catecismo/[number]` | Readers; choosing a verse opens its notes, highlights and related texts |
| `/oracion`, `/oracion/[id]` | Prayers and the guided ones, step by step |
| `/calendario`, `/santos`, `/santos/[id]` | Liturgical calendar with the readings of each day, saints |
| `/preguntar` | Ask (AI chat); needs `GEMINI_API_KEY` in the backend |
| `/guardado`, `/racha`, `/perfil` | Saved verses, streak, settings and account |

```bash
cd apps/web
bun install
bun run dev     # http://localhost:3000
```

The site consumes the **same Go API** as the phone: Next proxies `/api` and
`/auth` to `BACKEND_URL` (default `http://localhost:8080`). That variable and the
`NEXT_PUBLIC_*` ones in [`.env.example`](apps/web/.env.example) are read **at
build time**, so changing them needs a new build.

The card for sharing a verse is drawn on a canvas with the picture of the day, so
the R2 bucket must allow the site's origin for `GET` in its CORS policy. Without
it the card is drawn on a plain background.

The landing shows pictures of the app on Christmas Day, in the three languages
(`apps/web/public/screens`). They are taken by hand: 1440x900 for the computer and 390x844
for the phones, saved as WebP 1800 and 600 pixels wide. The phone at the top (`home.webp`) is
drawn in Blender from one of them: `apps/web/art/phone.py` says how. Draw it again when the
home of the app changes.

Admin panel routes (`/admin/*`) require an account with the `admin` role — see the next section.

### 6. Run the admin panel

The admin panel is built into `apps/web` on top of `/api/admin/*`. The backend
checks `users.role` on every request, so revoking it takes effect immediately.
There is no endpoint that grants it; outside of dev, promote an account with
`UPDATE users SET role = 'admin' WHERE email = '…';`.

```bash
# In apps/web:
bun run dev     # then visit http://localhost:3000/login
```

The panel has no login of its own. Sign in to the site with `admin@saecula.app` / `saecula123`
(seeded via `saecula-cli seed --test-admin`) and open "Admin" in the menu, or in the profile on a
phone; only admins see it. Admin routes:

- `/admin` — today and the next six days as the app shows them, how far each kind
  of content reaches, and the last comments
- `/admin/diario` — a month at a time: the verse, Catechism paragraphs, picture
  and own celebration of each day. A verse has to exist in the three languages.
- `/admin/imagenes` — upload pictures, edit their credits, delete unused ones.
  Uploading needs the `R2_*` credentials in the backend's environment.
- `/admin/santos` — a saint's portrait, feast, years and names
- `/admin/grafo` — interactive graph visualization + node relationship editor
- `/admin/nodos` — CRUD for concept nodes (with JSON props editor)
- `/admin/textos` — search entities and edit translations (EN/ES/LA)
- `/admin/comentarios` — what users send from the feedback form, and the answers of the
  assistant they report

**Once the panel is in use, the database is the source of truth.** `saecula-cli
daily`, `images seed` and the saints seed overwrite what the panel saved for the
same dates and ids.

## Running it on a server

See [`deploy/README.md`](deploy/README.md): Docker Compose with HTTPS, nightly backups, and the
deletion of logs and backups that the privacy policy promises.

## End-to-end testing (E2E)

The E2E suite drives the **full native pipeline** — docker-compose databases,
`saecula-cli` seed, the Go backend, and the app on an Android emulator — with
**Maestro** flows (`apps/mobile/.maestro/*.yaml`). No web build involved.

### Prerequisites

- Docker, Go, Bun, and the Maestro CLI (`curl -Ls https://get.maestro.mobile.dev | bash`)
- An Android emulator (AVD) running and booted, with `adb` on `PATH`

### Running

**Full pipeline (infra + Maestro)** — from the repo root:

```bash
bun run e2e            # compose + seed + back + emulator + maestro (dev build)
```

**Maestro only** — from `apps/mobile` (assumes the backend and databases are
already up):

```bash
bun run maestro          # build + install, then run flows
bun run maestro:fast     # reuse the installed dev build (skip the rebuild)
```

`maestro:fast` (`--no-build` / `E2E_BUILD=0`) skips `expo run:android` and
reuses the installed dev build; only JS changes are needed for most flows
(Metro serves them), so rebuild only when native deps or config change. The
full pipeline honors `E2E_BUILD=0` too: `E2E_BUILD=0 bun run e2e`.

The `maestro` runner is self-contained and independent; the repo-wide
`scripts/e2e.sh` orchestrator brings up the infrastructure (databases, seed,
backend) and then **delegates** the device/Metro/Maestro phase to
`apps/mobile/scripts/maestro.sh`.

The runner builds a **dev build** (`expo run:android`) and loads the Metro
bundle through the dev-client deep link
(`saecula://expo-development-client/?url=…`), which loads the project directly
and skips the launcher/dev-menu screen — nothing to dismiss.

The orchestrator auto-detects the host's LAN IP (`ip route get 8.8.8.8`, e.g.
`192.168.1.9`) and uses it for both the dev-client bundle URL (`<host>:8081`)
and the backend API URL (`http://<host>:8080`) — this works on Waydroid,
physical devices and adb targets, not just the classic AVD (whose `10.0.2.2`
alias is only reachable from inside that AVD). Override with
`EXPO_PUBLIC_API_URL`.

The orchestrator needs exactly **one** Android target. Set `E2E_DEVICE=<serial>`
to pin a specific device/emulator when several are attached (`adb devices` for
the serial); otherwise it fails and lists them.

The orchestrator (`scripts/e2e.sh`) does, in order:

1. Starts Postgres + Memgraph (`docker compose up -d`) and waits for health.
2. Applies the migrations and seeds the databases idempotently: the CEE and
   WEB-CE Bibles, the Catechism in EN/ES/LA, the readings of both sources, the
   daily features, and the test account
   `test@saecula.app` / `saecula123` (`--test-user`).
3. Builds and starts the backend on `:8080` (it is stopped on exit).
4. Delegates the device/app/Metro/Maestro phase to
   `apps/mobile/scripts/maestro.sh`, which:
   - verifies the Android target (single device or `E2E_DEVICE`) and pins the
     **emulator clock** to the seeded anchor date (default `2026-08-15`) and
     the locale to `es-ES`;
   - installs the app via `expo run:android` (dev build);
   - starts Metro and opens the dev-client deep link to load the bundle
     directly, then runs `maestro test apps/mobile/.maestro`.

### Anchored date

The flows assert content that must be **seeded**: the 2026-08-15 Mass readings
(Assumption), the Prologue of the Catechism, paragraph 1422, etc. The suite is
therefore pinned to the seeded day in two places:

- the **server clock** (host) — feeds `/api/bible/daily` and `/api/calendar/daily`
  on Home;
- the **emulator clock** — feeds the readings screen's "today" (the app resolves
  it from the device's **local** date via `client.todayLocalISO`) and the
  date-picker month. The orchestrator sets it via `adb shell date` (needs
  `adb root`, standard on AVDs).

Change `E2E_ANCHOR_DATE` (and re-seed) to move the suite to a different day.
Individual flows are self-contained: each logs in with the seeded account when
needed and forces the Spanish UI language, so they can also be run alone, e.g.:

```bash
maestro test -e DEV_URL='saecula://expo-development-client/?url=http%3A%2F%2F10.0.2.2%3A8081' \
  apps/mobile/.maestro/readings.yaml
```

### Flow coverage and visualization objectives

Each flow is self-contained (it boots the app, logs in with the seeded account
and forces Spanish) and asserts that its page/section **renders the expected
content** — the goal is to catch anything that stops a screen from displaying.
The suite is anchored to the seeded day `2026-08-15` (Assumption); the
readings flow derives its expected "next day" label from that anchor + 1 day,
matching how the app resolves "today" from the device's local date.

| Flow | Page / section | Visualization objective (what it asserts renders) |
|---|---|---|
| `00_launch` | Bootstrap | The app cold-starts to the login screen, the seeded account signs in, the UI language is forced to Spanish, and Home shows its header (`Inicio`). Shared by every other flow. |
| `auth` | Login + Profile | Sign-in lands on Profile showing the account (`test@saecula.app`), sign-out returns to the login screen, wrong credentials display the backend error, and correct credentials land back on Home. |
| `home` | Home + carousel + quick actions + tab bar | Home renders the verse-of-the-day and catechism-of-the-day carousel pages (swiping between them shows the `CCC n` reference), the celebration-of-the-day card, and the quick actions (`Preguntar`, `Oración`); the prayers hub opens from the quick action, and the tab bar navigates Home ↔ Calendar. |
| `bible` | Bible reader | A chapter renders with its location header, the book/chapter picker opens `Génesis 2` and `Mateo 5`, and full-text search shows results and jumps to the exact verse (Juan 19,25), which renders after the chrome compacts. |
| `catechism` | Catechism reader | The Prologue section renders, and searching `1422` jumps to its section (`La Penitencia y la Reconciliación`) with the penance text visible. |
| `chat` | Ask (AI chat) + history | The `Preguntar` quick action opens the chat with its `Preguntar` header, the history screen renders (`Historial`, empty after a fresh boot), and back navigation returns Home. Sending a message needs a `GEMINI_API_KEY`, so the flow only asserts rendering. |
| `prayers` | Prayers hub + prayer + guided Rosary | The hub renders (`Oraciones guiadas`), an individual prayer's body switches EN → LA (`Our Father` → `Pater Noster`), and the guided Rosary renders its start button and first step (`Señal de la Cruz`). |
| `readings` | Calendar hub → daily readings | The hub renders (`Lecturas del día`, `Santoral`), the day's readings scroll through First/Second reading and Gospel, the date picker opens anchored to August 2026 and jumps to "today", and the next/prev day steppers update the fixed date header. |
| `settings` | Profile + Settings | Profile renders the account, Settings renders theme/accent/language/translation rows, the theme modes (AMOLED/Claro/Oscuro) switch, the language switcher persists (Español ↔ English), and back navigation returns to Home. |

## API

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/auth/register` | — | `{email, password}` → user; emails a 6-digit code |
| `POST` | `/auth/login` | — | `{email, password}` → JWT + user (403 until verified) |
| `POST` | `/auth/google` | — | `{id_token}` → JWT + user, with `first_sign_in` when the account is new (503 without `GOOGLE_CLIENT_ID`, 409 if the email belongs to a password account Google cannot vouch for) |
| `POST` | `/auth/verify/{request,confirm}` | — | Resend the code / `{email, code}` → JWT + user, with `first_sign_in` |
| `POST` | `/auth/password/{forgot,reset}` | — | Email a reset code / `{email, code, new_password}` |
| `GET` | `/api/timeline` | Bearer | Hybrid graph+text query (below) |
| `GET` | `/api/bible/books?lang=` | Bearer | Canonical catalog + chapter counts of the edition, localized names |
| `GET` | `/api/bible/{book}/{chapter}?lang=&translation=` | Bearer | One chapter's verses; `{book}` is a USFM code (`JHN`) or slug (`john`) |
| `GET` | `/api/bible/translations` | Bearer | Available editions in the translation store |
| `GET` | `/api/bible/search?q=&lang=&translation=` | Bearer | Full-text verse search in one language or edition |
| `GET` | `/api/bible/daily?lang=&translation=` | Bearer | Verse (or range) + image of the day; curated `daily_features` row, else built-in rotation |
| `GET` | `/api/readings/{daily,date}?lang=&translation=` | Bearer | Day's Mass readings in order: citations + localized verse text; `alternative` marks an option for the one before |
| `GET` | `/api/calendar/{daily,date}?lang=` | Bearer | Liturgical day (santoral + temporal cycle) |
| `GET` | `/api/calendar/year/{year}?lang=` | Bearer | Whole gregorian year of the General Roman calendar |
| `GET` | `/api/catechism?lang=&from=&limit=` | Bearer | Paginated CCC paragraphs |
| `GET` | `/api/catechism/search?q=&lang=` | Bearer | Full-text paragraph search |
| `GET` | `/api/catechism/{number}?lang=` | Bearer | One CCC paragraph |
| `GET` | `/api/saints?q=&month=&sort=&limit=&offset=&lang=` | Bearer | Paginated saints index |
| `GET` | `/api/saints/{key}` · `/api/saints/romcal-ids` | Bearer | One profile (`SAINT.*` or romcal id) / calendar ids that have one |
| `GET` | `/api/related?ids=&kinds=&lang=` | Bearer | Graph neighbors of one or more entities |
| `GET` | `/api/images/background` | Bearer | Background art of the day |
| `GET` `POST` | `/api/bookmarks`, `/api/bookmarks/group` | Bearer | List / save verses, alone or as a group |
| `GET` `PUT` `DELETE` | `/api/bookmarks/{entityID}[/highlight,/note]`, `/by-id/{id}`, `/group/{groupID}` | Bearer | Read, annotate or remove a saved verse or group (404 if it was not saved with `POST` first) |
| `POST` `GET` | `/api/streak/checkin`, `/api/streak`, `/api/streak/history?from=&to=` | Bearer | Credit a day / summary / past activity |
| `GET` `PATCH` | `/api/preferences` | Bearer | Synced theme, language, reader and notification settings |
| `GET` `DELETE` | `/api/account` | Bearer | The role and how the user signs in / delete the account and all its data (asks for the password or a fresh Google token) |
| `POST` | `/api/feedback` | Bearer | Send a comment, or report an answer of the assistant (`question`, `answer`) |
| `GET` | `/api/feedback` | **Admin** | Read the comments |
| `POST` `DELETE` | `/api/notifications/token[/{token}]` | Bearer | Register / remove a device push token |
| `POST` | `/api/chat` | Bearer | Streaming chat (SSE: token, tool_start, tool_end, done, error) |
| `GET` | `/api/chat/conversations` | Bearer | List the user's conversations |
| `GET` | `/api/chat/conversations/{id}` | Bearer | One conversation + messages (metadata: model, tool calls) |
| `DELETE` | `/api/chat/conversations/{id}` | Bearer | Delete a conversation |
| `POST` | `/api/keys` | Bearer | Mint an API key; the plaintext is returned **once** |
| `GET` | `/api/keys` | Bearer | The user's live keys (prefix + usage totals, never the secret) |
| `GET` | `/api/keys/usage?days=` | Bearer | Per-key, per-day, per-tool call counts |
| `DELETE` | `/api/keys/{id}` | Bearer | Revoke a key |
| `GET` | `/api/admin/graph`, `/api/admin/graph/meta` | **Admin** | Nodes with the links between them / known labels and types |
| `GET` `POST` `PATCH` `DELETE` | `/api/admin/nodes[/{id}]` | **Admin** | Concept nodes; a patch merges props and `null` removes one |
| `POST` `DELETE` | `/api/admin/relationships` | **Admin** | `{source, target, type}` |
| `GET` `PUT` `DELETE` | `/api/admin/texts[/{id}]` | **Admin** | Search entities, edit their translations |
| `GET` | `/api/curation/coverage?from=` | **Admin** | The dates of the next twelve months that have each kind of content |
| `GET` `PUT` | `/api/curation/days?from=&to=`, `/api/curation/days/{date}` | **Admin** | Up to 62 days / save a whole day; without a verse it goes back to the rotation |
| `GET` `POST` `PUT` `DELETE` | `/api/curation/pictures[/{id}]` | **Admin** | Picture catalog; `POST` takes the file (up to 20 MB, 503 without the R2 credentials), `DELETE` answers 409 while it is in use |
| `GET` `POST` `PUT` | `/api/curation/saints[/{id}]` | **Admin** | Saints with their portrait, feast, years and names |
| `POST` `GET` | `/mcp` | **API key** | Public MCP endpoint (below) |
| `GET` | `/health` | — | Liveness probe |

New APIs implement the `server.API` interface (`Pattern()`, `Routes()`) and
are registered in `main.go` as public (own mount point) or protected
(mounted under `/api` behind the JWT middleware).

### Public MCP endpoint

`/mcp` serves the assistant's tool layer (`internal/mcptools` — Scripture,
Catechism and concept-graph reads) over MCP's Streamable HTTP transport, so an
external host such as Claude can read the library directly. The tools are
defined once and used by both transports: the in-process chat agent takes them
as Genkit tools, and `internal/mcpapi` adapts the same `ai.Tool` values to MCP,
forwarding each JSON Schema verbatim so the contract an external model sees
matches the one the tool validates against.

It needs no `GEMINI_API_KEY` — the tools are reads over our own stores and the
host brings its own model. Only chat needs a provider key.

**Authentication is an API key, never the app's JWT** (and a key is refused on
`/api`). Keys are `sk_saecula_<32 random bytes>`; only their SHA-256 is stored,
so a key is shown exactly once, at creation. Revoking sets `revoked_at` rather
than deleting, keeping a prefix seen in a log traceable. Rate limit is per key
per minute (`MCP_RATE_PER_MIN`, default 60), answered with `429` +
`Retry-After`. Every tool call increments a `(key, UTC day, tool)` row in
`api_key_usage`, which is what `/api/keys/usage` and the app's API keys screen
read.

Local testing: `.mcp.json` at the repo root points at `http://localhost:8080/mcp`
with the dev key that `saecula-cli seed --test-user` installs, so an agent can
exercise the tools right after seeding. That key is dev-only — `--test-user`
refuses to run under `APP_ENV=production`.

```bash
curl -s -X POST http://localhost:8080/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -H 'Authorization: Bearer sk_saecula_dev_local_only' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

### The hybrid timeline query

```
GET /api/timeline?start_year=-100&end_year=451&lang=es&translation=jerusalem_1976
Authorization: Bearer <token>
```

1. **Graph** — fetch every concept node whose lifespan overlaps
   `[start_year, end_year]` (negative years = BC), ordered chronologically.
   Verses and Catechism paragraphs are left out: they carry a year too, but
   there are 38,000 of them.
2. **PostgreSQL** — bulk-fetch the localized `raw_content` for all returned
   `entity_id`s in the requested `lang` (optionally pinned to a specific
   `translation` edition), then join in memory.

Nodes with no translation in the requested language still appear on the
timeline — only their `text` field is absent.

## Graph schema (Memgraph)

All nodes carry the global temporal properties `start_year` (integer,
negative = BC), `end_year` (integer), and `era` (e.g. `"Patristic"`,
`"Medieval"`).

| Label | Own properties |
|---|---|
| `Verse` | `id`, `book`, `chapter`, `number` |
| `Saint` | `id`, `name_en`, `name_es`, `name_la`, `is_doctor` |
| `PatristicDocument` | `id`, `title_en`, `title_es` |
| `CatechismParagraph` | `id`, `official_number` |
| `Council` | `id`, `name_en`, `name_es`, `location` |
| `Dogma` | `id`, `name_en`, `name_es`, `short_definition_es` |
| `HistoricalEvent` | `id`, `title_en`, `title_es` |
| `Work` | `id` |
| `LiturgicalDay` | `id`, `date`, `title`, `lectionary` |

Relationships created by the seeder so far: `(:Verse)-[:FOLLOWS]->(:Verse)`
(canonical order), `(:LiturgicalDay)-[:READS_* {position, alternative}]->(:Verse)`,
`(:CatechismParagraph)-[:CITES]->` verses, saints and works, and
`(:Saint)-[:WROTE]->(:Work)`.

Relationships pending: `(:Saint)-[:READS]->(:Verse)` and
`(:Council)-[:DEFINES]->(:Dogma)`.

## Relational schema (PostgreSQL)

The migrations in `libs/db/migrations/` are the reference; in short:

- `users(id UUID PK, email UNIQUE, password_hash, google_sub, email_verified, password_changed_at, role)`;
  an empty `password_hash` means the account only signs in with Google
- `auth_codes` — hashed verification/reset codes, with attempts and expiry
- `text_documents(entity_id, language_code, translation_id, raw_content, metadata JSONB)`
  with composite `PRIMARY KEY (entity_id, language_code, translation_id)`
- `daily_features(feature_date PK, verse_ids TEXT[], image_url)` — curated
  verse (or range) and background image per date; seeded via `saecula-cli daily`
  and edited in the admin panel
- `own_celebrations(feature_date PK, names JSONB, rank, color)` — a celebration of
  our own, which takes the first place of its day in the embedded calendar
- `image_assets` — art catalog (attribution + R2 variants)
- `saints` — profile data, joined to the graph by `id` and the calendar by `romcal_id`
- `user_saved_verses` — bookmarks, highlights and notes, optionally grouped
- `activity_days` — one row per user, day and activity; streaks are computed from it
- `user_preferences`, `device_tokens` — synced settings and push tokens
- `chat_conversations`, `chat_messages` — Ask history
- `api_keys`, `api_key_usage` — MCP credentials and per-day usage
- `feedback` — what users write from the app and the web, with the question and the answer when
  they report one

Every user table cascades from `users`, so deleting the account deletes it all.

## Roadmap

Shipped: Bible reader, daily Mass readings, santoral, celebrations (with
tap-through detail), the Catechism in English/Spanish/Latin (Bible-style
reader with a collapsible section picker and a translation switch), an
immersive reading mode with adjustable font size, curated daily verse/image,
a prayers hub with a step-by-step guided Rosary, **reader search** (the
magnifier in the Bible and Catechism headers jumps to the exact verse or
paragraph), a fully-scraped Catechism, and **Ask — AI chat** (streaming
thread, tool calls, details sheet, suggested questions, floating input,
per-message actions).

Planned work — roughly by dependency — lives in [`ROADMAP.md`](ROADMAP.md):
notifications, migrating the daily/feast-day art off Wikimedia onto our
Cloudflare R2 bucket (home/share backgrounds are already served from R2),
account verification & password recovery, friends & shared streaks, the
concept graph / Timeline / public MCP server, and a smaller content backlog
(santoral detail, more guided prayers, feast art, profile editing).

## Security notes

- Passwords hashed with **bcrypt** (default cost).
- Stateless **HS256 JWTs**, 30-day expiry by default (`JWT_EXPIRATION`). Every
  request also checks `password_changed_at`, so a password change ends all
  sessions at once.
- Request bodies are capped at 1 MB, 20 MB for an admin's picture. Passwords take 8 to 72 bytes, bcrypt's
  limit.
- `JWT_SECRET` **must** be set in production (`APP_ENV=production` enforces
  this); the baked-in dev secret is for local development only.
- **`/auth` is throttled per client IP** (per /64 for IPv6) across all its
  routes. Verification and reset codes allow 5 guesses each and at most 10
  codes per account and purpose in 24 hours. The limiter is in-memory, so it
  only holds for a single backend instance.
- **API keys** (public MCP endpoint) are a separate credential class from the
  session JWT: neither works where the other belongs. 256 bits of entropy,
  stored only as SHA-256 (no KDF needed at that entropy), shown once at
  creation, revoked rather than deleted, rate-limited per key, and capped at 20
  live keys per account.
- Tool failures on `/mcp` return a generic message; the detail (which can name
  tables and queries) stays in the server log.
- Docker credentials above are for local development only. So are the
  `--test-user` / `--test-admin` logins and the `.mcp.json` key, which is why seeding them under
  `APP_ENV=production` is refused.
