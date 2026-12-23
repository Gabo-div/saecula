package related

import "testing"

func TestNodeLabel(t *testing.T) {
	for id, want := range map[string]string{
		"CCC.27":                      "CatechismParagraph",
		"SAINT.AUGUSTINE":             "Saint",
		"WORK.AUGUSTINE.CONFESSIONES": "Work",
		"LITDAY.2026-04-05":           "LiturgicalDay",
		"1CO.13.4":                    "Verse",
		// Anything else is still found, only without the index.
		"COUNCIL.NICEA.I": "", "x": "", "": "",
	} {
		if got := nodeLabel(id); got != want {
			t.Errorf("nodeLabel(%q) = %q, want %q", id, got, want)
		}
	}
}
