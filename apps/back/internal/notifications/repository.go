package notifications

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Repository persists which devices (Expo push tokens) belong to a user.
type Repository interface {
	RegisterToken(ctx context.Context, userID, token, platform string) error
	UnregisterToken(ctx context.Context, userID, token string) error
}

type PostgresRepository struct {
	q *gen.Queries
}

var _ Repository = (*PostgresRepository)(nil)

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{q: gen.New(pool)}
}

func (r *PostgresRepository) RegisterToken(ctx context.Context, userID, token, platform string) error {
	return r.q.RegisterDeviceToken(ctx, gen.RegisterDeviceTokenParams{
		UserID: userID, Token: token, Platform: platform,
	})
}

func (r *PostgresRepository) UnregisterToken(ctx context.Context, userID, token string) error {
	return r.q.UnregisterDeviceToken(ctx, gen.UnregisterDeviceTokenParams{UserID: userID, Token: token})
}
