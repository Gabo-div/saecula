package seed

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"sort"
)

// saintsTranslationID labels the saint names we author ourselves (for saints
// with no romcal feast to borrow a localized name from).
const saintsTranslationID = "saecula"

// SaintPayload is one hand-authored saint record in data/saints.json. Feast,
// localized name, rank and Doctor status come from romcal via RomcalID; this
// carries only the delta. Names is populated ONLY for saints with no RomcalID.
type SaintPayload struct {
	ID       string            `json:"id"`        // citation key, e.g. "SAINT.AUGUSTINE"
	RomcalID string            `json:"romcal_id"` // "" when the saint has no feast
	Role     string            `json:"role"`      // "saint" | "father"
	Born     *int              `json:"born"`
	Died     *int              `json:"died"`
	ImageID  string            `json:"image_id"`
	Names    map[string]string `json:"names"` // lang -> name; only for RomcalID == ""
	Works    []WorkPayload     `json:"works"` // works this saint wrote
	Meta     json.RawMessage   `json:"meta,omitempty"`
}

// WorkPayload is one cited work with its localized titles.
type WorkPayload struct {
	ID    string            `json:"id"`    // citation key, e.g. "WORK.AUGUSTINE.CONFESSIONES"
	Names map[string]string `json:"names"` // lang -> title
}

// SaintRow is one row destined for PostgreSQL's saints table.
type SaintRow struct {
	ID       string
	RomcalID *string
	Role     string
	Born     *int
	Died     *int
	ImageID  *string
	Meta     json.RawMessage
}

// SaintStore abstracts the saints basic-data table.
type SaintStore interface {
	Upsert(ctx context.Context, rows []SaintRow) error
}

// SeedSaints loads hand-authored saint basic data and persists it: rows to
// PostgreSQL, node property enrichment + WROTE edges to the graph, and authored
// localized names (for saints romcal doesn't cover) to text_documents.
func (s *Seeder) SeedSaints(ctx context.Context, path string) (*Report, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var saints []SaintPayload
	if err := json.Unmarshal(raw, &saints); err != nil {
		return nil, fmt.Errorf("parse saints %s: %w", path, err)
	}

	rows, nodes, rels, texts := mapSaints(saints)

	if err := s.texts.Upsert(ctx, texts); err != nil {
		return nil, fmt.Errorf("upsert names: %w", err)
	}
	if s.saints != nil {
		if err := s.saints.Upsert(ctx, rows); err != nil {
			return nil, fmt.Errorf("upsert saints: %w", err)
		}
	}
	if err := s.graph.MergeNodes(ctx, nodes); err != nil {
		return nil, fmt.Errorf("merge nodes: %w", err)
	}
	if err := s.graph.MergeRelationships(ctx, rels); err != nil {
		return nil, fmt.Errorf("merge relationships: %w", err)
	}
	return &Report{TextsUpserted: len(texts), NodesMerged: len(nodes), RelationshipsMerged: len(rels)}, nil
}

// mapSaints is the pure saints.json → store operations translation (no I/O).
// Output is ordered by input so it is deterministic and testable.
func mapSaints(saints []SaintPayload) ([]SaintRow, []GraphNode, []Relationship, []TextRecord) {
	var (
		rows  []SaintRow
		nodes []GraphNode
		rels  []Relationship
		texts []TextRecord
	)

	for _, p := range saints {
		rows = append(rows, SaintRow{
			ID: p.ID, RomcalID: strPtr(p.RomcalID), Role: p.Role,
			Born: p.Born, Died: p.Died, ImageID: strPtr(p.ImageID), Meta: p.Meta,
		})

		props := map[string]any{"role": p.Role}
		if p.RomcalID != "" {
			props["romcal_id"] = p.RomcalID
		}
		if p.Born != nil {
			props["born"] = *p.Born
		}
		if p.Died != nil {
			props["died"] = *p.Died
		}
		if p.ImageID != "" {
			props["image_id"] = p.ImageID
		}
		nodes = append(nodes, GraphNode{Label: "Saint", ID: p.ID, Props: props})

		works := append([]WorkPayload(nil), p.Works...)
		sort.Slice(works, func(i, j int) bool { return works[i].ID < works[j].ID })
		for _, w := range works {
			nodes = append(nodes, GraphNode{Label: "Work", ID: w.ID, Props: map[string]any{}})
			rels = append(rels, Relationship{
				FromID: p.ID, FromLabel: "Saint",
				Type: "WROTE",
				ToID: w.ID, ToLabel: "Work",
			})
			langs := make([]string, 0, len(w.Names))
			for lang := range w.Names {
				langs = append(langs, lang)
			}
			sort.Strings(langs)
			for _, lang := range langs {
				texts = append(texts, TextRecord{
					EntityID:      w.ID,
					LanguageCode:  lang,
					TranslationID: saintsTranslationID,
					RawContent:    w.Names[lang],
					Metadata:      json.RawMessage(`{}`),
				})
			}
		}

		langs := make([]string, 0, len(p.Names))
		for lang := range p.Names {
			langs = append(langs, lang)
		}
		sort.Strings(langs)
		for _, lang := range langs {
			texts = append(texts, TextRecord{
				EntityID:      p.ID,
				LanguageCode:  lang,
				TranslationID: saintsTranslationID,
				RawContent:    p.Names[lang],
				Metadata:      json.RawMessage(`{}`),
			})
		}
	}
	return rows, nodes, rels, texts
}

func strPtr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}
