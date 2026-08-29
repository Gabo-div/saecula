package saints

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"sort"
	"strconv"
	"strings"
	"unicode"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"
	"golang.org/x/text/unicode/norm"

	"saecula/db/gen"
)

// NameResolver maps a romcal calendar day id to its localized name and feast
// month. The calendar module implements it; saints stays decoupled from
// calendar data.
type NameResolver interface {
	NameByID(lang, id string) (string, bool)
	FeastMonthByID(id string) (int, bool)
}

type PostgresRepository struct {
	q         *gen.Queries
	driver    neo4j.DriverWithContext
	imageBase string
	names     NameResolver
}

var _ Repository = (*PostgresRepository)(nil)

func NewPostgresRepository(pool *pgxpool.Pool, driver neo4j.DriverWithContext, imageBase string, names NameResolver) *PostgresRepository {
	return &PostgresRepository{q: gen.New(pool), driver: driver, imageBase: imageBase, names: names}
}

// imageURL prepends the public base to the requested width's relative key,
// falling back to the smaller variant. Empty when the saint has no portrait.
func (r *PostgresRepository) imageURL(raw []byte, width string) string {
	if len(raw) == 0 {
		return ""
	}
	var variants map[string]string
	if err := json.Unmarshal(raw, &variants); err != nil {
		return ""
	}
	key := variants[width]
	if key == "" {
		key = variants["600"]
	}
	if key == "" {
		key = variants["1200"]
	}
	if key == "" {
		return ""
	}
	return r.imageBase + "/" + key
}

// nameAndTitle resolves the display name and splits off the office/rank that
// follows the first comma ("San Agustín de Hipona, obispo y doctor de la
// Iglesia" → name + "obispo y doctor de la Iglesia"). An authored name wins
// over romcal — used both for saints romcal doesn't cover and for the two who
// share a combined feast (Basil, Gregory Nazianzen), so each gets its own
// entry instead of the shared feast name.
func (r *PostgresRepository) nameAndTitle(id string, romcalID, authored *string, lang string) (string, string) {
	raw := ""
	if authored != nil && *authored != "" {
		raw = *authored
	} else if romcalID != nil && *romcalID != "" {
		if n, ok := r.names.NameByID(lang, *romcalID); ok {
			raw = n
		}
	}
	if raw == "" {
		return id, ""
	}
	if i := strings.Index(raw, ", "); i >= 0 {
		return raw[:i], raw[i+2:]
	}
	return raw, ""
}

// List resolves the whole curated catalog (names come from romcal / authored
// text, not a single column), then filters, sorts, and paginates in memory —
// the set is small and fixed, so a page is served without a per-name SQL search.
func (r *PostgresRepository) List(ctx context.Context, p ListParams) ([]ListItem, int, error) {
	rows, err := r.q.ListSaints(ctx, p.Lang)
	if err != nil {
		return nil, 0, err
	}
	all := make([]ListItem, 0, len(rows))
	for _, row := range rows {
		name, title := r.nameAndTitle(row.ID, row.RomcalID, row.AuthoredName, p.Lang)
		month := 0
		if row.RomcalID != nil {
			if m, ok := r.names.FeastMonthByID(*row.RomcalID); ok {
				month = m
			}
		}
		all = append(all, ListItem{
			ID:         row.ID,
			Name:       name,
			Title:      title,
			Role:       row.Role,
			FeastMonth: month,
			ImageURL:   r.imageURL(row.ImageVariants, "600"),
		})
	}

	page, total := selectPage(all, p)
	return page, total, nil
}

// selectPage is the pure filter → sort → paginate step over the resolved
// catalog (no I/O), so the index's real logic is unit-testable.
func selectPage(all []ListItem, p ListParams) ([]ListItem, int) {
	// Filter: a search spans the whole catalog; otherwise the month narrows it.
	filtered := make([]ListItem, 0, len(all))
	q := fold(p.Query)
	for _, it := range all {
		if q != "" {
			if strings.Contains(fold(it.Name), q) {
				filtered = append(filtered, it)
			}
			continue
		}
		if p.Month == 0 || it.FeastMonth == p.Month {
			filtered = append(filtered, it)
		}
	}

	// Sort: calendar order when asked, else alphabetical. Non-romcal saints
	// (month 0) sort after the twelve months.
	sort.SliceStable(filtered, func(i, j int) bool {
		if p.Sort == "feast" {
			mi, mj := monthKey(filtered[i].FeastMonth), monthKey(filtered[j].FeastMonth)
			if mi != mj {
				return mi < mj
			}
		}
		return fold(filtered[i].Name) < fold(filtered[j].Name)
	})

	total := len(filtered)
	lo := p.Offset
	if lo > total {
		lo = total
	}
	hi := lo + p.Limit
	if hi > total {
		hi = total
	}
	return filtered[lo:hi], total
}

// monthKey sorts months 1-12 in order and pushes the feast-less saints (0) last.
func monthKey(m int) int {
	if m == 0 {
		return 13
	}
	return m
}

// fold lowercases and strips accents so "agustin" matches "Agustín".
func fold(s string) string {
	var b strings.Builder
	for _, ru := range norm.NFD.String(strings.ToLower(s)) {
		if unicode.Is(unicode.Mn, ru) {
			continue
		}
		b.WriteRune(ru)
	}
	return b.String()
}

// RomcalIDs lists the distinct romcal day ids that have a saint profile.
func (r *PostgresRepository) RomcalIDs(ctx context.Context) ([]string, error) {
	rows, err := r.q.SaintRomcalIDs(ctx)
	if err != nil {
		return nil, err
	}
	out := make([]string, 0, len(rows))
	for _, p := range rows {
		if p != nil {
			out = append(out, *p)
		}
	}
	return out, nil
}

// CitationsFor returns, per catechism paragraph number, the saints and works it
// cites — resolved to names/titles/images. One graph query for the whole page,
// then a batch resolve of the distinct saints and work titles.
func (r *PostgresRepository) CitationsFor(ctx context.Context, cccNums []int, lang string) (map[int]Citations, error) {
	out := map[int]Citations{}
	if len(cccNums) == 0 {
		return out, nil
	}
	ids := make([]string, len(cccNums))
	for i, n := range cccNums {
		ids[i] = fmt.Sprintf("CCC.%d", n)
	}

	const cypher = `
		UNWIND $ids AS cid
		MATCH (p:CatechismParagraph {id: cid})-[:CITES]->(x)
		WHERE x:Saint OR x:Work
		RETURN p.id AS pid, x.id AS xid, labels(x)[0] AS kind`
	res, err := neo4j.ExecuteQuery(ctx, r.driver, cypher,
		map[string]any{"ids": ids},
		neo4j.EagerResultTransformer,
		neo4j.ExecuteQueryWithReadersRouting(),
	)
	if err != nil {
		return nil, err
	}

	saintIDsByPara := map[int][]string{}
	workIDsByPara := map[int][]string{}
	saintIDSet := map[string]bool{}
	workIDSet := map[string]bool{}
	for _, rec := range res.Records {
		pid, _ := rec.Get("pid")
		xid, _ := rec.Get("xid")
		kind, _ := rec.Get("kind")
		ps, _ := pid.(string)
		xs, _ := xid.(string)
		ks, _ := kind.(string)
		n, err := strconv.Atoi(strings.TrimPrefix(ps, "CCC."))
		if err != nil || xs == "" {
			continue
		}
		switch ks {
		case "Saint":
			saintIDsByPara[n] = append(saintIDsByPara[n], xs)
			saintIDSet[xs] = true
		case "Work":
			workIDsByPara[n] = append(workIDsByPara[n], xs)
			workIDSet[xs] = true
		}
	}

	saintByID, err := r.resolveSaints(ctx, keys(saintIDSet), lang)
	if err != nil {
		return nil, err
	}
	titleByID, err := r.titles(ctx, keys(workIDSet), lang)
	if err != nil {
		return nil, err
	}

	for _, n := range cccNums {
		var c Citations
		for _, id := range saintIDsByPara[n] {
			if s, ok := saintByID[id]; ok {
				c.Saints = append(c.Saints, s)
			}
		}
		for _, id := range workIDsByPara[n] {
			title := titleByID[id]
			if title == "" {
				title = id
			}
			c.Works = append(c.Works, Work{ID: id, Title: title})
		}
		sort.Slice(c.Saints, func(i, j int) bool { return fold(c.Saints[i].Name) < fold(c.Saints[j].Name) })
		sort.Slice(c.Works, func(i, j int) bool { return fold(c.Works[i].Title) < fold(c.Works[j].Title) })
		if len(c.Saints) > 0 || len(c.Works) > 0 {
			out[n] = c
		}
	}
	return out, nil
}

// resolveSaints resolves a set of saint ids to compact list items (id, name, image).
func (r *PostgresRepository) resolveSaints(ctx context.Context, ids []string, lang string) (map[string]ListItem, error) {
	byID := map[string]ListItem{}
	if len(ids) == 0 {
		return byID, nil
	}
	rows, err := r.q.SaintsByIDs(ctx, gen.SaintsByIDsParams{Ids: ids, Lang: lang})
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		name, _ := r.nameAndTitle(row.ID, row.RomcalID, row.AuthoredName, lang)
		byID[row.ID] = ListItem{ID: row.ID, Name: name, Role: row.Role, ImageURL: r.imageURL(row.ImageVariants, "600")}
	}
	return byID, nil
}

// titles resolves authored localized titles for a set of entity ids.
func (r *PostgresRepository) titles(ctx context.Context, ids []string, lang string) (map[string]string, error) {
	byID := map[string]string{}
	if len(ids) == 0 {
		return byID, nil
	}
	rows, err := r.q.TextTitles(ctx, gen.TextTitlesParams{Ids: ids, Lang: lang})
	if err != nil {
		return nil, err
	}
	for _, row := range rows {
		byID[row.EntityID] = row.RawContent
	}
	return byID, nil
}

func keys(m map[string]bool) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	return out
}

func (r *PostgresRepository) Get(ctx context.Context, key, lang string) (*Detail, error) {
	row, err := r.q.SaintByKey(ctx, gen.SaintByKeyParams{Key: key, Lang: lang})
	if errors.Is(err, pgx.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}

	works, err := r.works(ctx, row.ID, lang)
	if err != nil {
		return nil, err
	}

	name, title := r.nameAndTitle(row.ID, row.RomcalID, row.AuthoredName, lang)
	d := &Detail{
		ID:       row.ID,
		Name:     name,
		Title:    title,
		Role:     row.Role,
		ImageURL: r.imageURL(row.ImageVariants, "1200"),
		Works:    works,
	}
	if row.RomcalID != nil {
		d.RomcalID = *row.RomcalID
	}
	if row.Born.Valid {
		d.Born = &row.Born.Int32
	}
	if row.Died.Valid {
		d.Died = &row.Died.Int32
	}
	return d, nil
}

// works reads the saint's WROTE edges from the graph, then resolves each work's
// localized title from the authored text store. Works without a title fall back
// to their id so nothing silently disappears.
func (r *PostgresRepository) works(ctx context.Context, saintID, lang string) ([]Work, error) {
	const cypher = `MATCH (:Saint {id: $id})-[:WROTE]->(w:Work) RETURN w.id AS id`
	result, err := neo4j.ExecuteQuery(ctx, r.driver, cypher,
		map[string]any{"id": saintID},
		neo4j.EagerResultTransformer,
		neo4j.ExecuteQueryWithReadersRouting(),
	)
	if err != nil {
		return nil, err
	}

	var ids []string
	for _, rec := range result.Records {
		if v, ok := rec.Get("id"); ok {
			if id, ok := v.(string); ok && id != "" {
				ids = append(ids, id)
			}
		}
	}
	if len(ids) == 0 {
		return []Work{}, nil
	}

	titleRows, err := r.q.TextTitles(ctx, gen.TextTitlesParams{Ids: ids, Lang: lang})
	if err != nil {
		return nil, err
	}
	titles := make(map[string]string, len(titleRows))
	for _, t := range titleRows {
		titles[t.EntityID] = t.RawContent
	}

	works := make([]Work, 0, len(ids))
	for _, id := range ids {
		title := titles[id]
		if title == "" {
			title = id
		}
		works = append(works, Work{ID: id, Title: title})
	}
	sort.Slice(works, func(i, j int) bool { return works[i].Title < works[j].Title })
	return works, nil
}
