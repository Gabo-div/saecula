package calendar

import (
	"context"
	"encoding/json"
	"fmt"
	"slices"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Own is a celebration that is not in the General Roman Calendar, or that weighs
// more here than there, such as the patron of a country.
type Own struct {
	Names map[string]string `json:"names"` // by language
	Rank  string            `json:"rank"`
	Color string            `json:"color"`
}

// OwnStore gives the celebrations of our own between two ISO dates, by date.
type OwnStore interface {
	OwnCelebrations(ctx context.Context, from, to string) (map[string]Own, error)
}

// UseOwn puts the celebrations of store in the calendar.
func (a *API) UseOwn(store OwnStore) { a.own = store }

// withOwn puts a celebration in the first place of a day. Only one is celebrated,
// so it displaces the one that was there; the optional ones stay.
func (a *API) withOwn(lang, date string, celebrations []Celebration, own Own) []Celebration {
	first := Celebration{
		ID:        "own_" + date,
		Name:      own.Names[lang],
		Rank:      own.Rank,
		RankName:  a.rankNames[lang][own.Rank],
		Colors:    []string{own.Color},
		Sanctoral: true,
	}
	if len(celebrations) == 0 {
		return []Celebration{first}
	}
	first.Season, first.SeasonName = celebrations[0].Season, celebrations[0].SeasonName
	return slices.Concat([]Celebration{first}, celebrations[1:])
}

type PostgresOwnStore struct {
	q *gen.Queries
}

var _ OwnStore = (*PostgresOwnStore)(nil)

func NewPostgresOwnStore(pool *pgxpool.Pool) *PostgresOwnStore {
	return &PostgresOwnStore{q: gen.New(pool)}
}

func (s *PostgresOwnStore) OwnCelebrations(ctx context.Context, from, to string) (map[string]Own, error) {
	first, err := time.Parse(time.DateOnly, from)
	if err != nil {
		return nil, err
	}
	last, err := time.Parse(time.DateOnly, to)
	if err != nil {
		return nil, err
	}
	rows, err := s.q.OwnCelebrations(ctx, gen.OwnCelebrationsParams{FirstDay: first, LastDay: last})
	if err != nil {
		return nil, err
	}
	days := make(map[string]Own, len(rows))
	for _, row := range rows {
		own := Own{Rank: row.Rank, Color: row.Color}
		if err := json.Unmarshal(row.Names, &own.Names); err != nil {
			return nil, fmt.Errorf("names of %s: %w", row.FeatureDate.Format(time.DateOnly), err)
		}
		days[row.FeatureDate.Format(time.DateOnly)] = own
	}
	return days, nil
}
