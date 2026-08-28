package saints

import (
	"context"
	"encoding/json"
	"errors"
	"sort"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/neo4j/neo4j-go-driver/v5/neo4j"

	"saecula/db/gen"
)

// NameResolver maps a romcal calendar day id to its localized name. The
// calendar module implements it; saints stays decoupled from calendar data.
type NameResolver interface {
	NameByID(lang, id string) (string, bool)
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

// name resolves the display name: the authored name when present (saints romcal
// doesn't cover), otherwise the romcal name for the day, else the raw id.
func (r *PostgresRepository) name(id string, romcalID, authored *string, lang string) string {
	if authored != nil && *authored != "" {
		return *authored
	}
	if romcalID != nil && *romcalID != "" {
		if n, ok := r.names.NameByID(lang, *romcalID); ok {
			return n
		}
	}
	return id
}

func (r *PostgresRepository) List(ctx context.Context, lang string) ([]ListItem, error) {
	rows, err := r.q.ListSaints(ctx, lang)
	if err != nil {
		return nil, err
	}
	out := make([]ListItem, 0, len(rows))
	for _, row := range rows {
		out = append(out, ListItem{
			ID:       row.ID,
			Name:     r.name(row.ID, row.RomcalID, row.AuthoredName, lang),
			Role:     row.Role,
			ImageURL: r.imageURL(row.ImageVariants, "600"),
		})
	}
	return out, nil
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

	d := &Detail{
		ID:       row.ID,
		Name:     r.name(row.ID, row.RomcalID, row.AuthoredName, lang),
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
