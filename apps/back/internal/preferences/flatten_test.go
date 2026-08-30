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
