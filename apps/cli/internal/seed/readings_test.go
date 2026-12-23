package seed

import (
	"context"
	"os"
	"slices"
	"testing"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"saecula/cli/internal/model"
)

func easter() *model.Document {
	return &model.Document{
		Type: model.TypeDailyReadings, LanguageCode: "en", TranslationID: "t",
		Days: []model.DayReadings{{Date: "1900-04-15", Readings: []model.Reading{
			{Type: "reading_1", Reference: "Acts 10:34", VerseIDs: []string{"ACT.10.34"}},
			{Type: "gospel", Reference: "John 20:1", VerseIDs: []string{"JHN.20.1", "JHN.20.2"}},
			{Type: "gospel", Reference: "John 20:1 (short)", VerseIDs: []string{"JHN.20.1"}, Alternative: true},
		}}},
	}
}

// Two readings of the same type are two readings: their position in the day is
// what tells them apart once they are edges.
func TestMapDocumentNumbersReadings(t *testing.T) {
	_, _, rels := mapDocument(easter())
	var got []string
	for _, r := range rels {
		s := r.Type + " " + r.ToID
		if r.Reading == nil {
			t.Fatalf("%s has no reading number", s)
		}
		if r.Reading.Alternative {
			s += " alt"
		}
		got = append(got, string(rune('0'+r.Reading.Position))+" "+s)
	}
	want := []string{
		"1 READS_READING_1 ACT.10.34",
		"2 READS_GOSPEL JHN.20.1", "2 READS_GOSPEL JHN.20.2",
		"3 READS_GOSPEL JHN.20.1 alt",
	}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v\nwant %v", got, want)
	}
}

// Seeding a day replaces its readings, so a second source or a corrected file
// never leaves the old citations mixed in.
func TestSeedReplacesTheReadingsOfADay(t *testing.T) {
	uri := os.Getenv("NEO4J_URI")
	if uri == "" {
		t.Skip("NEO4J_URI is not set")
	}
	ctx := context.Background()
	driver, err := neo4j.NewDriverWithContext(uri, neo4j.NoAuth())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = driver.Close(ctx) })
	run := func(cypher string) []*neo4j.Record {
		res, err := neo4j.ExecuteQuery(ctx, driver, cypher, nil, neo4j.EagerResultTransformer)
		if err != nil {
			t.Fatal(err)
		}
		return res.Records
	}
	t.Cleanup(func() { run(`MATCH (d {id: 'LITDAY.1900-04-15'}) DETACH DELETE d`) })
	// An edge from before readings were numbered.
	run(`MERGE (d:LiturgicalDay {id: 'LITDAY.1900-04-15'}) MERGE (v:Verse {id: 'MAT.28.1'}) MERGE (d)-[:READS_GOSPEL]->(v)`)

	seeder := New(noTexts{}, NewNeo4jGraphStore(driver), nil)
	for range 2 {
		if _, err := seeder.Seed(ctx, easter()); err != nil {
			t.Fatal(err)
		}
	}
	var got []string
	for _, rec := range run(`MATCH (:LiturgicalDay {id: 'LITDAY.1900-04-15'})-[r]->(v)
		RETURN r.position AS p, r.alternative AS a, v.id AS id ORDER BY p, id`) {
		p, _ := rec.Get("p")
		a, _ := rec.Get("a")
		id, _ := rec.Get("id")
		n, _ := p.(int64)
		s := string(rune('0'+n)) + " " + id.(string)
		if a == true {
			s += " alt"
		}
		got = append(got, s)
	}
	want := []string{"1 ACT.10.34", "2 JHN.20.1", "2 JHN.20.2", "3 JHN.20.1 alt"}
	if !slices.Equal(got, want) {
		t.Fatalf("got %v\nwant %v", got, want)
	}
}

type noTexts struct{}

func (noTexts) Upsert(context.Context, []TextRecord) error { return nil }
