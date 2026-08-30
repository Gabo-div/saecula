package preferences

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Repository persists a user's raw key/value preference rows.
type Repository interface {
	GetAll(ctx context.Context, userID string) (map[string]string, error)
	UpsertMany(ctx context.Context, userID string, kv map[string]string) error
	DeleteKeys(ctx context.Context, userID string, keys []string) error
}

type PostgresRepository struct {
	q *gen.Queries
}

var _ Repository = (*PostgresRepository)(nil)

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{q: gen.New(pool)}
}

func (r *PostgresRepository) GetAll(ctx context.Context, userID string) (map[string]string, error) {
	rows, err := r.q.GetPreferences(ctx, userID)
	if err != nil {
		return nil, err
	}
	out := make(map[string]string, len(rows))
	for _, row := range rows {
		out[row.Key] = row.Value
	}
	return out, nil
}

// UpsertMany writes each key/value one at a time. The set is always small
// (six keys today, one per notification-type field) so a loop over
// individual statements is simpler than a batch and fast enough.
func (r *PostgresRepository) UpsertMany(ctx context.Context, userID string, kv map[string]string) error {
	for k, v := range kv {
		if err := r.q.UpsertPreference(ctx, gen.UpsertPreferenceParams{UserID: userID, Key: k, Value: v}); err != nil {
			return err
		}
	}
	return nil
}

func (r *PostgresRepository) DeleteKeys(ctx context.Context, userID string, keys []string) error {
	for _, k := range keys {
		if err := r.q.DeletePreference(ctx, gen.DeletePreferenceParams{UserID: userID, Key: k}); err != nil {
			return err
		}
	}
	return nil
}
