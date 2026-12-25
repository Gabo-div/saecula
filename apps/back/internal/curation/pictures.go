package curation

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"regexp"
	"slices"
	"strings"
	"unicode"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"golang.org/x/text/unicode/norm"

	"saecula/back/internal/httpx"
	"saecula/db/gen"
	"saecula/images"
)

const (
	// The narrowest copy the app uses, and the one of the first screen.
	minWidth   = 600
	coverWidth = 1200
	// A small file can ask for gigabytes once its pixels are in memory.
	maxPixels = 60_000_000
	// What is kept in memory of an upload; the rest waits on disk.
	formMemory = 8 << 20
)

type pictureFields struct {
	Title        string `json:"title"`
	Artist       string `json:"artist"`
	SourceURL    string `json:"source_url"`
	License      string `json:"license"`
	LicenseURL   string `json:"license_url"`
	Attribution  string `json:"attribution"`
	IsBackground bool   `json:"is_background"`
}

type picture struct {
	pictureFields
	ID  string `json:"id"`
	URL string `json:"url"`
	// Where it is used.
	Days     int      `json:"days"`
	LastDay  string   `json:"last_day"`
	SaintIDs []string `json:"saint_ids"`
}

// problem says what is wrong with the credits, or "".
func (p *pictureFields) problem() string {
	p.Artist = strings.TrimSpace(p.Artist)
	switch {
	case !filled(&p.Title), !filled(&p.License), !filled(&p.Attribution):
		return "title, license and attribution are required, up to 300 characters"
	case len(p.Artist) > maxField:
		return "artist is too long"
	case !optionalLink(&p.SourceURL), !optionalLink(&p.LicenseURL):
		return "the links must start with https://"
	}
	return ""
}

// GET /api/curation/pictures
func (a *API) ListPictures(w http.ResponseWriter, r *http.Request) {
	rows, err := a.q.ListPictures(r.Context())
	if err != nil {
		fail(w, "list the pictures", err)
		return
	}
	pictures := make([]picture, len(rows))
	for i, row := range rows {
		pictures[i] = picture{
			pictureFields: pictureFields{
				Title: row.Title, Artist: orEmpty(row.Artist), SourceURL: orEmpty(row.SourceUrl),
				License: row.License, LicenseURL: orEmpty(row.LicenseUrl), Attribution: row.Attribution,
				IsBackground: row.IsBackground,
			},
			ID: row.ID, URL: a.imageURL(row.Variants),
			Days: int(row.Days), LastDay: row.LastDay, SaintIDs: row.SaintIds,
		}
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"pictures": pictures})
}

// POST /api/curation/pictures (multipart: file and the fields of the picture)
func (a *API) AddPicture(w http.ResponseWriter, r *http.Request) {
	if a.Bucket == nil {
		httpx.WriteError(w, http.StatusServiceUnavailable, "uploads need the R2 settings")
		return
	}
	if err := r.ParseMultipartForm(formMemory); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "send a picture of up to 20 MB")
		return
	}
	defer func() { _ = r.MultipartForm.RemoveAll() }()
	fields := pictureFields{
		Title: r.FormValue("title"), Artist: r.FormValue("artist"), SourceURL: r.FormValue("source_url"),
		License: r.FormValue("license"), LicenseURL: r.FormValue("license_url"), Attribution: r.FormValue("attribution"),
		IsBackground: r.FormValue("is_background") == "true",
	}
	if problem := fields.problem(); problem != "" {
		httpx.WriteError(w, http.StatusBadRequest, problem)
		return
	}
	file, _, err := r.FormFile("file")
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "file is required")
		return
	}
	defer func() { _ = file.Close() }()
	original, err := io.ReadAll(file)
	if err != nil {
		fail(w, "read the picture", err)
		return
	}
	width, height, err := images.Size(original)
	switch {
	case err != nil:
		httpx.WriteError(w, http.StatusBadRequest, "the file is not a picture we can read")
		return
	case width*height > maxPixels:
		httpx.WriteError(w, http.StatusBadRequest, "the picture has more than 60 megapixels")
		return
	case width < minWidth || (fields.IsBackground && width < coverWidth):
		httpx.WriteError(w, http.StatusBadRequest, "the picture must be 600 pixels wide, 1200 to be a cover")
		return
	}

	id := newPictureID(fields.Title)
	variants, err := a.Bucket.Publish(r.Context(), "daily", id, original)
	if err != nil {
		fail(w, "publish the picture", err)
		return
	}
	raw, err := json.Marshal(variants)
	if err == nil {
		err = a.q.AddPicture(r.Context(), gen.AddPictureParams{
			ID: id, Title: fields.Title, Artist: orNil(fields.Artist), SourceUrl: orNil(fields.SourceURL),
			License: fields.License, LicenseUrl: orNil(fields.LicenseURL), Attribution: fields.Attribution,
			Variants: raw, IsBackground: fields.IsBackground,
		})
	}
	if err != nil {
		fail(w, "save the picture", err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, picture{pictureFields: fields, ID: id, URL: a.imageURL(raw), SaintIDs: []string{}})
}

// PUT /api/curation/pictures/{id}
func (a *API) UpdatePicture(w http.ResponseWriter, r *http.Request) {
	var fields pictureFields
	if !decode(w, r, &fields) {
		return
	}
	if problem := fields.problem(); problem != "" {
		httpx.WriteError(w, http.StatusBadRequest, problem)
		return
	}
	n, err := a.q.UpdatePicture(r.Context(), gen.UpdatePictureParams{
		ID: chi.URLParam(r, "id"), Title: fields.Title, Artist: orNil(fields.Artist), SourceUrl: orNil(fields.SourceURL),
		License: fields.License, LicenseUrl: orNil(fields.LicenseURL), Attribution: fields.Attribution,
		IsBackground: fields.IsBackground,
	})
	if err == nil && n == 0 {
		err = errNotFound
	}
	if err != nil {
		fail(w, "save the picture", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/curation/pictures/{id}
func (a *API) DeletePicture(w http.ResponseWriter, r *http.Request) {
	id := chi.URLParam(r, "id")
	raw, err := a.q.PictureVariants(r.Context(), id)
	if errors.Is(err, pgx.ErrNoRows) {
		err = errNotFound
	}
	if err == nil {
		_, err = a.q.DeletePicture(r.Context(), id)
		if violates(err, foreignKeyViolation) {
			err = errInUse
		}
	}
	if err != nil {
		fail(w, "delete the picture", err)
		return
	}
	// The picture is gone for the app; a file left behind only takes space.
	var variants map[string]string
	if err := json.Unmarshal(raw, &variants); err == nil && a.Bucket != nil {
		if err := a.Bucket.Remove(r.Context(), slices.Collect(maps.Values(variants))...); err != nil {
			slog.Warn("curation: files of a deleted picture left in the bucket", "id", id, "error", err)
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

var notInID = regexp.MustCompile(`[^a-z0-9]+`)

// newPictureID makes a readable id that no other picture has: the copies are cached
// for days, so an address must never get another file.
func newPictureID(title string) string {
	plain := strings.Map(func(r rune) rune {
		if unicode.Is(unicode.Mn, r) {
			return -1
		}
		return r
	}, norm.NFD.String(strings.ToLower(title)))
	slug := notInID.ReplaceAllString(plain, "-")
	if len(slug) > 60 {
		slug = slug[:60]
	}
	suffix := make([]byte, 4)
	_, _ = rand.Read(suffix) // never fails
	return strings.Trim(strings.Trim(slug, "-")+"-"+hex.EncodeToString(suffix), "-")
}
