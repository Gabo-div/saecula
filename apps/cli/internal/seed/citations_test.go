package seed

import (
	"testing"

	"saecula/cli/internal/scrape"
)

func TestMapCitations(t *testing.T) {
	cat := &scrape.Catalog{
		Saints: map[string]*scrape.EntityRef{
			"SAINT.AUGUSTINE": {Paragraphs: map[int][]string{1: {"es"}, 27: {"es", "en"}}},
		},
		Works: map[string]*scrape.EntityRef{
			"WORK.AUGUSTINE.CONFESSIONES": {Paragraphs: map[int][]string{27: {"es"}}},
		},
		Scripture: map[string]*scrape.EntityRef{
			"BIBLE.JHN.3.16": {Paragraphs: map[int][]string{27: {"es"}}},
		},
	}

	nodes, rels := mapCitations(cat)

	wantNodes := map[string]string{"SAINT.AUGUSTINE": "Saint", "WORK.AUGUSTINE.CONFESSIONES": "Work"}
	if len(nodes) != len(wantNodes) {
		t.Fatalf("got %d nodes, want %d: %+v", len(nodes), len(wantNodes), nodes)
	}
	for _, n := range nodes {
		if wantNodes[n.ID] != n.Label {
			t.Errorf("node %s: label %q, want %q", n.ID, n.Label, wantNodes[n.ID])
		}
	}

	// One CITES edge per (paragraph, entity): 2 for Augustine + 1 for the work.
	type edge struct{ from, to, label string }
	got := map[edge]bool{}
	for _, r := range rels {
		if r.Type != "CITES" || r.FromLabel != "CatechismParagraph" {
			t.Errorf("unexpected rel %+v", r)
		}
		got[edge{r.FromID, r.ToID, r.ToLabel}] = true
	}
	want := []edge{
		{"CCC.1", "SAINT.AUGUSTINE", "Saint"},
		{"CCC.27", "SAINT.AUGUSTINE", "Saint"},
		{"CCC.27", "WORK.AUGUSTINE.CONFESSIONES", "Work"},
		// Scripture edge points at the Verse node id (BIBLE. prefix stripped).
		{"CCC.27", "JHN.3.16", "Verse"},
	}
	if len(rels) != len(want) {
		t.Fatalf("got %d rels, want %d: %+v", len(rels), len(want), rels)
	}
	for _, e := range want {
		if !got[e] {
			t.Errorf("missing edge %+v", e)
		}
	}
}
