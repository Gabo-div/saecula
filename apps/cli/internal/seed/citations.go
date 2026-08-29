package seed

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"sort"

	"saecula/cli/internal/scrape"
)

// SeedCitations wires the Catechism citation catalog into the graph: one
// Saint/Work node per cited entity and a CITES edge from every citing
// paragraph. It reads no localized text, so PostgreSQL is untouched; the saint
// basic-data and WROTE authorship come from the separate saints seed.
func (s *Seeder) SeedCitations(ctx context.Context, path string) (*Report, error) {
	raw, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var cat scrape.Catalog
	if err := json.Unmarshal(raw, &cat); err != nil {
		return nil, fmt.Errorf("parse catalog %s: %w", path, err)
	}

	nodes, rels := mapCitations(&cat)
	if err := s.graph.MergeNodes(ctx, nodes); err != nil {
		return nil, fmt.Errorf("merge nodes: %w", err)
	}
	if err := s.graph.MergeRelationships(ctx, rels); err != nil {
		return nil, fmt.Errorf("merge relationships: %w", err)
	}
	return &Report{NodesMerged: len(nodes), RelationshipsMerged: len(rels)}, nil
}

// mapCitations is the pure catalog → graph translation (no I/O). Saints and
// works become nodes keyed by their citation id (e.g. "SAINT.AUGUSTINE"), and
// every paragraph that cites them gets a CITES edge from "CCC.<n>". Output is
// sorted so it is deterministic and testable.
func mapCitations(cat *scrape.Catalog) ([]GraphNode, []Relationship) {
	var nodes []GraphNode
	var rels []Relationship

	emit := func(label string, refs map[string]*scrape.EntityRef) {
		ids := make([]string, 0, len(refs))
		for id := range refs {
			ids = append(ids, id)
		}
		sort.Strings(ids)
		for _, id := range ids {
			nodes = append(nodes, GraphNode{Label: label, ID: id, Props: map[string]any{}})

			paras := make([]int, 0, len(refs[id].Paragraphs))
			for p := range refs[id].Paragraphs {
				paras = append(paras, p)
			}
			sort.Ints(paras)
			for _, p := range paras {
				rels = append(rels, Relationship{
					FromID: fmt.Sprintf("CCC.%d", p), FromLabel: "CatechismParagraph",
					Type: "CITES",
					ToID: id, ToLabel: label,
				})
			}
		}
	}

	emit("Saint", cat.Saints)
	emit("Work", cat.Works)
	return nodes, rels
}
