# Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship local scheduled notifications (streak reminder, daily verse, prayer prompt) plus the server-side plumbing — a general per-user preferences store and a device-token/push-sender pair — so remote push can be turned on later without another migration.

**Architecture:** Two new backend modules: `internal/preferences` (a general EAV `user_preferences` table, exposed as nested JSON over `GET/PATCH /api/preferences`) and `internal/notifications` (a `device_tokens` table + register/unregister endpoints + an `ExpoPushSender` nothing calls yet). Mobile gets a `notificationsStore` (zustand+persist, local cache + best-effort server sync) and a declarative scheduler (`lib/notifications.ts`) that diffs desired local notifications against `expo-notifications`' scheduled set on every foreground/auth event.

**Tech Stack:** Go 1.25 (chi, pgx/v5, sqlc, goose), Postgres, React Native + Expo 54 (`expo-notifications`, axios, zustand, tamagui, react-i18next).

**Spec:** `specs/2026-08-29-notifications-design.md`

## Global Constraints

- `user_preferences` rows: `PRIMARY KEY(user_id, key)`, `key` is dot-namespaced (`notifications.<type>.<field>`), `value` is always a string (`"true"`/`"false"` for bools). Index `(key, value)` for future "all users with X" queries.
- `PATCH /api/preferences` replaces a whole top-level namespace the caller sends (e.g. all of `notifications`) — never a deep per-leaf merge across namespaces.
- A notification type's `time` field, when absent from a `PATCH`, means "unset" — delete that key's row, don't leave a stale value.
- Migration file goes in `libs/db/migrations/` (goose style, `-- +goose Up` header), next number is `014` (last is `013_email_verification.sql`).
- No new Go dependency for the push sender — plain `net/http` against Expo's push endpoint, same shape as `internal/mailer`'s `ResendMailer`.
- `internal/notifications`'s `ExpoPushSender` is built but not wired into `main.go` — nothing triggers it yet (no cron/calendar-change job exists). Don't invent one.
- Mobile has zero unit-test infrastructure today (no jest, only Maestro e2e) — Task 6 adds a minimal jest-expo setup solely to cover the scheduler's diff logic, not a general test buildout.
- Preference/token sync calls are fire-and-forget (errors swallowed, local state stays authoritative) — same style as `streakStore.checkin`.

---

## File Structure

Backend (`apps/back`, module `saecula/back`; schema lives in `saecula/db`):

- `libs/db/migrations/014_notifications.sql` — `user_preferences` + `device_tokens` tables.
- `libs/db/queries/preferences.sql`, `libs/db/queries/notifications.sql` — new sqlc queries; `libs/db/gen/preferences.sql.go`, `libs/db/gen/notifications.sql.go` regenerated.
- `apps/back/internal/preferences/types.go` — `NotificationTypePref`, `NotificationPrefs`, `UserPreferences`.
- `apps/back/internal/preferences/flatten.go` — pure flatten/unflatten between `NotificationPrefs` and EAV rows.
- `apps/back/internal/preferences/repository.go` — `Repository` interface + `PostgresRepository`.
- `apps/back/internal/preferences/api.go` — `GET`/`PATCH /api/preferences`.
- `apps/back/internal/notifications/repository.go` — `Repository` interface + `PostgresRepository` for `device_tokens`.
- `apps/back/internal/notifications/api.go` — `POST /api/notifications/token`, `DELETE /api/notifications/token/{token}`.
- `apps/back/internal/notifications/sender.go` — `ExpoPushSender` (unwired).
- `apps/back/main.go` — wire `preferencesAPI`, `notificationsAPI` into `ProtectedAPIs`.
- `apps/back/integration_test.go` — wiring + new test cases.
- `packages/contracts/src/index.ts` — `NotificationTypePref`, `NotificationPrefs`, `UserPreferences`, `RegisterDeviceTokenRequest`.

Mobile (`apps/mobile`):

- `apps/mobile/package.json`, `apps/mobile/app.json` — `expo-notifications` dependency + config plugin; jest-expo devDependencies + `test` script.
- `apps/mobile/src/api/client.ts` — `fetchPreferences`, `updatePreferences`, `registerDeviceToken`, `unregisterDeviceToken`.
- `apps/mobile/src/store/notificationsStore.ts` — prefs state, `setTypePref`, `hydrate`.
- `apps/mobile/src/lib/notifications.ts` — `computeDesired` (pure), `reconcileScheduledNotifications`, `syncScheduledNotifications`, `ensureNotificationPermission`, `registerForPushNotifications`.
- `apps/mobile/src/lib/notifications.test.ts` — unit test for `computeDesired`.
- `apps/mobile/jest.config.js` — minimal jest-expo config.
- `apps/mobile/src/screens/SettingsScreen.tsx` — new notifications section.
- `apps/mobile/src/i18n/locales/{en,es,la}.ts` — new `settings.notifications.*` keys.
- `apps/mobile/App.tsx` — `AppState` foreground listener + auth-triggered sync.
- `apps/mobile/src/store/streakStore.ts` — `checkin` success re-syncs the scheduler.
- `apps/mobile/src/screens/ProfileScreen.tsx` — unregister device token on sign-out.

---

## Task 1: Preferences data layer + API

**Files:**
- Create: `libs/db/migrations/014_notifications.sql` (creates both `user_preferences` and `device_tokens` in one shot — see Step 1's note on why; Task 2 only consumes the latter table, doesn't touch this file)
- Create: `libs/db/queries/preferences.sql`
- Create (generated): `libs/db/gen/preferences.sql.go`
- Create: `apps/back/internal/preferences/types.go`
- Create: `apps/back/internal/preferences/flatten.go`
- Create: `apps/back/internal/preferences/flatten_test.go`
- Create: `apps/back/internal/preferences/repository.go`
- Create: `apps/back/internal/preferences/api.go`
- Modify: `apps/back/main.go`
- Modify: `apps/back/integration_test.go`

**Interfaces:**
- Produces: `preferences.NotificationTypePref{Enabled bool, Time *string}`, `preferences.NotificationPrefs{StreakReminder, DailyVerse, PrayerPrompt NotificationTypePref}`, `preferences.UserPreferences{Notifications *NotificationPrefs}`, `preferences.Repository{GetAll(ctx, userID) (map[string]string, error); UpsertMany(ctx, userID, map[string]string) error; DeleteKeys(ctx, userID, []string) error}`, `preferences.NewAPI(repo Repository) *API` (implements `server.API`, mounted `/preferences`).

- [ ] **Step 1: Write the migration**

Writes both of this feature's tables in one file now, even though Task 2's
`device_tokens` isn't consumed until the next task — a goose migration is
immutable once applied, so editing this file after Task 1 has already run
it (to append `device_tokens` in Task 2) would checksum-mismatch on the
next `migrate` run. One file, written once.

`libs/db/migrations/014_notifications.sql`:

```sql
-- +goose Up
CREATE TABLE user_preferences (
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key        TEXT NOT NULL,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
CREATE INDEX user_preferences_key_value_idx ON user_preferences (key, value);

CREATE TABLE device_tokens (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token      TEXT NOT NULL,
  platform   TEXT NOT NULL CHECK (platform IN ('ios', 'android')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);
```

- [ ] **Step 2: Apply the migration**

Run: `bun run migrate` (root) — requires `docker compose up -d` postgres running.
Expected: no error; `psql` (or any client) shows both `user_preferences` and `device_tokens` exist.

- [ ] **Step 3: Write the sqlc queries**

`libs/db/queries/preferences.sql`:

```sql
-- name: GetPreferences :many
SELECT key, value FROM user_preferences WHERE user_id = $1;

-- name: UpsertPreference :exec
INSERT INTO user_preferences (user_id, key, value, updated_at)
VALUES ($1, $2, $3, now())
ON CONFLICT (user_id, key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();

-- name: DeletePreference :exec
DELETE FROM user_preferences WHERE user_id = $1 AND key = $2;
```

- [ ] **Step 4: Regenerate sqlc code**

Run: `cd libs/db && sqlc generate`
Expected: `libs/db/gen/preferences.sql.go` created with `GetPreferences`, `UpsertPreference`, `DeletePreference` methods on `*Queries`.

- [ ] **Step 5: Write types.go**

`apps/back/internal/preferences/types.go`:

```go
// Package preferences exposes a general per-user preferences store: an
// EAV table (see flatten.go) surfaced to callers as nested JSON, one
// namespace at a time. Only the "notifications" namespace exists so far.
package preferences

// NotificationTypePref is one notification type's setting.
type NotificationTypePref struct {
	Enabled bool    `json:"enabled"`
	Time    *string `json:"time,omitempty"` // "HH:MM", local; nil = not set
}

// NotificationPrefs is the "notifications" preferences namespace.
type NotificationPrefs struct {
	StreakReminder NotificationTypePref `json:"streakReminder"`
	DailyVerse     NotificationTypePref `json:"dailyVerse"`
	PrayerPrompt   NotificationTypePref `json:"prayerPrompt"`
}

// UserPreferences is the full nested shape served by GET/PATCH
// /api/preferences. Open to more namespaces as other stores adopt this
// table — only Notifications exists today.
type UserPreferences struct {
	Notifications *NotificationPrefs `json:"notifications,omitempty"`
}
```

- [ ] **Step 6: Write the failing flatten/unflatten test**

`apps/back/internal/preferences/flatten_test.go`:

```go
package preferences

import "testing"

func strPtr(s string) *string { return &s }

func TestFlattenNotificationsUpsertsAndDeletes(t *testing.T) {
	p := NotificationPrefs{
		StreakReminder: NotificationTypePref{Enabled: true, Time: strPtr("20:00")},
		DailyVerse:     NotificationTypePref{Enabled: false}, // Time nil -> delete
		PrayerPrompt:   NotificationTypePref{Enabled: true, Time: strPtr("07:30")},
	}
	upserts, deletes := flattenNotifications(p)

	want := map[string]string{
		"notifications.streakReminder.enabled": "true",
		"notifications.streakReminder.time":    "20:00",
		"notifications.dailyVerse.enabled":     "false",
		"notifications.prayerPrompt.enabled":   "true",
		"notifications.prayerPrompt.time":      "07:30",
	}
	if len(upserts) != len(want) {
		t.Fatalf("upserts = %v, want %v", upserts, want)
	}
	for k, v := range want {
		if upserts[k] != v {
			t.Errorf("upserts[%q] = %q, want %q", k, upserts[k], v)
		}
	}
	if len(deletes) != 1 || deletes[0] != "notifications.dailyVerse.time" {
		t.Errorf("deletes = %v, want [notifications.dailyVerse.time]", deletes)
	}
}

func TestUnflattenNotificationsDefaultsMissingKeys(t *testing.T) {
	rows := map[string]string{
		"notifications.streakReminder.enabled": "true",
		"notifications.streakReminder.time":    "20:00",
	}
	got := unflattenNotifications(rows)

	if !got.StreakReminder.Enabled || got.StreakReminder.Time == nil || *got.StreakReminder.Time != "20:00" {
		t.Errorf("StreakReminder = %+v, want enabled=true time=20:00", got.StreakReminder)
	}
	if got.DailyVerse.Enabled || got.DailyVerse.Time != nil {
		t.Errorf("DailyVerse = %+v, want zero value (disabled, no time)", got.DailyVerse)
	}
	if got.PrayerPrompt.Enabled || got.PrayerPrompt.Time != nil {
		t.Errorf("PrayerPrompt = %+v, want zero value (disabled, no time)", got.PrayerPrompt)
	}
}
```

- [ ] **Step 7: Run test to verify it fails**

Run: `cd apps/back && go test ./internal/preferences/... -run TestFlatten -v`
Expected: FAIL — `flattenNotifications`/`unflattenNotifications` undefined.

- [ ] **Step 8: Write flatten.go**

`apps/back/internal/preferences/flatten.go`:

```go
package preferences

import "strconv"

// flattenNotifications converts prefs into EAV rows to upsert, plus the
// time keys to delete (Time == nil means "unset", not "empty string").
func flattenNotifications(p NotificationPrefs) (upserts map[string]string, deletes []string) {
	upserts = map[string]string{}
	add := func(typeName string, tp NotificationTypePref) {
		upserts["notifications."+typeName+".enabled"] = strconv.FormatBool(tp.Enabled)
		key := "notifications." + typeName + ".time"
		if tp.Time != nil {
			upserts[key] = *tp.Time
		} else {
			deletes = append(deletes, key)
		}
	}
	add("streakReminder", p.StreakReminder)
	add("dailyVerse", p.DailyVerse)
	add("prayerPrompt", p.PrayerPrompt)
	return upserts, deletes
}

// unflattenNotifications rebuilds NotificationPrefs from a user's raw EAV
// rows. A missing "*.enabled" key defaults to false; a missing "*.time"
// key defaults to nil (not yet set) rather than erroring.
func unflattenNotifications(rows map[string]string) NotificationPrefs {
	get := func(typeName string) NotificationTypePref {
		tp := NotificationTypePref{Enabled: rows["notifications."+typeName+".enabled"] == "true"}
		if t, ok := rows["notifications."+typeName+".time"]; ok {
			tp.Time = &t
		}
		return tp
	}
	return NotificationPrefs{
		StreakReminder: get("streakReminder"),
		DailyVerse:     get("dailyVerse"),
		PrayerPrompt:   get("prayerPrompt"),
	}
}
```

- [ ] **Step 9: Run test to verify it passes**

Run: `cd apps/back && go test ./internal/preferences/... -run TestFlatten -v`
Expected: PASS.

- [ ] **Step 10: Write repository.go**

`apps/back/internal/preferences/repository.go`:

```go
package preferences

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Repository persists a user's raw key/value preference rows.
type Repository interface {
	GetAll(ctx context.Context, userID string) (map[string]string, error)
	UpsertMany(ctx context.Context, userID string, kv map[string]string) error
	DeleteKeys(ctx context.Context, userID string, keys []string) error
}

type PostgresRepository struct {
	q *gen.Queries
}

var _ Repository = (*PostgresRepository)(nil)

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{q: gen.New(pool)}
}

func (r *PostgresRepository) GetAll(ctx context.Context, userID string) (map[string]string, error) {
	rows, err := r.q.GetPreferences(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(rows))
	for _, row := range rows {
		out[row.Key] = row.Value
	}
	return out, nil
}

// UpsertMany writes each key/value one at a time. The set is always small
// (six keys today, one per notification-type field) so a loop over
// individual statements is simpler than a batch and fast enough.
func (r *PostgresRepository) UpsertMany(ctx context.Context, userID string, kv map[string]string) error {
	for k, v := range kv {
		if err := r.q.UpsertPreference(ctx, gen.UpsertPreferenceParams{UserID: userID, Key: k, Value: v}); err != nil {
			return err
		}
	}
	return nil
}

func (r *PostgresRepository) DeleteKeys(ctx context.Context, userID string, keys []string) error {
	for _, k := range keys {
		if err := r.q.DeletePreference(ctx, gen.DeletePreferenceParams{UserID: userID, Key: k}); err != nil {
			return err
		}
	}
	return nil
}
```

- [ ] **Step 11: Write api.go**

`apps/back/internal/preferences/api.go`:

```go
package preferences

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/auth"
	"saecula/back/internal/httpx"
)

// API serves GET/PATCH /api/preferences (per-user, JWT-protected).
type API struct {
	repo Repository
}

func NewAPI(repo Repository) *API { return &API{repo: repo} }

func (a *API) Pattern() string { return "/preferences" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/", a.Get)
	r.Patch("/", a.Patch)
	return r
}

func (a *API) Get(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	rows, err := a.repo.GetAll(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load preferences failed")
		return
	}
	notifs := unflattenNotifications(rows)
	httpx.WriteJSON(w, http.StatusOK, UserPreferences{Notifications: &notifs})
}

type patchRequest struct {
	Notifications *NotificationPrefs `json:"notifications"`
}

// Patch replaces whole namespaces present in the body — never a per-leaf
// merge across namespaces. Only "notifications" exists today.
func (a *API) Patch(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	var req patchRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if req.Notifications != nil {
		upserts, deletes := flattenNotifications(*req.Notifications)
		if err := a.repo.UpsertMany(r.Context(), userID, upserts); err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "save preferences failed")
			return
		}
		if len(deletes) > 0 {
			if err := a.repo.DeleteKeys(r.Context(), userID, deletes); err != nil {
				httpx.WriteError(w, http.StatusInternalServerError, "save preferences failed")
				return
			}
		}
	}
	rows, err := a.repo.GetAll(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load preferences failed")
		return
	}
	notifs := unflattenNotifications(rows)
	httpx.WriteJSON(w, http.StatusOK, UserPreferences{Notifications: &notifs})
}
```

- [ ] **Step 12: Wire into main.go**

In `apps/back/main.go`, add the import `"saecula/back/internal/preferences"`, then after the `bookmarksRepo := bookmarks.NewPostgresRepository(pool)` line add:

```go
preferencesAPI := preferences.NewAPI(preferences.NewPostgresRepository(pool))
```

and add `preferencesAPI` to the `ProtectedAPIs` slice in `server.New(...)`.

- [ ] **Step 13: Wire into integration_test.go and add endpoint tests**

In `apps/back/integration_test.go`, add the import `"saecula/back/internal/preferences"`, then next to the `streakAPI := ...` line add:

```go
preferencesAPI := preferences.NewAPI(preferences.NewPostgresRepository(pool))
```

and add `preferencesAPI` to that file's `ProtectedAPIs` slice too. Then append these test functions:

```go
func TestPreferencesGetDefaultsWhenUnset(t *testing.T) {
	token := authToken(t)
	resp, raw := do(t, http.MethodGet, "/api/preferences", nil, token)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("status = %d, body %s", resp.StatusCode, raw)
	}
	got := decode[struct {
		Notifications struct {
			StreakReminder struct {
				Enabled bool `json:"enabled"`
			} `json:"streakReminder"`
		} `json:"notifications"`
	}](t, raw)
	if got.Notifications.StreakReminder.Enabled {
		t.Errorf("StreakReminder.Enabled = true, want false (default)")
	}
}

func TestPreferencesPatchRoundTrips(t *testing.T) {
	token := authToken(t)
	body := map[string]any{
		"notifications": map[string]any{
			"streakReminder": map[string]any{"enabled": true, "time": "20:00"},
			"dailyVerse":     map[string]any{"enabled": false},
			"prayerPrompt":   map[string]any{"enabled": true, "time": "07:30"},
		},
	}
	resp, raw := do(t, http.MethodPatch, "/api/preferences", body, token)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("PATCH status = %d, body %s", resp.StatusCode, raw)
	}

	resp2, raw2 := do(t, http.MethodGet, "/api/preferences", nil, token)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("GET status = %d, body %s", resp2.StatusCode, raw2)
	}
	got := decode[struct {
		Notifications struct {
			StreakReminder struct {
				Enabled bool   `json:"enabled"`
				Time    string `json:"time"`
			} `json:"streakReminder"`
			DailyVerse struct {
				Enabled bool `json:"enabled"`
			} `json:"dailyVerse"`
		} `json:"notifications"`
	}](t, raw2)
	if !got.Notifications.StreakReminder.Enabled || got.Notifications.StreakReminder.Time != "20:00" {
		t.Errorf("StreakReminder = %+v, want enabled=true time=20:00", got.Notifications.StreakReminder)
	}
	if got.Notifications.DailyVerse.Enabled {
		t.Errorf("DailyVerse.Enabled = true, want false")
	}
}
```

- [ ] **Step 14: Run the tests**

Run: `cd apps/back && go test ./... -run 'TestFlatten|TestUnflatten|TestPreferences' -v`
Expected: PASS (integration tests skip quietly if Postgres/Neo4j aren't running — start `docker compose up -d` first to actually exercise them).

- [ ] **Step 15: Commit**

```bash
git add libs/db/migrations/014_notifications.sql libs/db/queries/preferences.sql libs/db/gen/preferences.sql.go apps/back/internal/preferences apps/back/main.go apps/back/integration_test.go
git commit -m "feat(back): general per-user preferences store (notifications namespace)"
```

---

## Task 2: Device tokens + push sender

**Files:**
- Create: `libs/db/queries/notifications.sql` (`device_tokens` table itself was already created by Task 1's migration)
- Create (generated): `libs/db/gen/notifications.sql.go`
- Create: `apps/back/internal/notifications/repository.go`
- Create: `apps/back/internal/notifications/api.go`
- Create: `apps/back/internal/notifications/sender.go`
- Create: `apps/back/internal/notifications/sender_test.go`
- Modify: `apps/back/main.go`
- Modify: `apps/back/integration_test.go`

**Interfaces:**
- Consumes: nothing from Task 1 (independent table/module).
- Produces: `notifications.NewAPI(repo Repository) *API` (implements `server.API`, mounted `/notifications`), `notifications.NewExpoPushSender() *ExpoPushSender` with `Send(ctx, []PushMessage) error` — unwired, for a future trigger.

- [ ] **Step 1: Write the sqlc queries**

`device_tokens` already exists (Task 1's migration created both tables together — see that task's note on why). Nothing to apply here.

`libs/db/queries/notifications.sql`:

```sql
-- name: RegisterDeviceToken :exec
INSERT INTO device_tokens (user_id, token, platform)
VALUES ($1, $2, $3)
ON CONFLICT (user_id, token) DO UPDATE SET platform = EXCLUDED.platform;

-- name: UnregisterDeviceToken :exec
DELETE FROM device_tokens WHERE user_id = $1 AND token = $2;
```

- [ ] **Step 2: Regenerate sqlc code**

Run: `cd libs/db && sqlc generate`
Expected: `libs/db/gen/notifications.sql.go` created with `RegisterDeviceToken`, `UnregisterDeviceToken`.

- [ ] **Step 3: Write repository.go**

`apps/back/internal/notifications/repository.go`:

```go
package notifications

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Repository persists which devices (Expo push tokens) belong to a user.
type Repository interface {
	RegisterToken(ctx context.Context, userID, token, platform string) error
	UnregisterToken(ctx context.Context, userID, token string) error
}

type PostgresRepository struct {
	q *gen.Queries
}

var _ Repository = (*PostgresRepository)(nil)

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{q: gen.New(pool)}
}

func (r *PostgresRepository) RegisterToken(ctx context.Context, userID, token, platform string) error {
	return r.q.RegisterDeviceToken(ctx, gen.RegisterDeviceTokenParams{
		UserID: userID, Token: token, Platform: platform,
	})
}

func (r *PostgresRepository) UnregisterToken(ctx context.Context, userID, token string) error {
	return r.q.UnregisterDeviceToken(ctx, gen.UnregisterDeviceTokenParams{UserID: userID, Token: token})
}
```

- [ ] **Step 4: Write api.go**

`apps/back/internal/notifications/api.go`:

```go
package notifications

import (
	"net/http"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/auth"
	"saecula/back/internal/httpx"
)

// API serves device-token register/unregister (per-user, JWT-protected).
// It does not send anything — see sender.go.
type API struct {
	repo Repository
}

func NewAPI(repo Repository) *API { return &API{repo: repo} }

func (a *API) Pattern() string { return "/notifications" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/token", a.RegisterToken)
	r.Delete("/token/{token}", a.UnregisterToken)
	return r
}

type tokenRequest struct {
	Token    string `json:"token"`
	Platform string `json:"platform"`
}

func (a *API) RegisterToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	var req tokenRequest
	if err := httpx.DecodeJSON(r, &req); err != nil || req.Token == "" {
		httpx.WriteError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if req.Platform != "ios" && req.Platform != "android" {
		httpx.WriteError(w, http.StatusBadRequest, "platform must be ios or android")
		return
	}
	if err := a.repo.RegisterToken(r.Context(), userID, req.Token, req.Platform); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "register token failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *API) UnregisterToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	token := chi.URLParam(r, "token")
	if token == "" {
		httpx.WriteError(w, http.StatusBadRequest, "token required")
		return
	}
	if err := a.repo.UnregisterToken(r.Context(), userID, token); err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "unregister token failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}
```

- [ ] **Step 5: Write the failing sender test**

`apps/back/internal/notifications/sender_test.go`:

```go
package notifications

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestExpoPushSenderSendsExpectedPayload(t *testing.T) {
	var gotBody []PushMessage
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	s := NewExpoPushSender()
	s.baseURL = srv.URL

	msgs := []PushMessage{{To: "ExponentPushToken[abc]", Title: "Hi", Body: "there"}}
	if err := s.Send(context.Background(), msgs); err != nil {
		t.Fatalf("Send: %v", err)
	}
	if len(gotBody) != 1 || gotBody[0].To != "ExponentPushToken[abc]" {
		t.Errorf("gotBody = %+v, want %+v", gotBody, msgs)
	}
}

func TestExpoPushSenderNonOKStatus(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
	}))
	defer srv.Close()

	s := NewExpoPushSender()
	s.baseURL = srv.URL

	if err := s.Send(context.Background(), []PushMessage{{To: "x", Title: "a", Body: "b"}}); err == nil {
		t.Fatal("expected an error on non-2xx response")
	}
}
```

- [ ] **Step 6: Run test to verify it fails**

Run: `cd apps/back && go test ./internal/notifications/... -run TestExpoPushSender -v`
Expected: FAIL — package/types undefined.

- [ ] **Step 7: Write sender.go**

`apps/back/internal/notifications/sender.go`:

```go
package notifications

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
)

// PushMessage is one Expo push notification. See
// https://docs.expo.dev/push-notifications/sending-notifications/.
type PushMessage struct {
	To    string `json:"to"`
	Title string `json:"title"`
	Body  string `json:"body"`
}

// ExpoPushSender sends push messages through Expo's push API with a plain
// net/http client — no SDK dependency for one POST call (same shape as
// internal/mailer's ResendMailer). Nothing calls this yet: it exists so a
// future remote-push trigger (liturgical calendar changes, app news) has
// somewhere to send from without another migration or module.
type ExpoPushSender struct {
	client *http.Client
	// baseURL is overridable for tests; defaults to Expo's real API.
	baseURL string
}

func NewExpoPushSender() *ExpoPushSender {
	return &ExpoPushSender{client: &http.Client{}, baseURL: "https://exp.host/--/api/v2/push/send"}
}

func (s *ExpoPushSender) Send(ctx context.Context, messages []PushMessage) error {
	payload, err := json.Marshal(messages)
	if err != nil {
		return fmt.Errorf("marshal expo push payload: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.baseURL, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("build expo push request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("expo push request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("expo push: unexpected status %d", resp.StatusCode)
	}
	return nil
}
```

- [ ] **Step 8: Run test to verify it passes**

Run: `cd apps/back && go test ./internal/notifications/... -run TestExpoPushSender -v`
Expected: PASS.

- [ ] **Step 9: Wire the API (not the sender) into main.go**

In `apps/back/main.go`, add the import `"saecula/back/internal/notifications"`, then next to `preferencesAPI := ...` add:

```go
notificationsAPI := notifications.NewAPI(notifications.NewPostgresRepository(pool))
```

and add `notificationsAPI` to `ProtectedAPIs`. Do **not** construct or call `ExpoPushSender` here — nothing consumes it yet (see Global Constraints).

- [ ] **Step 10: Wire into integration_test.go and add endpoint tests**

Same pattern as Task 1 Step 13: import `"saecula/back/internal/notifications"`, construct `notificationsAPI := notifications.NewAPI(notifications.NewPostgresRepository(pool))`, add it to that file's `ProtectedAPIs`. Then append:

```go
func TestDeviceTokenRegisterAndUnregister(t *testing.T) {
	token := authToken(t)
	resp, raw := do(t, http.MethodPost, "/api/notifications/token", map[string]string{
		"token": "ExponentPushToken[test-1]", "platform": "ios",
	}, token)
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("register status = %d, body %s", resp.StatusCode, raw)
	}

	// Re-registering the same token is a no-op, not a conflict.
	resp2, raw2 := do(t, http.MethodPost, "/api/notifications/token", map[string]string{
		"token": "ExponentPushToken[test-1]", "platform": "ios",
	}, token)
	if resp2.StatusCode != http.StatusOK {
		t.Fatalf("re-register status = %d, body %s", resp2.StatusCode, raw2)
	}

	resp3, raw3 := do(t, http.MethodDelete, "/api/notifications/token/"+"ExponentPushToken%5Btest-1%5D", nil, token)
	if resp3.StatusCode != http.StatusOK {
		t.Fatalf("unregister status = %d, body %s", resp3.StatusCode, raw3)
	}
}

func TestDeviceTokenRegisterRejectsBadPlatform(t *testing.T) {
	token := authToken(t)
	resp, _ := do(t, http.MethodPost, "/api/notifications/token", map[string]string{
		"token": "x", "platform": "windows-phone",
	}, token)
	if resp.StatusCode != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", resp.StatusCode)
	}
}
```

- [ ] **Step 11: Run the tests**

Run: `cd apps/back && go test ./... -run 'TestExpoPushSender|TestDeviceToken' -v`
Expected: PASS.

- [ ] **Step 12: Commit**

```bash
git add libs/db/queries/notifications.sql libs/db/gen/notifications.sql.go apps/back/internal/notifications apps/back/main.go apps/back/integration_test.go
git commit -m "feat(back): device token store + unwired Expo push sender"
```

---

## Task 3: Contracts

**Files:**
- Modify: `packages/contracts/src/index.ts`

**Interfaces:**
- Produces: `NotificationTypePref`, `NotificationPrefs`, `UserPreferences`, `RegisterDeviceTokenRequest` — consumed by mobile via `apps/mobile/src/types/api.ts`'s `export * from '@saecula/contracts'`.

- [ ] **Step 1: Add the types**

In `packages/contracts/src/index.ts`, after the existing `// --- Streaks ---` block (around the `StreakHistoryResponse` interface), add:

```typescript
// --- Notifications / Preferences --------------------------------------------
export interface NotificationTypePref {
  enabled: boolean;
  time?: string; // "HH:MM", local; absent = not yet set
}

export interface NotificationPrefs {
  streakReminder: NotificationTypePref;
  dailyVerse: NotificationTypePref;
  prayerPrompt: NotificationTypePref;
}

// Open to more namespaces as other local-only stores (theme, language,
// reader prefs) adopt the same backing store — only `notifications` exists
// today.
export interface UserPreferences {
  notifications?: NotificationPrefs;
}

export interface RegisterDeviceTokenRequest {
  token: string;
  platform: 'ios' | 'android';
}
```

- [ ] **Step 2: Typecheck**

Run: `cd packages/contracts && bun run typecheck`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add packages/contracts/src/index.ts
git commit -m "feat(contracts): notification preferences + device token types"
```

---

## Task 4: Mobile dependency + API client

**Files:**
- Modify: `apps/mobile/package.json`
- Modify: `apps/mobile/app.json`
- Modify: `apps/mobile/src/api/client.ts`

**Interfaces:**
- Consumes: `UserPreferences`, `RegisterDeviceTokenRequest` (Task 3, via `@/types/api`).
- Produces: `fetchPreferences(): Promise<UserPreferences>`, `updatePreferences(patch: Partial<UserPreferences>): Promise<UserPreferences>`, `registerDeviceToken(token: string, platform: 'ios' | 'android'): Promise<void>`, `unregisterDeviceToken(token: string): Promise<void>`.

- [ ] **Step 1: Install expo-notifications**

Run: `cd apps/mobile && bunx expo install expo-notifications`
Expected: adds `expo-notifications` at the version matching this project's Expo SDK (54) to `package.json`.

- [ ] **Step 2: Register the config plugin**

In `apps/mobile/app.json`, add `"expo-notifications"` to the `expo.plugins` array (alongside the existing `"expo-localization"`, `"expo-media-library"` strings — no custom icon/color needed, so a bare string entry is enough):

```json
"plugins": [
  "expo-localization",
  "expo-media-library",
  "expo-notifications"
],
```

- [ ] **Step 3: Add the API client functions**

In `apps/mobile/src/api/client.ts`, add `UserPreferences` to the existing `import type {...} from '@/types/api'` block, then add near the `// --- Streaks ---` section:

```typescript
// --- Preferences --------------------------------------------------------

export async function fetchPreferences(): Promise<UserPreferences> {
  const { data } = await api.get<UserPreferences>('/api/preferences');
  return data;
}

export async function updatePreferences(patch: UserPreferences): Promise<UserPreferences> {
  const { data } = await api.patch<UserPreferences>('/api/preferences', patch);
  return data;
}

// --- Push notifications ---------------------------------------------------

export async function registerDeviceToken(token: string, platform: 'ios' | 'android'): Promise<void> {
  await api.post('/api/notifications/token', { token, platform });
}

export async function unregisterDeviceToken(token: string): Promise<void> {
  await api.delete(`/api/notifications/token/${encodeURIComponent(token)}`);
}
```

- [ ] **Step 4: Typecheck**

Run: `cd apps/mobile && bun run typecheck`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/package.json apps/mobile/bun.lock apps/mobile/app.json apps/mobile/src/api/client.ts
git commit -m "feat(mobile): expo-notifications dependency + preferences/token API client"
```

---

## Task 5: notificationsStore

**Files:**
- Create: `apps/mobile/src/store/notificationsStore.ts`

**Interfaces:**
- Consumes: `fetchPreferences`, `updatePreferences` (Task 4); `NotificationPrefs`, `NotificationTypePref` (Task 3, via `@/types/api`).
- Produces: `useNotificationsStore` with state `{ streakReminder, dailyVerse, prayerPrompt: NotificationTypePref; permissionGranted: boolean }` and actions `setTypePref(type: 'streakReminder' | 'dailyVerse' | 'prayerPrompt', patch: Partial<NotificationTypePref>): void`, `setPermissionGranted(granted: boolean): void`, `hydrate(): Promise<void>`.

- [ ] **Step 1: Write the store**

`apps/mobile/src/store/notificationsStore.ts`:

```typescript
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { fetchPreferences, updatePreferences } from '@/api/client';
import type { NotificationPrefs, NotificationTypePref } from '@/types/api';

type NotificationType = 'streakReminder' | 'dailyVerse' | 'prayerPrompt';

const OFF: NotificationTypePref = { enabled: false };

interface NotificationsState extends NotificationPrefs {
  // Whether the OS has granted notification permission. Not persisted
  // server-side — it's a device fact, not a user preference.
  permissionGranted: boolean;
  setPermissionGranted: (granted: boolean) => void;
  // Optimistic local update, then a best-effort server sync (fire-and-forget,
  // same style as streakStore.checkin — errors leave local state authoritative).
  setTypePref: (type: NotificationType, patch: Partial<NotificationTypePref>) => void;
  // Pulls the server's copy on login/launch; server wins.
  hydrate: () => Promise<void>;
}

export const useNotificationsStore = create<NotificationsState>()(
  persist(
    (set, get) => ({
      streakReminder: OFF,
      dailyVerse: OFF,
      prayerPrompt: OFF,
      permissionGranted: false,

      setPermissionGranted: (granted) => set({ permissionGranted: granted }),

      setTypePref: (type, patch) => {
        const current = get();
        const updated: NotificationPrefs = {
          streakReminder: type === 'streakReminder' ? { ...current.streakReminder, ...patch } : current.streakReminder,
          dailyVerse: type === 'dailyVerse' ? { ...current.dailyVerse, ...patch } : current.dailyVerse,
          prayerPrompt: type === 'prayerPrompt' ? { ...current.prayerPrompt, ...patch } : current.prayerPrompt,
        };
        set(updated);
        updatePreferences({ notifications: updated }).catch(() => {
          // best-effort; local state stays authoritative until the next sync
        });
      },

      hydrate: async () => {
        try {
          const prefs = await fetchPreferences();
          if (prefs.notifications) set(prefs.notifications);
        } catch {
          // best-effort; keep cached values
        }
      },
    }),
    {
      name: 'saecula-notifications',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        streakReminder: s.streakReminder,
        dailyVerse: s.dailyVerse,
        prayerPrompt: s.prayerPrompt,
        // permissionGranted intentionally excluded: re-check it live, don't
        // trust a stale cached "granted" if the user revoked it in OS settings.
      }),
    },
  ),
);
```

- [ ] **Step 2: Typecheck**

Run: `cd apps/mobile && bun run typecheck`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add apps/mobile/src/store/notificationsStore.ts
git commit -m "feat(mobile): notificationsStore (local cache + best-effort server sync)"
```

---

## Task 6: Scheduler + permission flow + minimal test harness

**Files:**
- Create: `apps/mobile/jest.config.js`
- Modify: `apps/mobile/package.json` (devDependencies + `test` script)
- Create: `apps/mobile/src/lib/notifications.ts`
- Create: `apps/mobile/src/lib/notifications.test.ts`

**Interfaces:**
- Consumes: `useNotificationsStore` (Task 5), `useStreakStore` (existing, `todayDone` state), `fetchDailyVerse` (existing, in `@/api/client`), `registerDeviceToken` (Task 4).
- Produces: `computeDesired(prefs: NotificationPrefs, todayDone: boolean, dailyVerseBody: string | null): DesiredNotification[]` (pure), `syncScheduledNotifications(): Promise<void>`, `ensureNotificationPermission(): Promise<boolean>`, `getExpoPushToken(): Promise<string | null>`, `registerForPushNotifications(): Promise<void>`.

- [ ] **Step 1: Add minimal jest-expo devDependencies + expo-constants**

Run: `cd apps/mobile && bun add -d jest jest-expo && bunx expo install expo-constants`

(`expo-constants` is already resolved transitively via `expo` — `bunx expo install` makes it an explicit, SDK-pinned direct dependency since `notifications.ts` below imports it directly.)

In `apps/mobile/package.json`, add a `test` script (mirrors the `typecheck`/`lint` scripts already there):

```json
"test": "jest",
```

- [ ] **Step 2: Write jest.config.js**

`apps/mobile/jest.config.js`:

```js
// Minimal jest-expo setup — this project has no other unit tests today
// (only Maestro e2e, see test:e2e). Scoped to cover the notification
// scheduler's diff logic; not a general test buildout.
module.exports = {
  preset: 'jest-expo',
  testPathIgnorePatterns: ['/node_modules/', '/android/', '/ios/'],
};
```

- [ ] **Step 3: Write the failing test for computeDesired**

`apps/mobile/src/lib/notifications.test.ts`:

```typescript
import { computeDesired } from './notifications';
import type { NotificationPrefs } from '@/types/api';

const OFF = { enabled: false };

function prefs(overrides: Partial<NotificationPrefs>): NotificationPrefs {
  return { streakReminder: OFF, dailyVerse: OFF, prayerPrompt: OFF, ...overrides };
}

describe('computeDesired', () => {
  it('schedules the streak reminder only when enabled, timed, and today is not done', () => {
    const p = prefs({ streakReminder: { enabled: true, time: '20:00' } });
    expect(computeDesired(p, false, null).map((d) => d.key)).toEqual(['streakReminder']);
    expect(computeDesired(p, true, null)).toEqual([]);
  });

  it('skips the streak reminder when no time is set', () => {
    const p = prefs({ streakReminder: { enabled: true } });
    expect(computeDesired(p, false, null)).toEqual([]);
  });

  it('schedules the daily verse with the fetched body when enabled and timed', () => {
    const p = prefs({ dailyVerse: { enabled: true, time: '08:00' } });
    const desired = computeDesired(p, false, 'In the beginning... — Gen 1:1');
    expect(desired).toEqual([
      { key: 'dailyVerse', title: expect.any(String), body: 'In the beginning... — Gen 1:1', hour: 8, minute: 0 },
    ]);
  });

  it('schedules multiple enabled types together', () => {
    const p = prefs({
      streakReminder: { enabled: true, time: '20:00' },
      prayerPrompt: { enabled: true, time: '07:30' },
    });
    const keys = computeDesired(p, false, null).map((d) => d.key);
    expect(keys).toEqual(['streakReminder', 'prayerPrompt']);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `cd apps/mobile && bun run test`
Expected: FAIL — `./notifications` module not found.

- [ ] **Step 5: Write notifications.ts**

`apps/mobile/src/lib/notifications.ts`:

```typescript
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { fetchDailyVerse, registerDeviceToken } from '@/api/client';
import { useNotificationsStore } from '@/store/notificationsStore';
import { useStreakStore } from '@/store/streakStore';
import type { NotificationPrefs } from '@/types/api';

export interface DesiredNotification {
  key: 'streakReminder' | 'dailyVerse' | 'prayerPrompt';
  title: string;
  body: string;
  hour: number;
  minute: number;
}

function parseTime(t: string): [number, number] {
  const [h, m] = t.split(':').map(Number);
  return [h, m];
}

// Pure: given current prefs + today's streak state + the daily verse's
// already-fetched body, compute what SHOULD be scheduled. No expo-notifications
// calls here, so this is unit-testable without the native module.
export function computeDesired(
  prefs: NotificationPrefs,
  todayDone: boolean,
  dailyVerseBody: string | null,
): DesiredNotification[] {
  const out: DesiredNotification[] = [];

  if (prefs.streakReminder.enabled && prefs.streakReminder.time && !todayDone) {
    const [hour, minute] = parseTime(prefs.streakReminder.time);
    out.push({ key: 'streakReminder', title: "Don't break your streak!", body: 'You have not checked in today yet.', hour, minute });
  }
  if (prefs.dailyVerse.enabled && prefs.dailyVerse.time) {
    const [hour, minute] = parseTime(prefs.dailyVerse.time);
    out.push({ key: 'dailyVerse', title: "Today's verse", body: dailyVerseBody ?? 'Open the app to read today\'s verse.', hour, minute });
  }
  if (prefs.prayerPrompt.enabled && prefs.prayerPrompt.time) {
    const [hour, minute] = parseTime(prefs.prayerPrompt.time);
    out.push({ key: 'prayerPrompt', title: 'Time to pray', body: 'Take a moment for prayer.', hour, minute });
  }
  return out;
}

function nextOccurrence(hour: number, minute: number): Date {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, minute, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

// Diffs desired notifications against what's already scheduled (matched by
// `content.data.key`), cancels stale ones, (re)schedules the rest. Always
// cancels-then-reschedules a kept key rather than diffing its content too —
// three fixed notification types don't need finer-grained change detection.
async function reconcileScheduledNotifications(desired: DesiredNotification[]): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  const scheduledByKey = new Map(scheduled.map((n) => [n.content.data?.key as string | undefined, n]));

  for (const [key, n] of scheduledByKey) {
    if (!key || !desired.find((d) => d.key === key)) {
      await Notifications.cancelScheduledNotificationAsync(n.identifier);
    }
  }
  for (const d of desired) {
    const existing = scheduledByKey.get(d.key);
    if (existing) {
      await Notifications.cancelScheduledNotificationAsync(existing.identifier);
    }
    await Notifications.scheduleNotificationAsync({
      content: { title: d.title, body: d.body, data: { key: d.key } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: nextOccurrence(d.hour, d.minute) },
    });
  }
}

// Recomputes and reconciles the full desired set from live state. Call this
// on app foreground, on auth, and right after a streak check-in succeeds.
export async function syncScheduledNotifications(): Promise<void> {
  const { streakReminder, dailyVerse, prayerPrompt } = useNotificationsStore.getState();
  const todayDone = useStreakStore.getState().todayDone;

  let dailyVerseBody: string | null = null;
  if (dailyVerse.enabled) {
    try {
      const daily = await fetchDailyVerse();
      dailyVerseBody = `${daily.verses.map((v) => v.text).join(' ')} — ${daily.reference}`;
    } catch {
      dailyVerseBody = null;
    }
  }

  const desired = computeDesired({ streakReminder, dailyVerse, prayerPrompt }, todayDone, dailyVerseBody);
  await reconcileScheduledNotifications(desired);
}

// Checks current permission; if not yet decided, prompts. Returns whether
// the app is allowed to notify. Call this lazily (the first toggle-on in
// Settings), never on cold launch.
export async function ensureNotificationPermission(): Promise<boolean> {
  const settings = await Notifications.getPermissionsAsync();
  if (settings.granted) return true;
  if (!settings.canAskAgain) return false;
  const req = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
  return req.granted;
}

// Resolves this device's Expo push token, or null when unavailable (no
// projectId configured, or the native call fails — e.g. a simulator).
// Shared by registerForPushNotifications and ProfileScreen's sign-out, so
// both agree on how the token is fetched.
export async function getExpoPushToken(): Promise<string | null> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return null;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    return token;
  } catch {
    return null;
  }
}

// Registers this device's push token server-side. Call once permission is
// confirmed granted. Best-effort: a failure degrades to "no remote
// notification for this device," not a broken app.
export async function registerForPushNotifications(): Promise<void> {
  const token = await getExpoPushToken();
  if (!token) return;
  try {
    await registerDeviceToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
  } catch {
    // best-effort; local notifications still work without a push token
  }
}
```

- [ ] **Step 6: Run test to verify it passes**

Run: `cd apps/mobile && bun run test`
Expected: PASS (4 tests).

- [ ] **Step 7: Commit**

```bash
git add apps/mobile/jest.config.js apps/mobile/package.json apps/mobile/bun.lock apps/mobile/src/lib/notifications.ts apps/mobile/src/lib/notifications.test.ts
git commit -m "feat(mobile): declarative local-notification scheduler + permission flow"
```

---

## Task 7: Settings UI

**Files:**
- Modify: `apps/mobile/src/screens/SettingsScreen.tsx`
- Modify: `apps/mobile/src/i18n/locales/en.ts`
- Modify: `apps/mobile/src/i18n/locales/es.ts`
- Modify: `apps/mobile/src/i18n/locales/la.ts`

**Interfaces:**
- Consumes: `useNotificationsStore` (Task 5), `ensureNotificationPermission` (Task 6).

- [ ] **Step 1: Add i18n keys**

In `apps/mobile/src/i18n/locales/en.ts`, inside the `settings: {...}` object (both the `const en` value block and the `Translations` interface block further down — this file defines the type shape every locale must match), add:

Value block (after `defaultTranslation: 'Default (per language)',`):
```typescript
    notifications: 'Notifications',
    streakReminder: 'Streak reminder',
    dailyVerse: "Today's verse",
    prayerPrompt: 'Prayer prompt',
    notificationsDenied: 'Notifications are off in system settings.',
```

Type block (after `defaultTranslation: string;`):
```typescript
    notifications: string;
    streakReminder: string;
    dailyVerse: string;
    prayerPrompt: string;
    notificationsDenied: string;
```

In `apps/mobile/src/i18n/locales/es.ts`, same position in its `settings: {...}` object:
```typescript
    notifications: 'Notificaciones',
    streakReminder: 'Recordatorio de racha',
    dailyVerse: 'Versículo de hoy',
    prayerPrompt: 'Aviso de oración',
    notificationsDenied: 'Las notificaciones están desactivadas en ajustes del sistema.',
```

In `apps/mobile/src/i18n/locales/la.ts`, same position:
```typescript
    notifications: 'Nuntiationes',
    streakReminder: 'Monitio seriei',
    dailyVerse: 'Versus hodiernus',
    prayerPrompt: 'Monitio orationis',
    notificationsDenied: 'Nuntiationes in configuratione systematis inactivae sunt.',
```

- [ ] **Step 2: Add the Settings section**

In `apps/mobile/src/screens/SettingsScreen.tsx`, add imports:

```typescript
import { ensureNotificationPermission, syncScheduledNotifications } from '@/lib/notifications';
import { useNotificationsStore } from '@/store/notificationsStore';
```

Inside `SettingsScreen`, alongside the other store reads:

```typescript
const streakReminder = useNotificationsStore((s) => s.streakReminder);
const dailyVerse = useNotificationsStore((s) => s.dailyVerse);
const prayerPrompt = useNotificationsStore((s) => s.prayerPrompt);
const setTypePref = useNotificationsStore((s) => s.setTypePref);
const setPermissionGranted = useNotificationsStore((s) => s.setPermissionGranted);

const toggleType = async (type: 'streakReminder' | 'dailyVerse' | 'prayerPrompt', enabled: boolean, defaultTime: string) => {
  if (enabled) {
    const granted = await ensureNotificationPermission();
    setPermissionGranted(granted);
    if (!granted) return;
    setTypePref(type, { enabled: true, time: defaultTime });
  } else {
    setTypePref(type, { enabled: false });
  }
  void syncScheduledNotifications();
};
```

Add a new section, following the existing theme-mode section's structure (`XStack` row, icon, label, checkmark when active — here, a toggle rather than a single-select group):

```tsx
{/* Notifications */}
<YStack px="$4" pt="$6" gap="$3">
  <Text color={c.muted} fontSize={11} letterSpacing={2}>
    {t('settings.notifications').toUpperCase()}
  </Text>
  <Separator borderColor={c.border} />

  {(
    [
      { key: 'streakReminder' as const, label: t('settings.streakReminder'), pref: streakReminder, defaultTime: '20:00' },
      { key: 'dailyVerse' as const, label: t('settings.dailyVerse'), pref: dailyVerse, defaultTime: '08:00' },
      { key: 'prayerPrompt' as const, label: t('settings.prayerPrompt'), pref: prayerPrompt, defaultTime: '07:30' },
    ]
  ).map(({ key, label, pref, defaultTime }) => (
    <XStack key={key} items="center" gap="$3" py="$3" onPress={() => toggleType(key, !pref.enabled, defaultTime)} pressStyle={{ opacity: 0.7 }}>
      <MaterialCommunityIcons name={pref.enabled ? 'bell' : 'bell-off-outline'} size={20} color={pref.enabled ? c.accent : c.muted} />
      <Text color={pref.enabled ? c.accent : c.strong} fontSize={15}>
        {label}
      </Text>
      {pref.enabled && pref.time && (
        <Text color={c.muted} fontSize={13} ml="auto">
          {pref.time}
        </Text>
      )}
    </XStack>
  ))}
</YStack>
```

(A time picker for adjusting `defaultTime` per type is left as a follow-up — this ships with a fixed sensible default per type, editable later; the toggle and server sync are the part this task delivers.)

- [ ] **Step 3: Typecheck**

Run: `cd apps/mobile && bun run typecheck`
Expected: no errors.

- [ ] **Step 4: Manual check**

Run: `cd apps/mobile && bun run dev`, open the app, navigate to Settings, confirm the new "Notifications" section renders with three toggles and the OS permission prompt appears on first toggle-on.

- [ ] **Step 5: Commit**

```bash
git add apps/mobile/src/screens/SettingsScreen.tsx apps/mobile/src/i18n/locales/en.ts apps/mobile/src/i18n/locales/es.ts apps/mobile/src/i18n/locales/la.ts
git commit -m "feat(mobile): notification toggles in Settings"
```

---

## Task 8: Wire the scheduler into the app lifecycle

**Files:**
- Modify: `apps/mobile/App.tsx:32-36` (existing i18n-sync `useEffect`, new one goes next to it)
- Modify: `apps/mobile/src/store/streakStore.ts:54-65` (the `checkin` action's `.then` handler)
- Modify: `apps/mobile/src/screens/ProfileScreen.tsx:20,111` (`logout` read and the sign-out row's `onPress`)

**Interfaces:**
- Consumes: `syncScheduledNotifications`, `registerForPushNotifications`, `getExpoPushToken` (Task 6), `unregisterDeviceToken` (Task 4), `useNotificationsStore.hydrate` (Task 5).

- [ ] **Step 1: Foreground + auth-triggered sync in App.tsx**

In `apps/mobile/App.tsx`, add imports:

```typescript
import { AppState } from 'react-native';

import { registerForPushNotifications, syncScheduledNotifications } from '@/lib/notifications';
import { useNotificationsStore } from '@/store/notificationsStore';
```

Add, alongside the existing `token`/`isAuthenticated` reads in `App()`:

```typescript
useEffect(() => {
  if (!(token && isAuthenticated())) return;
  void useNotificationsStore.getState().hydrate();
  void syncScheduledNotifications();
  void registerForPushNotifications();

  const sub = AppState.addEventListener('change', (state) => {
    if (state === 'active') void syncScheduledNotifications();
  });
  return () => sub.remove();
}, [token, isAuthenticated]);
```

- [ ] **Step 2: Re-sync immediately when a check-in completes today**

In `apps/mobile/src/store/streakStore.ts`, add the import:

```typescript
import { syncScheduledNotifications } from '@/lib/notifications';
```

In `checkin`'s `.then((s) => {...})` handler, after the `set({...})` call, add:

```typescript
if (firstToday) void syncScheduledNotifications();
```

(this cancels today's streak-reminder notification the moment `todayDone` flips true — matches the design's "cancel immediately on check-in" requirement).

- [ ] **Step 3: Unregister the device token on explicit sign-out**

In `apps/mobile/src/screens/ProfileScreen.tsx`, add the import:

```typescript
import { unregisterDeviceToken } from '@/api/client';
import { getExpoPushToken } from '@/lib/notifications';
```

Replace the sign-out row's `onPress={logout}` with a handler that unregisters best-effort first:

```typescript
const signOut = async () => {
  const token = await getExpoPushToken();
  if (token) {
    try {
      await unregisterDeviceToken(token);
    } catch {
      // best-effort; a stale token just stops being useful, not harmful
    }
  }
  logout();
};
```

and use `onPress={signOut}` on that `XStack`.

- [ ] **Step 4: Typecheck**

Run: `cd apps/mobile && bun run typecheck`
Expected: no errors.

- [ ] **Step 5: Manual end-to-end check**

Run: `cd apps/mobile && bun run dev`. Log in, enable the streak reminder in Settings (grant permission when prompted), background and foreground the app, then check-in on any devotional screen — confirm (via `adb shell dumpsys notification` or the Expo dev tools notification log) that the streak-reminder notification is cancelled after check-in. Sign out and confirm no crash (unregister best-effort path).

- [ ] **Step 6: Commit**

```bash
git add apps/mobile/App.tsx apps/mobile/src/store/streakStore.ts apps/mobile/src/screens/ProfileScreen.tsx
git commit -m "feat(mobile): wire notification scheduler into app lifecycle"
```
