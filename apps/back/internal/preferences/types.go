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
