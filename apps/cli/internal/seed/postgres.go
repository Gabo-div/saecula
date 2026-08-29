package seed

import (
	"context"
	"fmt"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresTextStore is the pgx-backed TextStore. The pool is injected —
// this type never opens its own connections.
type PostgresTextStore struct {
	pool *pgxpool.Pool
}

var _ TextStore = (*PostgresTextStore)(nil)

func NewPostgresTextStore(pool *pgxpool.Pool) *PostgresTextStore {
	return &PostgresTextStore{pool: pool}
}

// PostgresSaintStore is the pgx-backed SaintStore.
type PostgresSaintStore struct {
	pool *pgxpool.Pool
}

var _ SaintStore = (*PostgresSaintStore)(nil)

func NewPostgresSaintStore(pool *pgxpool.Pool) *PostgresSaintStore {
	return &PostgresSaintStore{pool: pool}
}

// Upsert writes all saint rows in one batch. Idempotent: re-running updates the
// row in place, preserving created_at.
func (s *PostgresSaintStore) Upsert(ctx context.Context, rows []SaintRow) error {
	if len(rows) == 0 {
		return nil
	}
	batch := &pgx.Batch{}
	for _, r := range rows {
		meta := r.Meta
		if meta == nil {
			meta = []byte(`{}`)
		}
		batch.Queue(`
			INSERT INTO saints (id, romcal_id, role, born, died, image_id, meta)
			VALUES ($1, $2, $3, $4, $5, $6, $7)
			ON CONFLICT (id) DO UPDATE SET
				romcal_id = EXCLUDED.romcal_id, role = EXCLUDED.role,
				born = EXCLUDED.born, died = EXCLUDED.died,
				image_id = EXCLUDED.image_id, meta = EXCLUDED.meta`,
			r.ID, r.RomcalID, r.Role, r.Born, r.Died, r.ImageID, meta)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	results := tx.SendBatch(ctx, batch)
	for i := 0; i < batch.Len(); i++ {
		if _, err := results.Exec(); err != nil {
			_ = results.Close()
			return fmt.Errorf("batch statement %d: %w", i, err)
		}
	}
	if err := results.Close(); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// Upsert writes all records in one transaction using a pgx batch.
// Idempotent: re-running the same document updates content in place.
func (s *PostgresTextStore) Upsert(ctx context.Context, records []TextRecord) error {
	if len(records) == 0 {
		return nil
	}

	batch := &pgx.Batch{}
	for _, rec := range records {
		batch.Queue(`
			INSERT INTO text_documents (entity_id, language_code, translation_id, raw_content, metadata)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (entity_id, language_code, translation_id)
			DO UPDATE SET raw_content = EXCLUDED.raw_content, metadata = EXCLUDED.metadata`,
			rec.EntityID, rec.LanguageCode, rec.TranslationID, rec.RawContent, rec.Metadata)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	results := tx.SendBatch(ctx, batch)
	for i := 0; i < batch.Len(); i++ {
		if _, err := results.Exec(); err != nil {
			_ = results.Close()
			return fmt.Errorf("batch statement %d: %w", i, err)
		}
	}
	if err := results.Close(); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
