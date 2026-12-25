package canon

import "testing"

func TestParseVerseID(t *testing.T) {
	book, chapter, verse, ok := ParseVerseID("1CO.13.4")
	if !ok || book != "1CO" || chapter != 13 || verse != 4 {
		t.Fatalf("1CO.13.4 = %q %d %d %v", book, chapter, verse, ok)
	}
	for _, bad := range []string{"", "CCC.27", "BIBLE.JHN.3.16", "JHN.x.1", "JHN.3.", "JHN.0.1", "JHN.3.-1"} {
		if _, _, _, ok := ParseVerseID(bad); ok {
			t.Errorf("%q accepted", bad)
		}
	}
}

func TestReference(t *testing.T) {
	john, _ := ByCode("JHN")
	if got := john.Reference("es", 3, 16, 16); got != "Juan 3:16" {
		t.Errorf("single = %q", got)
	}
	if got := john.Reference("en", 3, 16, 18); got != "John 3:16-18" {
		t.Errorf("range = %q", got)
	}
	if got := john.Name("la"); got != "John" {
		t.Errorf("no Latin name in the catalog, want the English one, got %q", got)
	}
}

func TestDailyRotation(t *testing.T) {
	seen := map[string]bool{}
	for day := 1; day <= 366; day++ {
		verse, paragraph := Daily(day)
		if _, _, _, ok := ParseVerseID(verse); !ok || paragraph < 1 || paragraph > 2865 {
			t.Fatalf("day %d = %q, %d", day, verse, paragraph)
		}
		if next, _ := Daily(day + 1); next == verse {
			t.Fatalf("days %d and %d share %s", day, day+1, verse)
		}
		seen[verse] = true
	}
	if len(seen) < 40 {
		t.Fatalf("only %d different verses in a year", len(seen))
	}
}

func TestPrintedReference(t *testing.T) {
	esther, _ := ByCode("EST")
	for want, labels := range map[string][2]string{
		"Ester 4:17k":     {"17k", "17k"},
		"Ester 4:17k-17m": {"17k", "17m"},
		"Ester 4":         {"", ""},
	} {
		if got := esther.PrintedReference("es", 4, labels[0], labels[1]); got != want {
			t.Errorf("%v = %q, want %q", labels, got, want)
		}
	}
}

func TestLettered(t *testing.T) {
	for id, want := range map[string]bool{"EST.4.101": true, "1KI.11.125": true, "EST.4.17": false, "PSA.119.105": false, "CCC.101": false} {
		if got := Lettered(id); got != want {
			t.Errorf("Lettered(%q) = %v", id, got)
		}
	}
}
