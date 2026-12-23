package admin

import (
	"context"
	"errors"
	"fmt"
	"slices"

	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
)

var (
	ErrNotFound = errors.New("not found")
	ErrExists   = errors.New("already exists")
)

// The graph schema documented in the README. Offered alongside whatever is
// already stored, so the first node of a kind can be created from the panel.
var (
	schemaLabels = []string{
		"CatechismParagraph", "Council", "Dogma", "HistoricalEvent", "LiturgicalDay",
		"PatristicDocument", "Saint", "Verse", "Work",
	}
	schemaRelTypes = []string{"CITES", "DEFINES", "FOLLOWS", "READS", "WROTE"}
)

type Meta struct {
	Labels   []string `json:"labels"`
	RelTypes []string `json:"rel_types"`
}

type Node struct {
	ID     string         `json:"id"`
	Labels []string       `json:"labels"`
	Props  map[string]any `json:"props"`
}

type Link struct {
	Source string `json:"source"`
	Target string `json:"target"`
	Type   string `json:"type"`
}

type Neighbor struct {
	Link
	Direction      string   `json:"direction"` // in | out
	NeighborID     string   `json:"neighbor_id"`
	NeighborLabels []string `json:"neighbor_labels"`
}

type NodeDetail struct {
	Node
	Neighbors []Neighbor `json:"neighbors"`
}

// GraphStore edits the concept graph. Labels and relationship types must have
// passed validName before they get here.
type GraphStore interface {
	Meta(ctx context.Context) (Meta, error)
	// Graph returns up to limit nodes and only the links between them.
	Graph(ctx context.Context, label string, limit int) ([]Node, []Link, error)
	// Nodes matches query against ids and string properties, ignoring case.
	Nodes(ctx context.Context, label, query string, limit int) ([]Node, error)
	Node(ctx context.Context, id string) (*NodeDetail, error)
	// CreateNode returns ErrExists when any node already has that id.
	CreateNode(ctx context.Context, label, id string, props map[string]any) (*Node, error)
	// UpdateNode merges props into the node; a null value removes the property.
	UpdateNode(ctx context.Context, id string, props map[string]any) (*Node, error)
	DeleteNode(ctx context.Context, id string) error
	CreateRelationship(ctx context.Context, link Link) error
	DeleteRelationship(ctx context.Context, link Link) error
}

type Neo4jGraphStore struct {
	driver neo4j.DriverWithContext
}

var _ GraphStore = (*Neo4jGraphStore)(nil)

func NewNeo4jGraphStore(driver neo4j.DriverWithContext) *Neo4jGraphStore {
	return &Neo4jGraphStore{driver: driver}
}

const returnNode = ` RETURN n.id AS id, labels(n) AS labels, properties(n) AS props`

func (s *Neo4jGraphStore) query(ctx context.Context, cypher string, params map[string]any) ([]*neo4j.Record, error) {
	res, err := neo4j.ExecuteQuery(ctx, s.driver, cypher, params, neo4j.EagerResultTransformer)
	if err != nil {
		return nil, err
	}
	return res.Records, nil
}

// one runs a query expected to touch a single node and maps "nothing matched"
// to ErrNotFound.
func (s *Neo4jGraphStore) one(ctx context.Context, cypher string, params map[string]any) (*neo4j.Record, error) {
	records, err := s.query(ctx, cypher, params)
	if err != nil {
		return nil, err
	}
	if len(records) == 0 {
		return nil, ErrNotFound
	}
	return records[0], nil
}

func (s *Neo4jGraphStore) Meta(ctx context.Context) (Meta, error) {
	meta := Meta{Labels: slices.Clone(schemaLabels), RelTypes: slices.Clone(schemaRelTypes)}
	for _, q := range []struct {
		cypher string
		into   *[]string
	}{
		{`MATCH (n) UNWIND labels(n) AS name RETURN DISTINCT name`, &meta.Labels},
		{`MATCH ()-[r]->() RETURN DISTINCT type(r) AS name`, &meta.RelTypes},
	} {
		records, err := s.query(ctx, q.cypher, nil)
		if err != nil {
			return Meta{}, err
		}
		for _, rec := range records {
			*q.into = append(*q.into, text(rec, "name"))
		}
		slices.Sort(*q.into)
		*q.into = slices.Compact(*q.into)
	}
	return meta, nil
}

func (s *Neo4jGraphStore) Graph(ctx context.Context, label string, limit int) ([]Node, []Link, error) {
	records, err := s.query(ctx, `MATCH (n`+labelFilter(label)+`)
		WHERE n.id IS NOT NULL
		WITH n ORDER BY n.id LIMIT $limit
		OPTIONAL MATCH (n)-[r]->(m)
		RETURN n.id AS id, labels(n) AS labels, properties(n) AS props,
		       collect([m.id, type(r)]) AS links`,
		map[string]any{"limit": limit})
	if err != nil {
		return nil, nil, err
	}

	nodes := make([]Node, 0, len(records))
	present := make(map[string]bool, len(records))
	for _, rec := range records {
		n := node(rec)
		nodes = append(nodes, n)
		present[n.ID] = true
	}
	links := []Link{}
	for i, rec := range records {
		raw, _ := rec.Get("links")
		pairs, _ := raw.([]any)
		for _, p := range pairs {
			pair := strs(p)
			if len(pair) == 2 && present[pair[0]] {
				links = append(links, Link{Source: nodes[i].ID, Target: pair[0], Type: pair[1]})
			}
		}
	}
	return nodes, links, nil
}

func (s *Neo4jGraphStore) Nodes(ctx context.Context, label, query string, limit int) ([]Node, error) {
	records, err := s.query(ctx, `MATCH (n`+labelFilter(label)+`)
		WHERE n.id IS NOT NULL AND ($query = ''
		   OR toLower(n.id) CONTAINS toLower($query)
		   OR any(k IN keys(n) WHERE valueType(n[k]) = 'STRING' AND toLower(n[k]) CONTAINS toLower($query)))
		WITH n ORDER BY n.id LIMIT $limit`+returnNode,
		map[string]any{"query": query, "limit": limit})
	if err != nil {
		return nil, err
	}
	nodes := make([]Node, 0, len(records))
	for _, rec := range records {
		nodes = append(nodes, node(rec))
	}
	return nodes, nil
}

func (s *Neo4jGraphStore) Node(ctx context.Context, id string) (*NodeDetail, error) {
	rec, err := s.one(ctx, `MATCH (n {id: $id})`+returnNode, map[string]any{"id": id})
	if err != nil {
		return nil, err
	}
	detail := &NodeDetail{Node: node(rec), Neighbors: []Neighbor{}}

	records, err := s.query(ctx, `
		MATCH (n {id: $id})-[r]-(m)
		RETURN startNode(r).id AS source, endNode(r).id AS target, type(r) AS type,
		       m.id AS neighbor, labels(m) AS labels
		ORDER BY type, neighbor`, map[string]any{"id": id})
	if err != nil {
		return nil, err
	}
	for _, rec := range records {
		n := Neighbor{
			Link:       Link{Source: text(rec, "source"), Target: text(rec, "target"), Type: text(rec, "type")},
			Direction:  "in",
			NeighborID: text(rec, "neighbor"),
		}
		if n.Source == id {
			n.Direction = "out"
		}
		raw, _ := rec.Get("labels")
		n.NeighborLabels = strs(raw)
		detail.Neighbors = append(detail.Neighbors, n)
	}
	return detail, nil
}

func (s *Neo4jGraphStore) CreateNode(ctx context.Context, label, id string, props map[string]any) (*Node, error) {
	// One statement, so the id check and the write see the same graph.
	rec, err := s.one(ctx, `
		OPTIONAL MATCH (existing {id: $id})
		WITH count(existing) AS taken WHERE taken = 0
		CREATE (n`+labelFilter(label)+`)
		SET n = $props
		SET n.id = $id`+returnNode, map[string]any{"id": id, "props": props})
	if errors.Is(err, ErrNotFound) {
		return nil, ErrExists
	}
	if err != nil {
		return nil, err
	}
	n := node(rec)
	return &n, nil
}

func (s *Neo4jGraphStore) UpdateNode(ctx context.Context, id string, props map[string]any) (*Node, error) {
	rec, err := s.one(ctx, `MATCH (n {id: $id}) SET n += $props`+returnNode,
		map[string]any{"id": id, "props": props})
	if err != nil {
		return nil, err
	}
	n := node(rec)
	return &n, nil
}

func (s *Neo4jGraphStore) DeleteNode(ctx context.Context, id string) error {
	_, err := s.one(ctx, `MATCH (n {id: $id}) WITH n, n.id AS id DETACH DELETE n RETURN id`,
		map[string]any{"id": id})
	return err
}

func (s *Neo4jGraphStore) CreateRelationship(ctx context.Context, link Link) error {
	_, err := s.one(ctx, fmt.Sprintf(`
		MATCH (a {id: $source}), (b {id: $target})
		MERGE (a)-[:%s]->(b)
		RETURN a.id AS id`, link.Type), map[string]any{"source": link.Source, "target": link.Target})
	return err
}

func (s *Neo4jGraphStore) DeleteRelationship(ctx context.Context, link Link) error {
	_, err := s.one(ctx, fmt.Sprintf(`
		MATCH (a {id: $source})-[r:%s]->(b {id: $target})
		WITH r, a.id AS id DELETE r
		RETURN id`, link.Type), map[string]any{"source": link.Source, "target": link.Target})
	return err
}

func labelFilter(label string) string {
	if label == "" {
		return ""
	}
	return ":" + label
}

func node(rec *neo4j.Record) Node {
	n := Node{ID: text(rec, "id"), Props: map[string]any{}}
	raw, _ := rec.Get("labels")
	n.Labels = strs(raw)
	if v, ok := rec.Get("props"); ok {
		if props, ok := v.(map[string]any); ok {
			n.Props = props
		}
	}
	return n
}

func text(rec *neo4j.Record, key string) string {
	v, _ := rec.Get(key)
	s, _ := v.(string)
	return s
}

func strs(v any) []string {
	list, _ := v.([]any)
	out := make([]string, 0, len(list))
	for _, item := range list {
		if s, ok := item.(string); ok {
			out = append(out, s)
		}
	}
	return out
}
