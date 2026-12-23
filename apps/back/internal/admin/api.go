// Package admin serves the graph and translation editor behind the web admin
// panel: CRUD over concept nodes and relationships, and over the localized
// texts keyed by the same entity ids.
package admin

import (
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/httpx"
)

const (
	defaultGraphLimit = 400
	maxGraphLimit     = 5000
	defaultListLimit  = 200
	maxListLimit      = 2000
	defaultTextLimit  = 50
	maxTextLimit      = 500

	// Column widths of text_documents.
	maxEntityIDLen    = 255
	maxLanguageLen    = 8
	maxTranslationLen = 64
)

// paragraphID is the only shape a Catechism id may have: every Catechism query
// reads the number back out of it, and fails for all readers if one has none.
var paragraphID = regexp.MustCompile(`^CCC\.[1-9]\d{0,3}$`)

// API guards itself with requireAdmin, so mounting it among the other session
// APIs can never expose it to a regular user.
type API struct {
	graph        GraphStore
	texts        TextStore
	requireAdmin func(http.Handler) http.Handler
}

func NewAPI(graph GraphStore, texts TextStore, requireAdmin func(http.Handler) http.Handler) *API {
	return &API{graph: graph, texts: texts, requireAdmin: requireAdmin}
}

func (a *API) Pattern() string { return "/admin" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Use(a.requireAdmin)
	r.Get("/graph/meta", a.Meta)
	r.Get("/graph", a.Graph)
	r.Get("/nodes", a.ListNodes)
	r.Post("/nodes", a.CreateNode)
	r.Get("/nodes/{id}", a.GetNode)
	r.Patch("/nodes/{id}", a.UpdateNode)
	r.Delete("/nodes/{id}", a.DeleteNode)
	r.Post("/relationships", a.CreateRelationship)
	r.Delete("/relationships", a.DeleteRelationship)
	r.Get("/texts", a.SearchTexts)
	r.Get("/texts/{id}", a.GetTexts)
	r.Put("/texts/{id}", a.UpsertText)
	r.Delete("/texts/{id}", a.DeleteText)
	return r
}

// GET /api/admin/graph/meta
func (a *API) Meta(w http.ResponseWriter, r *http.Request) {
	meta, err := a.graph.Meta(r.Context())
	if err != nil {
		fail(w, "read graph meta", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, meta)
}

// GET /api/admin/graph?label=&limit=
func (a *API) Graph(w http.ResponseWriter, r *http.Request) {
	label, limit, ok := listParams(w, r, defaultGraphLimit, maxGraphLimit)
	if !ok {
		return
	}
	nodes, links, err := a.graph.Graph(r.Context(), label, limit)
	if err != nil {
		fail(w, "read graph", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"label": label, "limit": limit, "count": len(nodes), "nodes": nodes, "links": links,
	})
}

// GET /api/admin/nodes?label=&q=&limit=
func (a *API) ListNodes(w http.ResponseWriter, r *http.Request) {
	label, limit, ok := listParams(w, r, defaultListLimit, maxListLimit)
	if !ok {
		return
	}
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	nodes, err := a.graph.Nodes(r.Context(), label, q, limit)
	if err != nil {
		fail(w, "list nodes", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{
		"label": label, "q": q, "count": len(nodes), "nodes": nodes,
	})
}

// GET /api/admin/nodes/{id}
func (a *API) GetNode(w http.ResponseWriter, r *http.Request) {
	detail, err := a.graph.Node(r.Context(), pathID(r))
	if err != nil {
		fail(w, "read node", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, detail)
}

// POST /api/admin/nodes
func (a *API) CreateNode(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Label string          `json:"label"`
		ID    string          `json:"id"`
		Props json.RawMessage `json:"props"`
	}
	if !decode(w, r, &req) {
		return
	}
	req.ID = strings.TrimSpace(req.ID)
	if req.ID == "" || utf8.RuneCountInString(req.ID) > maxEntityIDLen {
		httpx.WriteError(w, http.StatusBadRequest, "id must be between 1 and 255 characters")
		return
	}
	if !validName(req.Label) {
		httpx.WriteError(w, http.StatusBadRequest, "invalid label")
		return
	}
	props, ok := nodeProps(w, req.Props, req.ID)
	if !ok {
		return
	}
	node, err := a.graph.CreateNode(r.Context(), req.Label, req.ID, props)
	if err != nil {
		fail(w, "create node", err)
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, node)
}

// PATCH /api/admin/nodes/{id}
func (a *API) UpdateNode(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Props json.RawMessage `json:"props"`
	}
	if !decode(w, r, &req) {
		return
	}
	id := pathID(r)
	props, ok := nodeProps(w, req.Props, id)
	if !ok {
		return
	}
	node, err := a.graph.UpdateNode(r.Context(), id, props)
	if err != nil {
		fail(w, "update node", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, node)
}

// DELETE /api/admin/nodes/{id}
func (a *API) DeleteNode(w http.ResponseWriter, r *http.Request) {
	if err := a.graph.DeleteNode(r.Context(), pathID(r)); err != nil {
		fail(w, "delete node", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// POST /api/admin/relationships
func (a *API) CreateRelationship(w http.ResponseWriter, r *http.Request) {
	link, ok := decodeLink(w, r)
	if !ok {
		return
	}
	if err := a.graph.CreateRelationship(r.Context(), link); err != nil {
		fail(w, "create relationship", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/admin/relationships
func (a *API) DeleteRelationship(w http.ResponseWriter, r *http.Request) {
	link, ok := decodeLink(w, r)
	if !ok {
		return
	}
	if err := a.graph.DeleteRelationship(r.Context(), link); err != nil {
		fail(w, "delete relationship", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// GET /api/admin/texts?q=&limit=
func (a *API) SearchTexts(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	if q == "" {
		httpx.WriteError(w, http.StatusBadRequest, "q is required")
		return
	}
	limit, ok := limitParam(w, r, defaultTextLimit, maxTextLimit)
	if !ok {
		return
	}
	ids, err := a.texts.Search(r.Context(), q, limit)
	if err != nil {
		fail(w, "search texts", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"query": q, "count": len(ids), "entities": ids})
}

// GET /api/admin/texts/{id}
func (a *API) GetTexts(w http.ResponseWriter, r *http.Request) {
	id := pathID(r)
	texts, err := a.texts.ForEntity(r.Context(), id)
	if err != nil {
		fail(w, "read texts", err)
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"entity_id": id, "texts": texts})
}

// PUT /api/admin/texts/{id}
func (a *API) UpsertText(w http.ResponseWriter, r *http.Request) {
	var t Text
	if !decode(w, r, &t) {
		return
	}
	t.LanguageCode = strings.TrimSpace(t.LanguageCode)
	t.TranslationID = strings.TrimSpace(t.TranslationID)
	id := pathID(r)
	switch {
	case strings.HasPrefix(id, "CCC.") && !paragraphID.MatchString(id):
		httpx.WriteError(w, http.StatusBadRequest, "a Catechism id is CCC.<number>")
		return
	case utf8.RuneCountInString(id) > maxEntityIDLen:
		httpx.WriteError(w, http.StatusBadRequest, "entity id is too long")
		return
	case t.LanguageCode == "" || utf8.RuneCountInString(t.LanguageCode) > maxLanguageLen:
		httpx.WriteError(w, http.StatusBadRequest, "language_code must be between 1 and 8 characters")
		return
	case t.TranslationID == "" || utf8.RuneCountInString(t.TranslationID) > maxTranslationLen:
		httpx.WriteError(w, http.StatusBadRequest, "translation_id must be between 1 and 64 characters")
		return
	case strings.TrimSpace(t.RawContent) == "":
		httpx.WriteError(w, http.StatusBadRequest, "raw_content is required")
		return
	}
	if len(t.Metadata) == 0 {
		t.Metadata = json.RawMessage(`{}`)
	}
	if _, err := parseProps(t.Metadata); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "metadata must be a JSON object")
		return
	}
	if err := a.texts.Upsert(r.Context(), id, t); err != nil {
		fail(w, "save text", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// DELETE /api/admin/texts/{id}
func (a *API) DeleteText(w http.ResponseWriter, r *http.Request) {
	var req struct {
		LanguageCode  string `json:"language_code"`
		TranslationID string `json:"translation_id"`
	}
	if !decode(w, r, &req) {
		return
	}
	if err := a.texts.Delete(r.Context(), pathID(r), req.LanguageCode, req.TranslationID); err != nil {
		fail(w, "delete text", err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// pathID returns the {id} segment. chi matches on the escaped path when the
// request has one, so an id with an escaped character arrives still encoded.
func pathID(r *http.Request) string {
	id := chi.URLParam(r, "id")
	if r.URL.RawPath == "" {
		return id
	}
	if decoded, err := url.PathUnescape(id); err == nil {
		return decoded
	}
	return id
}

func decode(w http.ResponseWriter, r *http.Request, dst any) bool {
	if err := httpx.DecodeJSON(r, dst); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return false
	}
	return true
}

func decodeLink(w http.ResponseWriter, r *http.Request) (Link, bool) {
	var link Link
	if !decode(w, r, &link) {
		return Link{}, false
	}
	if link.Source == "" || link.Target == "" || !validName(link.Type) {
		httpx.WriteError(w, http.StatusBadRequest, "source, target and a valid type are required")
		return Link{}, false
	}
	return link, true
}

// nodeProps parses the editable properties. The id joins the graph to the text
// store, so the editor may echo it back but not change it.
func nodeProps(w http.ResponseWriter, raw json.RawMessage, id string) (map[string]any, bool) {
	props, err := parseProps(raw)
	if err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "props must be a JSON object")
		return nil, false
	}
	if v, ok := props["id"]; ok && v != id {
		httpx.WriteError(w, http.StatusBadRequest, "a node's id cannot be changed")
		return nil, false
	}
	delete(props, "id")
	return props, true
}

func listParams(w http.ResponseWriter, r *http.Request, fallback, maximum int) (label string, limit int, ok bool) {
	label = strings.TrimSpace(r.URL.Query().Get("label"))
	if label != "" && !validName(label) {
		httpx.WriteError(w, http.StatusBadRequest, "invalid label")
		return "", 0, false
	}
	limit, ok = limitParam(w, r, fallback, maximum)
	return label, limit, ok
}

func limitParam(w http.ResponseWriter, r *http.Request, fallback, maximum int) (int, bool) {
	raw := r.URL.Query().Get("limit")
	if raw == "" {
		return fallback, true
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 1 {
		httpx.WriteError(w, http.StatusBadRequest, "limit must be a positive number")
		return 0, false
	}
	return min(n, maximum), true
}

func fail(w http.ResponseWriter, action string, err error) {
	switch {
	case errors.Is(err, ErrNotFound):
		httpx.WriteError(w, http.StatusNotFound, "not found")
	case errors.Is(err, ErrExists):
		httpx.WriteError(w, http.StatusConflict, "a node with that id already exists")
	default:
		slog.Error("admin: "+action, "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "could not "+action)
	}
}
