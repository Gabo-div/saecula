package preferences

import (
	"fmt"
	"regexp"
	"strconv"
)

var timeFormat = regexp.MustCompile(`^([01]\d|2[0-3]):[0-5]\d$`)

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
