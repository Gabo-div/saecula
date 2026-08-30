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

func TestValidateNotificationPrefsAcceptsValidTime(t *testing.T) {
	p := NotificationPrefs{
		StreakReminder: NotificationTypePref{Enabled: true, Time: strPtr("20:00")},
		DailyVerse:     NotificationTypePref{Enabled: true, Time: strPtr("08:00")},
		PrayerPrompt:   NotificationTypePref{Enabled: true, Time: strPtr("23:59")},
	}
	if err := validateNotificationPrefs(p); err != nil {
		t.Errorf("validateNotificationPrefs(%+v) = %v, want nil", p, err)
	}
}

func TestValidateNotificationPrefsRejectsMalformedTime(t *testing.T) {
	p := NotificationPrefs{
		StreakReminder: NotificationTypePref{Enabled: true, Time: strPtr("8:00")},
	}
	if err := validateNotificationPrefs(p); err == nil {
		t.Errorf("validateNotificationPrefs(%+v) = nil, want error", p)
	}
}

func TestFlattenThemeAndUnflattenRoundTrip(t *testing.T) {
	p := ThemePrefs{Mode: "amoled", Accent: "marian"}
	upserts := flattenTheme(p)
	want := map[string]string{"theme.mode": "amoled", "theme.accent": "marian"}
	if len(upserts) != len(want) {
		t.Fatalf("upserts = %v, want %v", upserts, want)
	}
	for k, v := range want {
		if upserts[k] != v {
			t.Errorf("upserts[%q] = %q, want %q", k, upserts[k], v)
		}
	}

	got := unflattenTheme(upserts)
	if got != p {
		t.Errorf("unflattenTheme(flattenTheme(p)) = %+v, want %+v", got, p)
	}
}

func TestUnflattenThemeDefaultsMissingKeys(t *testing.T) {
	got := unflattenTheme(map[string]string{})
	if got.Mode != "" || got.Accent != "" {
		t.Errorf("unflattenTheme({}) = %+v, want zero value", got)
	}
}

func TestValidateThemePrefsRejectsUnknownModeOrAccent(t *testing.T) {
	if err := validateThemePrefs(ThemePrefs{Mode: "dark", Accent: "gold"}); err != nil {
		t.Errorf("validateThemePrefs(valid) = %v, want nil", err)
	}
	if err := validateThemePrefs(ThemePrefs{Mode: "neon", Accent: "gold"}); err == nil {
		t.Error("validateThemePrefs(bad mode) = nil, want error")
	}
	if err := validateThemePrefs(ThemePrefs{Mode: "dark", Accent: "rainbow"}); err == nil {
		t.Error("validateThemePrefs(bad accent) = nil, want error")
	}
}

func TestFlattenLanguageAndUnflattenRoundTrip(t *testing.T) {
	p := LanguagePrefs{Code: "es"}
	upserts := flattenLanguage(p)
	want := map[string]string{"language.code": "es"}
	if len(upserts) != len(want) || upserts["language.code"] != "es" {
		t.Fatalf("upserts = %v, want %v", upserts, want)
	}
	if got := unflattenLanguage(upserts); got != p {
		t.Errorf("unflattenLanguage(flattenLanguage(p)) = %+v, want %+v", got, p)
	}
}

func TestValidateLanguagePrefsRejectsUnknownCode(t *testing.T) {
	if err := validateLanguagePrefs(LanguagePrefs{Code: "en"}); err != nil {
		t.Errorf("validateLanguagePrefs(en) = %v, want nil", err)
	}
	if err := validateLanguagePrefs(LanguagePrefs{Code: "fr"}); err == nil {
		t.Error("validateLanguagePrefs(fr) = nil, want error")
	}
}

func TestFlattenReaderAndUnflattenRoundTrip(t *testing.T) {
	p := ReaderPrefs{FontScale: 1.14, TranslationID: "kjv"}
	upserts := flattenReader(p)
	want := map[string]string{"reader.fontScale": "1.14", "reader.translationId": "kjv"}
	if len(upserts) != len(want) {
		t.Fatalf("upserts = %v, want %v", upserts, want)
	}
	for k, v := range want {
		if upserts[k] != v {
			t.Errorf("upserts[%q] = %q, want %q", k, upserts[k], v)
		}
	}
	if got := unflattenReader(upserts); got != p {
		t.Errorf("unflattenReader(flattenReader(p)) = %+v, want %+v", got, p)
	}
}

func TestUnflattenReaderDefaultsMissingFontScale(t *testing.T) {
	got := unflattenReader(map[string]string{})
	if got.FontScale != 0 || got.TranslationID != "" {
		t.Errorf("unflattenReader({}) = %+v, want zero value", got)
	}
}

func TestValidateReaderPrefsRejectsUnknownFontScale(t *testing.T) {
	if err := validateReaderPrefs(ReaderPrefs{FontScale: 1, TranslationID: ""}); err != nil {
		t.Errorf("validateReaderPrefs(1) = %v, want nil", err)
	}
	if err := validateReaderPrefs(ReaderPrefs{FontScale: 2.5}); err == nil {
		t.Error("validateReaderPrefs(2.5) = nil, want error")
	}
}
