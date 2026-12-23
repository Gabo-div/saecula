package admin

import (
	"encoding/json"
	"reflect"
	"testing"
)

// The graph is queried for integer chapters and years, so a round trip through
// the editor must not turn 3 into 3.0.
func TestParsePropsKeepsIntegers(t *testing.T) {
	got, err := parseProps(json.RawMessage(`{"chapter":3,"weight":0.5,"book":"JHN","is_doctor":true,"era":null,"years":[1,2]}`))
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]any{
		"chapter": int64(3), "weight": 0.5, "book": "JHN", "is_doctor": true, "era": nil,
		"years": []any{int64(1), int64(2)},
	}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("parseProps = %#v, want %#v", got, want)
	}
}

func TestParsePropsRejectsNonObjects(t *testing.T) {
	for _, raw := range []string{`[1]`, `"x"`, `3`, `{`} {
		if _, err := parseProps(json.RawMessage(raw)); err == nil {
			t.Errorf("parseProps(%s) accepted", raw)
		}
	}
	got, err := parseProps(nil)
	if err != nil || len(got) != 0 {
		t.Errorf("absent props = %v, %v; want empty", got, err)
	}
}

// Labels and relationship types are spliced into Cypher, which cannot take them
// as parameters, so this is the injection boundary.
func TestValidName(t *testing.T) {
	for _, ok := range []string{"Verse", "READS_READING_1", "CatechismParagraph"} {
		if !validName(ok) {
			t.Errorf("validName(%q) = false", ok)
		}
	}
	for _, bad := range []string{"", "1Verse", "Verse) DETACH DELETE (n", "A B", "A`B", "A:B", "Ñ"} {
		if validName(bad) {
			t.Errorf("validName(%q) = true", bad)
		}
	}
}
