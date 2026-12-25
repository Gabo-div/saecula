package curation

import (
	"context"
	"encoding/json"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgtype"

	"saecula/back/internal/httpx"
	"saecula/db/gen"
)

// The edition of the texts we write ourselves.
const ownEdition = "saecula"

var (
	saintID    = regexp.MustCompile(`^SAINT\.[A-Z0-9_]{1,80}$`)
	saintRoles = []string{"saint", "father"}
)

type saintFields struct {
	RomcalID string `json:"romcal_id"`
	Role     string `json:"role"`
	Born     *int32 `json:"born"`
	Died     *int32 `json:"died"`
	ImageID  string `json:"image_id"`
	// Names are our own, by language. Without them the calendar names the saint.
	Names map[string]string `json:"names"`
}

type saint struct {
	saintFields
	ID       string `json:"id"`
	Name     string `json:"name"` // what the app shows in Spanish
	ImageURL string `json:"image_url"`
}

// GET /api/curation/saints
func (a *API) ListSaints(w http.ResponseWriter, r *http.Request) {
	rows, err := a.q.CuratedSaints(r.Context())
	if err != nil {
		fail(w, "list the saints", err)
		return
	}
	saints := make([]saint, len(rows))
	for i, row := range rows {
		s := saint{
			saintFields: saintFields{
				RomcalID: orEmpty(row.RomcalID), Role: row.Role, Born: year(row.Born), Died: year(row.Died),
				ImageID: orEmpty(row.ImageID),
			},
			ID: row.ID, ImageURL: a.imageURL(row.ImageVariants),
		}
		if err := json.Unmarshal(row.Names, &s.Names); err != nil {
			fail(w, "read the names of "+row.ID, err)
			return
		}
		s.Name = s.Names[panelLang]
		if s.Name == "" {
			s.Name, _ = a.Calendar.NameByID(panelLang, s.RomcalID)
		}
		if s.Name == "" {
			s.Name = row.ID
		}
		saints[i] = s
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"saints": saints})
}

// problem says what is wrong with a saint, or "".
func (a *API) problem(s *saintFields) string {
	names := map[string]string{}
	for _, lang := range languages {
		name := strings.TrimSpace(s.Names[lang])
		if utf8.RuneCountInString(name) > maxField {
			return "a name takes up to 300 characters"
		}
		if name != "" {
			names[lang] = name
		}
	}
	s.Names = names
	if s.RomcalID != "" {
		if _, ok := a.Calendar.NameByID(panelLang, s.RomcalID); !ok {
			return "unknown romcal_id"
		}
	} else if len(names) < len(languages) {
		return "a saint who is not in the calendar needs a name in every language"
	}
	if !slices.Contains(saintRoles, s.Role) {
		return "role must be saint or father"
	}
	if s.Born != nil && s.Died != nil && *s.Died < *s.Born {
		return "died is before born"
	}
	return ""
}

// POST /api/curation/saints
func (a *API) AddSaint(w http.ResponseWriter, r *http.Request) {
	var req struct {
		ID string `json:"id"`
		saintFields
	}
	if !decode(w, r, &req) {
		return
	}
	if !saintID.MatchString(req.ID) {
		httpx.WriteError(w, http.StatusBadRequest, "id must look like SAINT.FAUSTINA_KOWALSKA")
		return
	}
	a.saveSaint(w, r, req.ID, req.saintFields, http.StatusCreated, func(ctx context.Context, q *gen.Queries) error {
		s := req.saintFields
		err := q.AddSaint(ctx, gen.AddSaintParams{
			ID: req.ID, RomcalID: orNil(s.RomcalID), Role: s.Role, Born: number(s.Born), Died: number(s.Died), ImageID: orNil(s.ImageID),
		})
		if violates(err, uniqueViolation) {
			return errExists
		}
		return err
	})
}

// PUT /api/curation/saints/{id}
func (a *API) UpdateSaint(w http.ResponseWriter, r *http.Request) {
	var s saintFields
	if !decode(w, r, &s) {
		return
	}
	id := chi.URLParam(r, "id")
	a.saveSaint(w, r, id, s, http.StatusNoContent, func(ctx context.Context, q *gen.Queries) error {
		n, err := q.UpdateSaint(ctx, gen.UpdateSaintParams{
			ID: id, RomcalID: orNil(s.RomcalID), Role: s.Role, Born: number(s.Born), Died: number(s.Died), ImageID: orNil(s.ImageID),
		})
		if err == nil && n == 0 {
			return errNotFound
		}
		return err
	})
}

// saveSaint writes the saint and its names together.
func (a *API) saveSaint(w http.ResponseWriter, r *http.Request, id string, s saintFields, done int, write func(context.Context, *gen.Queries) error) {
	if problem := a.problem(&s); problem != "" {
		httpx.WriteError(w, http.StatusBadRequest, problem)
		return
	}
	ctx := r.Context()
	err := func() error {
		tx, err := a.Pool.Begin(ctx)
		if err != nil {
			return err
		}
		defer func() { _ = tx.Rollback(ctx) }()
		q := a.q.WithTx(tx)
		if err := write(ctx, q); err != nil {
			return err
		}
		for _, lang := range languages {
			if name, ok := s.Names[lang]; ok {
				err = q.AdminUpsertText(ctx, gen.AdminUpsertTextParams{
					EntityID: id, LanguageCode: lang, TranslationID: ownEdition, RawContent: name, Metadata: []byte(`{}`),
				})
			} else {
				_, err = q.AdminDeleteText(ctx, gen.AdminDeleteTextParams{EntityID: id, LanguageCode: lang, TranslationID: ownEdition})
			}
			if err != nil {
				return err
			}
		}
		return tx.Commit(ctx)
	}()
	if err != nil {
		fail(w, "save the saint", err)
		return
	}
	w.WriteHeader(done)
}

func year(n pgtype.Int4) *int32 {
	if !n.Valid {
		return nil
	}
	return &n.Int32
}

func number(n *int32) pgtype.Int4 {
	if n == nil {
		return pgtype.Int4{}
	}
	return pgtype.Int4{Int32: *n, Valid: true}
}
