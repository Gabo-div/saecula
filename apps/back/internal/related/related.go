// Package related serves a generic "what is connected to this?" query over the
// concept graph, for any entity id (verse, catechism paragraph, saint, …). One
// endpoint the whole app reuses: the catechism reader (a paragraph's cited
// saints/works), the verse selection sheet (a verse's citing paragraphs and
// reading days), saint "cited by", and so on — with an optional kind filter.
package related

import (
	"context"
	"fmt"
	"net/http"
	"sort"
	"strconv"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"saecula/back/internal/httpx"
	"saecula/back/internal/saints"
	"saecula/canon"
)

const maxIDs = 200

// Neighbor is one related entity.
type Neighbor struct {
	ID       string `json:"id"`
	Kind     string `json:"kind"`     // Saint | Work | Verse | CatechismParagraph | LiturgicalDay
	Relation string `json:"relation"` // CITES | WROTE | READS_* | FOLLOWS
	Outgoing bool   `json:"outgoing"` // true = source → neighbor
	Label    string `json:"label"`
	ImageURL string `json:"image_url,omitempty"`
}

// Labeler resolves saint names/portraits and work titles. Implemented by the
// saints repository, so name/title resolution lives in one place.
type Labeler interface {
	SaintsByIDs(ctx context.Context, ids []string, lang string) (map[string]saints.ListItem, error)
	Titles(ctx context.Context, ids []string, lang string) (map[string]string, error)
	// VersePlaces gives the chapter and number that the Bible of a language prints
	// for each verse.
	VersePlaces(ctx context.Context, ids []string, lang string) (map[string][2]int, error)
}

// Service is the shared graph-relations logic, used by both the HTTP API and
// the MCP graph_related tool so there is one traversal + labeling path.
type Service struct {
	driver neo4j.DriverWithContext
	labels Labeler
}

func NewService(driver neo4j.DriverWithContext, labels Labeler) *Service {
	return &Service{driver: driver, labels: labels}
}

type API struct {
	svc *Service
}

func NewAPI(svc *Service) *API { return &API{svc: svc} }

func (a *API) Pattern() string { return "/related" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/", a.Related)
	return r
}

func (a *API) Related(w http.ResponseWriter, r *http.Request) {
	ids := parseIDs(r.URL.Query().Get("ids"))
	kinds := parseKinds(r.URL.Query().Get("kinds"))
	byID, err := a.svc.Neighbors(r.Context(), ids, kinds, httpx.Lang(r))
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load related")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, byID)
}

// Neighbors returns, per requested id, its graph neighbors — resolved labels,
// optional kind filter. The one place the traversal + labeling lives.
func (s *Service) Neighbors(ctx context.Context, ids []string, kinds map[string]bool, lang string) (map[string][]Neighbor, error) {
	out := map[string][]Neighbor{}
	if len(ids) == 0 {
		return out, nil
	}

	// The id index is per label, so naming the label is the difference between a
	// lookup and reading every node once per id.
	byLabel := map[string][]string{}
	for _, id := range ids {
		byLabel[nodeLabel(id)] = append(byLabel[nodeLabel(id)], id)
	}
	var records []*neo4j.Record
	for label, ids := range byLabel {
		if label != "" {
			label = ":" + label
		}
		res, err := neo4j.ExecuteQuery(ctx, s.driver, `
			UNWIND $ids AS sid
			MATCH (n`+label+` {id: sid})-[rel]-(m)
			RETURN sid AS source, type(rel) AS relation,
			       startNode(rel).id = sid AS outgoing,
			       m.id AS mid, labels(m)[0] AS kind, properties(m) AS props`,
			map[string]any{"ids": ids},
			neo4j.EagerResultTransformer,
			neo4j.ExecuteQueryWithReadersRouting(),
		)
		if err != nil {
			return nil, err
		}
		records = append(records, res.Records...)
	}

	type raw struct {
		source, relation, id, kind string
		outgoing                   bool
		props                      map[string]any
	}
	var rows []raw
	saintIDs := map[string]bool{}
	workIDs := map[string]bool{}
	verseIDs := map[string]bool{}
	for _, rec := range records {
		var x raw
		x.source, _ = str(rec, "source")
		x.relation, _ = str(rec, "relation")
		x.id, _ = str(rec, "mid")
		x.kind, _ = str(rec, "kind")
		if v, ok := rec.Get("outgoing"); ok {
			x.outgoing, _ = v.(bool)
		}
		if v, ok := rec.Get("props"); ok {
			x.props, _ = v.(map[string]any)
		}
		if x.id == "" || (len(kinds) > 0 && !kinds[x.kind]) {
			continue
		}
		switch x.kind {
		case "Saint":
			saintIDs[x.id] = true
		case "Work":
			workIDs[x.id] = true
		case "Verse":
			verseIDs[x.id] = true
		}
		rows = append(rows, x)
	}

	saintByID, err := s.labels.SaintsByIDs(ctx, keys(saintIDs), lang)
	if err != nil {
		return nil, err
	}
	workTitles, err := s.labels.Titles(ctx, keys(workIDs), lang)
	if err != nil {
		return nil, err
	}
	places, err := s.labels.VersePlaces(ctx, keys(verseIDs), lang)
	if err != nil {
		return nil, err
	}

	for _, x := range rows {
		n := Neighbor{ID: x.id, Kind: x.kind, Relation: x.relation, Outgoing: x.outgoing}
		switch x.kind {
		case "Saint":
			if si, ok := saintByID[x.id]; ok {
				n.Label = si.Name
				n.ImageURL = si.ImageURL
			}
		case "Work":
			n.Label = workTitles[x.id]
		case "Verse":
			if p, ok := places[x.id]; ok {
				x.props["chapter"], x.props["number"] = p[0], p[1]
			}
			n.Label = label(x.kind, x.id, x.props)
		default:
			n.Label = label(x.kind, x.id, x.props)
		}
		if n.Label == "" {
			n.Label = x.id
		}
		out[x.source] = append(out[x.source], n)
	}

	for _, ns := range out {
		sort.SliceStable(ns, func(i, j int) bool {
			if ns[i].Kind != ns[j].Kind {
				return ns[i].Kind < ns[j].Kind
			}
			return ns[i].Label < ns[j].Label
		})
	}
	return out, nil
}

// nodeLabel tells a node's label from its id, or "" when the id does not say.
func nodeLabel(id string) string {
	if _, _, _, ok := canon.ParseVerseID(id); ok {
		return "Verse"
	}
	prefix, _, _ := strings.Cut(id, ".")
	return map[string]string{
		"CCC": "CatechismParagraph", "SAINT": "Saint", "WORK": "Work", "LITDAY": "LiturgicalDay",
	}[prefix]
}

// label builds a display label from a node's own properties, for kinds whose
// name isn't stored elsewhere.
func label(kind, id string, props map[string]any) string {
	switch kind {
	case "Verse":
		book, _ := props["book"].(string)
		ch := asInt(props["chapter"])
		v := asInt(props["number"])
		if book != "" && ch > 0 {
			return fmt.Sprintf("%s %d:%d", book, ch, v)
		}
	case "CatechismParagraph":
		if n := asInt(props["official_number"]); n > 0 {
			return fmt.Sprintf("CCC %d", n)
		}
		return strings.Replace(id, "CCC.", "CCC ", 1)
	case "LiturgicalDay":
		if title, ok := props["title"].(string); ok && title != "" {
			return title
		}
		if date, ok := props["date"].(string); ok {
			return date
		}
	}
	return ""
}

func parseIDs(csv string) []string {
	seen := map[string]bool{}
	var ids []string
	for _, part := range strings.Split(csv, ",") {
		p := strings.TrimSpace(part)
		if p == "" || seen[p] {
			continue
		}
		seen[p] = true
		ids = append(ids, p)
		if len(ids) >= maxIDs {
			break
		}
	}
	return ids
}

func parseKinds(csv string) map[string]bool {
	kinds := map[string]bool{}
	for _, part := range strings.Split(csv, ",") {
		if p := strings.TrimSpace(part); p != "" {
			kinds[p] = true
		}
	}
	return kinds
}

func str(rec *neo4j.Record, key string) (string, bool) {
	if v, ok := rec.Get(key); ok {
		s, ok := v.(string)
		return s, ok
	}
	return "", false
}

func asInt(v any) int {
	switch n := v.(type) {
	case int64:
		return int(n)
	case int:
		return n
	case float64:
		return int(n)
	}
	if s, ok := v.(string); ok {
		if n, err := strconv.Atoi(s); err == nil {
			return n
		}
	}
	return 0
}

func keys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}
