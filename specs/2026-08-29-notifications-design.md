# Notifications — Design

Date: 2026-08-29
Promotes roadmap item 1 ([`ROADMAP.md`](../ROADMAP.md)) and its sub-roadmap
([`specs/2026-08-18-notifications-roadmap.md`](2026-08-18-notifications-roadmap.md))
to an implementable design.

## Goal

Local, scheduled notifications for three use cases — streak reminder, daily
verse, prayer prompt — plus the server-side plumbing (device tokens, a push
sender) so remote push can be turned on for future use cases without another
migration. Also introduces a general per-user preferences store, since
notification settings are the first of what will be several synced
preferences.

## Decisions (locked)

- Local notifications cover cases 1–3 from the sub-roadmap (streak, daily
  verse, prayer prompt). Cases 4–5 (liturgical calendar, app news) need
  server-initiated content that doesn't exist yet — deferred, but the
  device-token store and push sender built here are what they'll use.
- "Daily readings" (sub-roadmap case 2) is replaced by **daily verse**
  (`fetchDailyVerse`) — simpler content, already deterministic per day, no
  per-user state.
- Preferences (notification settings first, others later) live in a general
  `user_preferences` table, not a notifications-only one — see Data model.
- No concrete remote-push trigger job (cron, calendar-change watcher) is
  built in this pass. The sender and token store are ready to be called by
  one once a case needs it.

## Data model

Migration `libs/db/migrations/014_notifications.sql`:

```sql
-- +goose Up
CREATE TABLE user_preferences (
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  key        TEXT NOT NULL,   -- dot-namespaced, e.g. 'notifications.streakReminder.enabled'
  value      TEXT NOT NULL,   -- 'true'/'false' for bools, plain string otherwise (e.g. '08:00')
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

`user_preferences` is a general EAV store, not specific to notifications:

- **One user, one preference** — `PRIMARY KEY(user_id, key)` lookup.
- **One preference, all users** (e.g. future "which users have streak
  reminders on" for a batch push) — the `(key, value)` index.
- Any future preference (theme, language, reader defaults) can adopt this
  table with no new migration — just a new `key` namespace. This pass only
  writes `notifications.*` keys; migrating the existing local-only stores
  (theme/language/reader) onto it is out of scope here.

Notification keys written by this feature: `notifications.streakReminder.enabled`,
`notifications.streakReminder.time`, `notifications.dailyVerse.enabled`,
`notifications.dailyVerse.time`, `notifications.prayerPrompt.enabled`,
`notifications.prayerPrompt.time`.

`device_tokens` is plain operational data (one row per device a user has
push-registered), not a preference — it stays its own table.

## Backend

### `internal/preferences` (new package)

Owns the flatten/unflatten between the nested JSON contract shape and the
EAV rows — callers (mobile, contracts) never see dot-namespaced keys.

- `Repository` — `GetAll(ctx, userID) ([]Preference, error)`,
  `UpsertMany(ctx, userID, []Preference) error` (`Preference{Key, Value string}`).
- `API` (`server.API`, mounted `/preferences` under `ProtectedAPIs`):
  - `GET /api/preferences` — reads all rows for the caller, unflattens into
    `UserPreferences`, defaults missing keys (all notification types off,
    no time set) rather than erroring.
  - `PATCH /api/preferences` — body is a partial `UserPreferences`; each
    top-level namespace present (e.g. `notifications`) is flattened and
    upserted whole — not a deep per-leaf merge across namespaces, but a
    full replace of the namespaces the caller sent.

### `internal/notifications` (new package)

- `Repository` — `RegisterToken(ctx, userID, token, platform) error`,
  `UnregisterToken(ctx, userID, token) error`.
- `API` (`server.API`, mounted `/notifications` under `ProtectedAPIs`):
  - `POST /api/notifications/token` — body `{token, platform}`, upserts
    (unique on `user_id, token`, so re-registering the same token is a no-op).
  - `DELETE /api/notifications/token/{token}` — path param; called on
    logout so a stale device stops being a push target.
- `ExpoPushSender` — plain `net/http` POST to `https://exp.host/--/api/v2/push/send`
  (same minimal-client shape as `internal/mailer`'s `ResendMailer`, no SDK).
  Exposed for a future trigger to call; nothing in this pass calls it —
  there's no scheduled content source yet for cases 4–5.

### Contracts (`packages/contracts/src/index.ts`)

```typescript
export interface NotificationTypePref {
  enabled: boolean;
  time?: string; // "HH:MM", local; absent = not yet set
}

export interface NotificationPrefs {
  streakReminder: NotificationTypePref;
  dailyVerse: NotificationTypePref;
  prayerPrompt: NotificationTypePref;
}

// Open to more namespaces as other stores adopt user_preferences.
export interface UserPreferences {
  notifications?: NotificationPrefs;
}

export interface RegisterDeviceTokenRequest {
  token: string;
  platform: 'ios' | 'android';
}
```

## Mobile

### Dependency

Add `expo-notifications`; register its config plugin and iOS/Android
permission strings in `app.json` (`plugins` array already exists).

### `notificationsStore.ts` (new, zustand + persist, pattern from `themeStore.ts`)

- State: `NotificationPrefs` shape (mirrors contracts) + `permissionGranted: boolean`.
- `AsyncStorage` persistence is the instant-apply local cache (works offline,
  survives app restarts without a round trip).
- `setTypePref(type, patch)` — optimistic local update, then fire-and-forget
  `PATCH /api/preferences` with `{notifications: <full current prefs>}`
  (same "don't block the UI on the network" style as `streakStore.checkin`).
- `hydrate()` — `GET /api/preferences` on login/launch; server value wins
  (last-write-wins across devices/reinstalls).

### Permission flow

Requested lazily: the first time the user turns any notification toggle on
in Settings, not on cold launch. Denied → toggle stays off; a note in
Settings points to the OS settings screen to re-enable.

### Scheduler (`lib/notifications.ts`, new)

Declarative, matching the sub-roadmap's block 4: compute the desired set of
local notifications from current prefs + live data, diff against
`Notifications.getAllScheduledNotificationsAsync()`, cancel what's stale,
schedule what's missing. Invoked from `App.tsx` on auth and on an `AppState`
foreground listener (new — `App.tsx` has none today).

Per-type behavior:

- **Streak reminder** — schedules "later today" only if `!todayDone`
  (`useStreakStore`). `checkin` success cancels it immediately (sub-roadmap
  block 5).
- **Daily verse** — at schedule time, calls `fetchDailyVerse()` for the day
  being scheduled and embeds the reference + text in the notification body,
  so no network call is needed at fire time.
- **Prayer prompt** — fixed local time, static body text (no content fetch).

### Settings UI

New section in `SettingsScreen.tsx`, following the existing toggle-row
pattern (theme mode rows): one row per type with an enabled toggle and a
time picker where applicable.

## Error handling

- Preference sync (`PATCH`/`GET /api/preferences`) is best-effort like
  streak check-in: failures are swallowed, local state stays authoritative
  until the next successful sync. No user-facing error for a sync failure.
- Push token register/unregister failures are logged, not surfaced —
  losing a push registration degrades to "no remote notification," not a
  broken app.
- Notification permission denial is a normal state, not an error: toggle
  reflects it, no retry loop.

## Testing

- Backend: `internal/preferences` — flatten/unflatten round-trip, partial
  `PATCH` replaces only the namespaces sent, defaults for unset keys.
  `internal/notifications` — token upsert idempotency, unregister removes
  the row.
- Mobile: scheduler's diff logic (desired set vs. already-scheduled) as a
  pure-function unit test — given prefs + `todayDone` + a mock "now," assert
  the cancel/schedule set. Store's optimistic-update + fire-and-forget sync,
  matching `streakStore`'s existing test shape if one exists.

## Out of scope (v1)

- Remote push trigger jobs (liturgical calendar changes, app news) — no
  content source exists yet; only the token store and sender are built.
- Migrating existing local-only stores (theme, language, reader prefs) onto
  `user_preferences` — the table is general-purpose but this pass only
  writes `notifications.*` keys.
- Quiet hours / max-frequency caps — open question carried over from the
  sub-roadmap, resolved when a concrete need arises.
- Deep-linking from a tapped notification to a specific screen — decided
  against; the OS default (tapping opens the app) is enough, no per-type
  routing needed.

## Known follow-ups (post-implementation, v1 shipped 2026-08-30)

Left over from the final review's fix wave, none blocking, none scheduled:

- `notificationsStore.ts`'s `permissionGranted` field is written
  (`setPermissionGranted`, called from `SettingsScreen`'s toggle handler)
  but never read anywhere — `SettingsScreen` tracks its own local
  `permissionDenied` flag instead. Either wire the store field into that
  check or delete the field and setter.
- `SettingsScreen`'s `toggleType` always sets `time` to the type's fixed
  default when enabling, even if a different time was already saved
  (e.g. from another device). Harmless while no time-picker exists — every
  enable uses the same default regardless — but once a picker or
  multi-device editing lands, a toggle off→on will silently discard a
  previously-chosen time.
- `streakStore.ts` and `lib/notifications.ts` import each other
  (`streakStore.checkin`/`refresh` call `syncScheduledNotifications`;
  `syncScheduledNotifications` reads `useStreakStore.getState().todayDone`).
  Verified safe (neither side touches the other's exports at module-load
  time, only inside later async callbacks), but architecturally backwards —
  a store depending on a lib that depends back on the store. Not urgent,
  worth not extending further.
- `lib/notifications.ts`'s in-flight guard for `syncScheduledNotifications`
  coalesces concurrent calls onto whichever run started first (leading-edge),
  so a caller whose trigger fired *during* an in-flight run can be served a
  result computed before that trigger's state change landed (e.g. app
  launch's `hydrate()`-chained sync and `streakStore.refresh()`'s sync
  racing at cold start). Self-heals at the next foreground or check-in.
  Fix, if ever needed: swap the coalesce for a serialized queue —
  ```ts
  let queue: Promise<void> = Promise.resolve();
  export function syncScheduledNotifications(): Promise<void> {
    queue = queue.catch(() => {}).then(doSync);
    return queue;
  }
  ```
  (costs an extra sequential `/api/bible/daily` fetch on overlapping calls
  instead of coalescing to one, in exchange for every caller seeing
  up-to-date state).
