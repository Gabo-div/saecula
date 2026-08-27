package seed

import "testing"

func intp(n int) *int { return &n }

func TestMapSaints(t *testing.T) {
	saints := []SaintPayload{
		{
			ID: "SAINT.AUGUSTINE", RomcalID: "augustine_of_hippo_bishop", Role: "saint",
			Born: intp(354), Died: intp(430), ImageID: "augustine-of-hippo",
			Works: []string{"WORK.AUGUSTINE.CONFESSIONES"},
		},
		{
			// No romcal feast: name is authored, romcal_id stays null.
			ID: "SAINT.ORIGEN", Role: "father", Born: intp(185), Died: intp(253),
			Names: map[string]string{"en": "Origen", "es": "Orígenes", "la": "Origenes"},
		},
	}

	rows, nodes, rels, texts := mapSaints(saints)

	if len(rows) != 2 {
		t.Fatalf("got %d rows, want 2", len(rows))
	}
	if rows[0].RomcalID == nil || *rows[0].RomcalID != "augustine_of_hippo_bishop" {
		t.Errorf("augustine romcal_id: %v", rows[0].RomcalID)
	}
	if rows[1].RomcalID != nil {
		t.Errorf("origen romcal_id should be nil, got %v", *rows[1].RomcalID)
	}

	// Nodes: 2 Saint + 1 Work (Augustine's work).
	labels := map[string]string{}
	for _, n := range nodes {
		labels[n.ID] = n.Label
	}
	if labels["SAINT.AUGUSTINE"] != "Saint" || labels["SAINT.ORIGEN"] != "Saint" {
		t.Errorf("saint labels wrong: %+v", labels)
	}
	if labels["WORK.AUGUSTINE.CONFESSIONES"] != "Work" {
		t.Errorf("work node missing: %+v", labels)
	}

	// One WROTE edge, Augustine → his work.
	if len(rels) != 1 || rels[0].Type != "WROTE" ||
		rels[0].FromID != "SAINT.AUGUSTINE" || rels[0].ToID != "WORK.AUGUSTINE.CONFESSIONES" {
		t.Errorf("WROTE edge wrong: %+v", rels)
	}

	// Names authored only for Origen (3 langs); Augustine borrows from romcal.
	if len(texts) != 3 {
		t.Fatalf("got %d name records, want 3: %+v", len(texts), texts)
	}
	for _, r := range texts {
		if r.EntityID != "SAINT.ORIGEN" || r.TranslationID != saintsTranslationID {
			t.Errorf("unexpected name record %+v", r)
		}
	}
}
