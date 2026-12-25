package main

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"testing"
	"time"
)

func adminToken(t *testing.T) string {
	t.Helper()
	id, email := registerUser(t)
	if _, err := testPool(t).Exec(context.Background(),
		`UPDATE users SET role = 'admin', email_verified = true WHERE id = $1`, id); err != nil {
		t.Fatal(err)
	}
	resp, raw := do(t, http.MethodPost, "/auth/login", map[string]string{
		"email": email, "password": "correct-horse",
	}, "")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("admin login = %d (%s)", resp.StatusCode, raw)
	}
	session := decode[struct {
		Token string `json:"token"`
		User  struct {
			Role string `json:"role"`
		} `json:"user"`
	}](t, raw)
	if session.User.Role != "admin" {
		t.Fatalf("login role = %q, want admin", session.User.Role)
	}
	return session.Token
}

type adminNode struct {
	ID        string         `json:"id"`
	Labels    []string       `json:"labels"`
	Props     map[string]any `json:"props"`
	Neighbors []struct {
		Source     string   `json:"source"`
		Target     string   `json:"target"`
		Type       string   `json:"type"`
		Direction  string   `json:"direction"`
		NeighborID string   `json:"neighbor_id"`
		Labels     []string `json:"neighbor_labels"`
	} `json:"neighbors"`
}

func expect(t *testing.T, token, method, path string, body any, want int) []byte {
	t.Helper()
	resp, raw := do(t, method, path, body, token)
	if resp.StatusCode != want {
		t.Fatalf("%s %s = %d, want %d (%s)", method, path, resp.StatusCode, want, raw)
	}
	return raw
}

func TestAdminRequiresTheAdminRole(t *testing.T) {
	reader := authToken(t)
	for _, path := range []string{"/api/admin/graph/meta", "/api/admin/nodes", "/api/admin/texts?q=JHN"} {
		expect(t, "", http.MethodGet, path, nil, http.StatusUnauthorized)
		expect(t, reader, http.MethodGet, path, nil, http.StatusForbidden)
	}
	expect(t, reader, http.MethodDelete, "/api/admin/nodes/JHN.3.16", nil, http.StatusForbidden)
}

func TestAdminRoleIsRevokedImmediately(t *testing.T) {
	token := adminToken(t)
	expect(t, token, http.MethodGet, "/api/admin/graph/meta", nil, http.StatusOK)
	if _, err := testPool(t).Exec(context.Background(), `UPDATE users SET role = 'user' WHERE role = 'admin' AND email LIKE 'itest-%'`); err != nil {
		t.Fatal(err)
	}
	expect(t, token, http.MethodGet, "/api/admin/graph/meta", nil, http.StatusForbidden)
}

func TestAccountTellsTheCurrentRole(t *testing.T) {
	type account struct {
		Role string `json:"role"`
	}
	for want, token := range map[string]string{"user": authToken(t), "admin": adminToken(t)} {
		if got := decode[account](t, expect(t, token, http.MethodGet, "/api/account", nil, http.StatusOK)).Role; got != want {
			t.Errorf("role = %q, want %q", got, want)
		}
	}
}

func TestAdminNodeAndRelationshipLifecycle(t *testing.T) {
	token := adminToken(t)
	suffix := time.Now().UnixNano()
	council := fmt.Sprintf("COUNCIL.ITEST %d", suffix)
	dogma := fmt.Sprintf("DOGMA.ITEST.%d", suffix)
	councilPath := "/api/admin/nodes/" + url.PathEscape(council)
	dogmaPath := "/api/admin/nodes/" + url.PathEscape(dogma)
	t.Cleanup(func() {
		do(t, http.MethodDelete, councilPath, nil, token)
		do(t, http.MethodDelete, dogmaPath, nil, token)
	})

	meta := decode[struct {
		Labels   []string `json:"labels"`
		RelTypes []string `json:"rel_types"`
	}](t, expect(t, token, http.MethodGet, "/api/admin/graph/meta", nil, http.StatusOK))
	if !slices.Contains(meta.Labels, "Council") || !slices.Contains(meta.Labels, "Verse") ||
		!slices.Contains(meta.RelTypes, "DEFINES") || !slices.Contains(meta.RelTypes, "FOLLOWS") {
		t.Fatalf("meta must offer schema and seeded names: %+v", meta)
	}

	create := map[string]any{"label": "Council", "id": council, "props": map[string]any{"start_year": 325, "name_en": "Itest Council", "location": "Nicaea"}}
	made := decode[adminNode](t, expect(t, token, http.MethodPost, "/api/admin/nodes", create, http.StatusCreated))
	if made.ID != council || !slices.Equal(made.Labels, []string{"Council"}) || made.Props["start_year"] != float64(325) {
		t.Fatalf("created node = %+v", made)
	}
	expect(t, token, http.MethodPost, "/api/admin/nodes", create, http.StatusConflict)
	expect(t, token, http.MethodPost, "/api/admin/nodes",
		map[string]any{"label": "Council) DETACH DELETE (n", "id": "X", "props": map[string]any{}}, http.StatusBadRequest)
	expect(t, token, http.MethodPost, "/api/admin/nodes",
		map[string]any{"label": "Dogma", "id": dogma, "props": map[string]any{}}, http.StatusCreated)

	// The integer survived as an integer: the timeline only reads int64 years.
	timeline := decode[struct {
		Nodes []struct {
			ID        string `json:"id"`
			StartYear int    `json:"start_year"`
		} `json:"nodes"`
	}](t, expect(t, token, http.MethodGet, "/api/timeline?start_year=325&end_year=325&lang=en", nil, http.StatusOK))
	if !slices.ContainsFunc(timeline.Nodes, func(n struct {
		ID        string `json:"id"`
		StartYear int    `json:"start_year"`
	}) bool {
		return n.ID == council && n.StartYear == 325
	}) {
		t.Fatal("the new council is missing from the timeline")
	}

	// A patch merges: absent keys stay, null removes, the id is immutable.
	patched := decode[adminNode](t, expect(t, token, http.MethodPatch, councilPath,
		map[string]any{"props": map[string]any{"id": council, "location": nil, "end_year": 326}}, http.StatusOK))
	if _, still := patched.Props["location"]; still || patched.Props["name_en"] != "Itest Council" || patched.Props["end_year"] != float64(326) {
		t.Fatalf("patched props = %+v", patched.Props)
	}
	expect(t, token, http.MethodPatch, councilPath,
		map[string]any{"props": map[string]any{"id": "SOMETHING.ELSE"}}, http.StatusBadRequest)
	expect(t, token, http.MethodPatch, "/api/admin/nodes/NOPE", map[string]any{"props": map[string]any{}}, http.StatusNotFound)

	rel := map[string]string{"source": council, "target": dogma, "type": "DEFINES"}
	expect(t, token, http.MethodPost, "/api/admin/relationships", rel, http.StatusNoContent)
	expect(t, token, http.MethodPost, "/api/admin/relationships", rel, http.StatusNoContent)
	expect(t, token, http.MethodPost, "/api/admin/relationships",
		map[string]string{"source": council, "target": "NOPE", "type": "DEFINES"}, http.StatusNotFound)
	expect(t, token, http.MethodPost, "/api/admin/relationships",
		map[string]string{"source": council, "target": dogma, "type": "X]->() DELETE"}, http.StatusBadRequest)

	out := decode[adminNode](t, expect(t, token, http.MethodGet, councilPath, nil, http.StatusOK))
	if len(out.Neighbors) != 1 || out.Neighbors[0].Direction != "out" || out.Neighbors[0].NeighborID != dogma ||
		out.Neighbors[0].Source != council || out.Neighbors[0].Target != dogma {
		t.Fatalf("council neighbors = %+v", out.Neighbors)
	}
	in := decode[adminNode](t, expect(t, token, http.MethodGet, dogmaPath, nil, http.StatusOK))
	if len(in.Neighbors) != 1 || in.Neighbors[0].Direction != "in" || in.Neighbors[0].Source != council {
		t.Fatalf("dogma neighbors = %+v", in.Neighbors)
	}

	expect(t, token, http.MethodDelete, "/api/admin/relationships", rel, http.StatusNoContent)
	expect(t, token, http.MethodDelete, "/api/admin/relationships", rel, http.StatusNotFound)
	expect(t, token, http.MethodDelete, councilPath, nil, http.StatusNoContent)
	expect(t, token, http.MethodGet, councilPath, nil, http.StatusNotFound)
	expect(t, token, http.MethodDelete, councilPath, nil, http.StatusNotFound)
}

func TestAdminGraphAndNodeSearch(t *testing.T) {
	token := adminToken(t)

	graph := decode[struct {
		Count int         `json:"count"`
		Nodes []adminNode `json:"nodes"`
		Links []struct {
			Source string `json:"source"`
			Target string `json:"target"`
			Type   string `json:"type"`
		} `json:"links"`
	}](t, expect(t, token, http.MethodGet, "/api/admin/graph?label=Verse&limit=50", nil, http.StatusOK))
	if graph.Count != 50 || len(graph.Nodes) != 50 || len(graph.Links) == 0 {
		t.Fatalf("graph = %d nodes, %d links", len(graph.Nodes), len(graph.Links))
	}
	// The canvas throws on a link whose endpoint it was not given.
	known := map[string]bool{}
	for _, n := range graph.Nodes {
		known[n.ID] = true
	}
	for _, l := range graph.Links {
		if !known[l.Source] || !known[l.Target] {
			t.Fatalf("dangling link %+v", l)
		}
	}
	expect(t, token, http.MethodGet, "/api/admin/graph?label=Bad)%20RETURN%20n", nil, http.StatusBadRequest)
	expect(t, token, http.MethodGet, "/api/admin/graph?limit=abc", nil, http.StatusBadRequest)

	type list struct {
		Count int         `json:"count"`
		Nodes []adminNode `json:"nodes"`
	}
	byID := decode[list](t, expect(t, token, http.MethodGet, "/api/admin/nodes?q=jhn.3.16&limit=10", nil, http.StatusOK))
	if byID.Count != 1 || byID.Nodes[0].ID != "JHN.3.16" {
		t.Fatalf("search by id = %+v", byID)
	}
	byProp := decode[list](t, expect(t, token, http.MethodGet, "/api/admin/nodes?label=LiturgicalDay&q=advent&limit=10", nil, http.StatusOK))
	if byProp.Count == 0 {
		t.Fatal("search by property found nothing")
	}
	none := decode[map[string]any](t, expect(t, token, http.MethodGet, "/api/admin/nodes?q=zzzzzz", nil, http.StatusOK))
	if nodes, ok := none["nodes"].([]any); !ok || len(nodes) != 0 {
		t.Fatalf("no matches must be an empty array, got %v", none["nodes"])
	}
}

func TestAdminTexts(t *testing.T) {
	token := adminToken(t)
	entity := fmt.Sprintf("COUNCIL.TEXT.%d", time.Now().UnixNano())
	path := "/api/admin/texts/" + entity

	type text struct {
		Lang        string         `json:"language_code"`
		Translation string         `json:"translation_id"`
		Content     string         `json:"raw_content"`
		Metadata    map[string]any `json:"metadata"`
	}
	texts := func() []text {
		return decode[struct {
			Texts []text `json:"texts"`
		}](t, expect(t, token, http.MethodGet, path, nil, http.StatusOK)).Texts
	}
	if got := texts(); got == nil || len(got) != 0 {
		t.Fatalf("unknown entity texts = %v, want an empty array", got)
	}

	doc := map[string]any{"language_code": "es", "translation_id": "itest", "raw_content": "Concilio", "metadata": map[string]any{"n": 1}}
	expect(t, token, http.MethodPut, path, doc, http.StatusNoContent)
	doc["raw_content"] = "Concilio corregido"
	expect(t, token, http.MethodPut, path, doc, http.StatusNoContent)
	if got := texts(); len(got) != 1 || got[0].Content != "Concilio corregido" || got[0].Metadata["n"] != float64(1) {
		t.Fatalf("after upsert = %+v", got)
	}

	for name, bad := range map[string]map[string]any{
		"no language":     {"language_code": "", "translation_id": "itest", "raw_content": "x"},
		"no translation":  {"language_code": "es", "translation_id": " ", "raw_content": "x"},
		"no content":      {"language_code": "es", "translation_id": "itest", "raw_content": " "},
		"long language":   {"language_code": "castellano", "translation_id": "itest", "raw_content": "x"},
		"metadata a list": {"language_code": "es", "translation_id": "itest", "raw_content": "x", "metadata": []int{1}},
	} {
		if resp, raw := do(t, http.MethodPut, path, bad, token); resp.StatusCode != http.StatusBadRequest {
			t.Errorf("%s = %d, want 400 (%s)", name, resp.StatusCode, raw)
		}
	}

	type entities struct {
		Entities []string `json:"entities"`
	}
	byID := decode[entities](t, expect(t, token, http.MethodGet, "/api/admin/texts?q="+entity, nil, http.StatusOK))
	if !slices.Equal(byID.Entities, []string{entity}) {
		t.Fatalf("search by id = %v", byID.Entities)
	}
	byText := decode[entities](t, expect(t, token, http.MethodGet, "/api/admin/texts?q=concilio+corregido", nil, http.StatusOK))
	if !slices.Contains(byText.Entities, entity) {
		t.Fatalf("search by content = %v", byText.Entities)
	}

	key := map[string]string{"language_code": "es", "translation_id": "itest"}
	expect(t, token, http.MethodDelete, path, key, http.StatusNoContent)
	expect(t, token, http.MethodDelete, path, key, http.StatusNotFound)
}
