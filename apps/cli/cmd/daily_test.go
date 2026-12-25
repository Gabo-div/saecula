package cmd

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
	"time"
)

func TestExpandVerseArg(t *testing.T) {
	cases := []struct {
		in   string
		want []string
		err  bool
	}{
		{"JHN.1.14", []string{"JHN.1.14"}, false},
		{"LUK.1.46-49", []string{"LUK.1.46", "LUK.1.47", "LUK.1.48", "LUK.1.49"}, false},
		{"1CO.13.4-4", []string{"1CO.13.4"}, false},
		{"JHN.3.18-16", nil, true}, // reversed
		{"JHN.3.x", nil, true},
		{"nope", nil, true},
	}
	for _, c := range cases {
		got, err := expandVerseArg(c.in)
		if c.err {
			if err == nil {
				t.Errorf("%s: want error, got %v", c.in, got)
			}
			continue
		}
		if err != nil {
			t.Errorf("%s: unexpected error %v", c.in, err)
			continue
		}
		if strings.Join(got, ",") != strings.Join(c.want, ",") {
			t.Errorf("%s = %v, want %v", c.in, got, c.want)
		}
	}
}

func TestResolveDate(t *testing.T) {
	got, err := resolveDate("08-15", 2026)
	if err != nil || got != "2026-08-15" {
		t.Fatalf("MM-DD = %q, %v", got, err)
	}
	if got, err := resolveDate("2026-12-25", 0); err != nil || got != "2026-12-25" {
		t.Fatalf("full = %q, %v", got, err)
	}
	if _, err := resolveDate("2026-02-30", 0); err == nil {
		t.Fatal("want error for impossible date")
	}
	if _, err := resolveDate("13-99", 2026); err == nil {
		t.Fatal("want error for bad MM-DD")
	}
}

// A gap or a repeat would show up in the app as a day with the fallback
// rotation, or as the same verse twice.
func TestDaily2027CoversEveryDayOnce(t *testing.T) {
	raw, err := os.ReadFile("../data/daily_2027.json")
	if err != nil {
		t.Fatal(err)
	}
	var entries []dailyEntry
	if err := json.Unmarshal(raw, &entries); err != nil {
		t.Fatal(err)
	}
	day := time.Date(2027, 1, 1, 0, 0, 0, 0, time.UTC)
	seen := map[string]string{}
	for _, e := range entries {
		date := day.Format("2006-01-02")
		if e.Date != date {
			t.Fatalf("got %s, want %s", e.Date, date)
		}
		day = day.AddDate(0, 0, 1)
		if e.ImageID == "" {
			t.Errorf("%s has no image", date)
		}
		ids, err := expandVerseArg(e.Verse)
		if err != nil {
			t.Errorf("%s: %v", date, err)
		}
		for _, key := range append(ids, "CCC."+e.Catechism) {
			if other := seen[key]; other != "" {
				t.Errorf("%s: %s was already on %s", date, key, other)
			}
			seen[key] = date
		}
	}
	if last := day.AddDate(0, 0, -1).Format("2006-01-02"); last != "2027-07-31" {
		t.Errorf("ends on %s", last)
	}
}
