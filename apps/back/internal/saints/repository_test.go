package saints

import "testing"

func TestFold(t *testing.T) {
	cases := map[string]string{
		"Agustín":  "agustin",
		"BASILIO":  "basilio",
		"Orígenes": "origenes",
		"Thérèse":  "therese",
		"plain":    "plain",
	}
	for in, want := range cases {
		if got := fold(in); got != want {
			t.Errorf("fold(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestMonthKey(t *testing.T) {
	if monthKey(0) != 13 {
		t.Errorf("feast-less month should sort last, got %d", monthKey(0))
	}
	if monthKey(3) != 3 {
		t.Errorf("month 3 should be 3, got %d", monthKey(3))
	}
}

func sample() []ListItem {
	return []ListItem{
		{ID: "SAINT.AUGUSTINE", Name: "San Agustín de Hipona", FeastMonth: 8},
		{ID: "SAINT.THOMAS", Name: "Santo Tomás de Aquino", FeastMonth: 1},
		{ID: "SAINT.ORIGEN", Name: "Orígenes", Role: "father", FeastMonth: 0},
		{ID: "SAINT.BASIL", Name: "San Basilio Magno", FeastMonth: 1},
	}
}

func TestSelectPageSearchSpansAllMonths(t *testing.T) {
	// A query ignores the month filter and is accent-insensitive.
	page, total := selectPage(sample(), ListParams{Query: "agustin", Month: 1, Limit: 20})
	if total != 1 || len(page) != 1 || page[0].ID != "SAINT.AUGUSTINE" {
		t.Fatalf("want only Augustine, got total=%d %+v", total, page)
	}
}

func TestSelectPageMonthFilter(t *testing.T) {
	page, total := selectPage(sample(), ListParams{Month: 1, Sort: "name", Limit: 20})
	if total != 2 {
		t.Fatalf("want 2 January saints, got %d", total)
	}
	// name sort: Basilio before Tomás.
	if page[0].ID != "SAINT.BASIL" || page[1].ID != "SAINT.THOMAS" {
		t.Errorf("name sort wrong: %+v", []string{page[0].ID, page[1].ID})
	}
}

func TestSelectPageFeastSortAndPaging(t *testing.T) {
	// Feast order: month 1 saints (Basil, Thomas), then Aug, then feast-less Origen.
	page, total := selectPage(sample(), ListParams{Sort: "feast", Limit: 2, Offset: 0})
	if total != 4 {
		t.Fatalf("want total 4, got %d", total)
	}
	if page[0].FeastMonth != 1 || page[1].FeastMonth != 1 {
		t.Errorf("feast sort should lead with January: %+v", page)
	}
	// Second page carries the rest and ends with the feast-less saint.
	rest, _ := selectPage(sample(), ListParams{Sort: "feast", Limit: 2, Offset: 2})
	if len(rest) != 2 || rest[1].ID != "SAINT.ORIGEN" {
		t.Errorf("feast-less saint should sort last: %+v", rest)
	}
}
