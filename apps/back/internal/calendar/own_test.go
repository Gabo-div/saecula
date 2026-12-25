package calendar

import (
	"context"
	"encoding/json"
	"errors"
	"testing"
)

type ownStore struct {
	days map[string]Own
	err  error
}

func (s ownStore) OwnCelebrations(context.Context, string, string) (map[string]Own, error) {
	return s.days, s.err
}

var carmel = Own{
	Names: map[string]string{"es": "Virgen del Carmen", "en": "Our Lady of Mount Carmel", "la": "Beata Maria Virgo de Monte Carmelo"},
	Rank:  "SOLEMNITY",
	Color: "WHITE",
}

func celebrationsOn(t *testing.T, api *API, path string) []Celebration {
	t.Helper()
	var got dayResponse
	if err := json.Unmarshal(doGet(t, api, path).Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	return got.Celebrations
}

func TestOwnCelebrationTakesTheFirstPlace(t *testing.T) {
	api := newTestAPI(t)
	before := celebrationsOn(t, api, "/2027-07-16?lang=es")
	api.UseOwn(ownStore{days: map[string]Own{"2027-07-16": carmel}})

	got := celebrationsOn(t, api, "/2027-07-16?lang=es")
	if len(got) != len(before) {
		t.Fatalf("%d celebrations, want the first of %d replaced", len(got), len(before))
	}
	first := got[0]
	if first.Name != "Virgen del Carmen" || first.Rank != "SOLEMNITY" || first.RankName != "solemnidad" ||
		first.Colors[0] != "WHITE" || first.Season != "ORDINARY_TIME" || first.SeasonName != before[0].SeasonName || first.ID == "" {
		t.Fatalf("first = %+v", first)
	}
	if name := celebrationsOn(t, api, "/2027-07-16?lang=en")[0].Name; name != "Our Lady of Mount Carmel" {
		t.Fatalf("English name = %q", name)
	}

	var year yearResponse
	if err := json.Unmarshal(doGet(t, api, "/year/2027?lang=es").Body.Bytes(), &year); err != nil {
		t.Fatal(err)
	}
	if len(year.Days) != 365 || year.Days["2027-07-16"][0].Name != "Virgen del Carmen" {
		t.Fatalf("the year has %d days and starts July 16 with %+v", len(year.Days), year.Days["2027-07-16"][0])
	}

	// The calendar in memory is shared by every request.
	api.UseOwn(ownStore{})
	if again := celebrationsOn(t, api, "/2027-07-16?lang=es"); again[0].ID != before[0].ID {
		t.Fatalf("the calendar was changed for good: %+v", again[0])
	}
}

func TestTheCalendarOutlivesItsStore(t *testing.T) {
	api := newTestAPI(t)
	api.UseOwn(ownStore{err: errors.New("the database is down")})
	if got := celebrationsOn(t, api, "/2027-07-16?lang=es"); len(got) != 2 {
		t.Fatalf("celebrations = %+v", got)
	}
}

func TestUntilIsTheLastDayOfTheCalendar(t *testing.T) {
	if got := newTestAPI(t).Until(); got != "2030-12-31" {
		t.Fatalf("Until = %q", got)
	}
}
