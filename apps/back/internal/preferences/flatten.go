package preferences

import (
	"fmt"
	"regexp"
	"slices"
	"strconv"
)

var timeFormat = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

var validThemeModes = []string{"dark", "amoled", "light"}
var validAccents = []string{"gold", "crimson", "marian", "olive", "violet"}
var validLanguageCodes = []string{"en", "es", "la"}

// validFontScales mirrors the mobile app's FONT_STEPS (readerPrefsStore.ts).
var validFontScales = []float64{0.88, 1, 1.14, 1.32}

// validateNotificationPrefs rejects any set Time that isn't "HH:MM".
func validateNotificationPrefs(p NotificationPrefs) error {
	for _, tp := range []NotificationTypePref{p.StreakReminder, p.DailyVerse, p.PrayerPrompt} {
		if tp.Time != nil && !timeFormat.MatchString(*tp.Time) {
			return fmt.Errorf("invalid time format: %q", *tp.Time)
		}
	}
	return nil
}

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

func validateThemePrefs(p ThemePrefs) error {
	if !slices.Contains(validThemeModes, p.Mode) {
		return fmt.Errorf("invalid theme mode: %q", p.Mode)
	}
	if !slices.Contains(validAccents, p.Accent) {
		return fmt.Errorf("invalid theme accent: %q", p.Accent)
	}
	return nil
}

func flattenTheme(p ThemePrefs) map[string]string {
	return map[string]string{
		"theme.mode":   p.Mode,
		"theme.accent": p.Accent,
	}
}

func unflattenTheme(rows map[string]string) ThemePrefs {
	return ThemePrefs{Mode: rows["theme.mode"], Accent: rows["theme.accent"]}
}

func validateLanguagePrefs(p LanguagePrefs) error {
	if !slices.Contains(validLanguageCodes, p.Code) {
		return fmt.Errorf("invalid language code: %q", p.Code)
	}
	return nil
}

func flattenLanguage(p LanguagePrefs) map[string]string {
	return map[string]string{"language.code": p.Code}
}

func unflattenLanguage(rows map[string]string) LanguagePrefs {
	return LanguagePrefs{Code: rows["language.code"]}
}

// validateReaderPrefs only checks FontScale (a fixed accessibility step);
// TranslationID is free-form (validated against the dynamic, per-language
// translations list elsewhere, not a fixed enum here) — empty is valid and
// means "let the backend pick a default".
func validateReaderPrefs(p ReaderPrefs) error {
	if !slices.Contains(validFontScales, p.FontScale) {
		return fmt.Errorf("invalid font scale: %v", p.FontScale)
	}
	return nil
}

func flattenReader(p ReaderPrefs) map[string]string {
	return map[string]string{
		"reader.fontScale":     strconv.FormatFloat(p.FontScale, 'g', -1, 64),
		"reader.translationId": p.TranslationID,
	}
}

func unflattenReader(rows map[string]string) ReaderPrefs {
	scale, _ := strconv.ParseFloat(rows["reader.fontScale"], 64)
	return ReaderPrefs{FontScale: scale, TranslationID: rows["reader.translationId"]}
}
