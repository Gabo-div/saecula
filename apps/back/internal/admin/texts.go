package admin

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/db/gen"
)

// Text is one localized edition of an entity's content.
type Text struct {
	LanguageCode  string          `json:"language_code"`
	TranslationID string          `json:"translation_id"`
	RawContent    string          `json:"raw_content"`
	Metadata      json.RawMessage `json:"metadata,omitempty"`
}

// TextStore edits the localized translation store.
type TextStore interface {
	// Search returns the ids of entities matching query by id or by content.
	Search(ctx context.Context, query string, limit int) ([]string, error)
	ForEntity(ctx context.Context, entityID string) ([]Text, error)
	Upsert(ctx context.Context, entityID string, t Text) error
	// Delete returns ErrNotFound when the entity has no such edition.
	Delete(ctx context.Context, entityID, lang, translationID string) error
}

type PostgresTextStore struct {
	q *gen.Queries
}

var _ TextStore = (*PostgresTextStore)(nil)

func NewPostgresTextStore(pool *pgxpool.Pool) *PostgresTextStore {
	return &PostgresTextStore{q: gen.New(pool)}
}

func (s *PostgresTextStore) Search(ctx context.Context, query string, limit int) ([]string, error) {
	ids, err := s.q.AdminSearchEntities(ctx, gen.AdminSearchEntitiesParams{Query: query, Lim: int32(limit)})
	if err != nil {
		return nil, err
	}
	if ids == nil {
		ids = []string{}
	}
	return ids, nil
}

func (s *PostgresTextStore) ForEntity(ctx context.Context, entityID string) ([]Text, error) {
	rows, err := s.q.AdminTextsForEntity(ctx, entityID)
	if err != nil {
		return nil, err
	}
	texts := make([]Text, 0, len(rows))
	for _, r := range rows {
		texts = append(texts, Text{
			LanguageCode:  r.LanguageCode,
			TranslationID: r.TranslationID,
			RawContent:    r.RawContent,
			Metadata:      r.Metadata,
		})
	}
	return texts, nil
}

func (s *PostgresTextStore) Upsert(ctx context.Context, entityID string, t Text) error {
	return s.q.AdminUpsertText(ctx, gen.AdminUpsertTextParams{
		EntityID:      entityID,
		LanguageCode:  t.LanguageCode,
		TranslationID: t.TranslationID,
		RawContent:    t.RawContent,
		Metadata:      t.Metadata,
	})
}

func (s *PostgresTextStore) Delete(ctx context.Context, entityID, lang, translationID string) error {
	rows, err := s.q.AdminDeleteText(ctx, gen.AdminDeleteTextParams{
		EntityID: entityID, LanguageCode: lang, TranslationID: translationID,
	})
	if err != nil {
		return err
	}
	if rows == 0 {
		return ErrNotFound
	}
	return nil
}
