// Package preferences exposes a general per-user preferences store: an
// EAV table (see flatten.go) surfaced to callers as nested JSON, one
// namespace at a time.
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

// ThemePrefs is the "theme" preferences namespace, mirroring the mobile
// app's themeStore (mode + accent).
type ThemePrefs struct {
	Mode   string `json:"mode"`   // "dark" | "amoled" | "light"
	Accent string `json:"accent"` // "gold" | "crimson" | "marian" | "olive" | "violet"
}

// LanguagePrefs is the "language" preferences namespace, mirroring the
// mobile app's languageStore.
type LanguagePrefs struct {
	Code string `json:"code"` // "en" | "es" | "la"
}

// ReaderPrefs is the "reader" preferences namespace: font-size accessibility
// scale and pinned Bible translation, mirroring readerPrefsStore and
// readerStore.translationId. Current reading position (book/chapter) is not
// a preference and stays local-only, not synced here.
type ReaderPrefs struct {
	FontScale     float64 `json:"fontScale"`
	TranslationID string  `json:"translationId"` // empty = let the backend pick a default
}

// UserPreferences is the full nested shape served by GET/PATCH
// /api/preferences. Each field is its own namespace; adding one costs a
// struct field and a flatten/unflatten/validate trio, no migration.
type UserPreferences struct {
	Notifications *NotificationPrefs `json:"notifications,omitempty"`
	Theme         *ThemePrefs        `json:"theme,omitempty"`
	Language      *LanguagePrefs     `json:"language,omitempty"`
	Reader        *ReaderPrefs       `json:"reader,omitempty"`
}
