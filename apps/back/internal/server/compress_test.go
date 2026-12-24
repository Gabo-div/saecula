package server_test

import (
	"compress/gzip"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/httpx"
	"saecula/back/internal/server"
)

type textAPI struct{}

var longText = strings.Repeat("En el principio creó Dios los cielos y la tierra. ", 200)

func (textAPI) Pattern() string { return "/text" }

func (textAPI) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/json", func(w http.ResponseWriter, _ *http.Request) { httpx.WriteJSON(w, http.StatusOK, longText) })
	r.Get("/stream", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "text/event-stream")
		_, _ = io.WriteString(w, "data: "+longText+"\n\n")
		w.(http.Flusher).Flush()
	})
	return r
}

func TestOnlyJSONIsCompressed(t *testing.T) {
	ts := httptest.NewServer(server.New(server.Config{PublicAPIs: []server.API{textAPI{}}}).Handler())
	defer ts.Close()
	fetch := func(path, accept string) (string, []byte) {
		req, _ := http.NewRequest(http.MethodGet, ts.URL+path, nil)
		req.Header.Set("Accept-Encoding", accept)
		res, err := http.DefaultTransport.RoundTrip(req)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = res.Body.Close() }()
		body, err := io.ReadAll(res.Body)
		if err != nil {
			t.Fatal(err)
		}
		return res.Header.Get("Content-Encoding"), body
	}

	encoding, body := fetch("/text/json", "gzip")
	if encoding != "gzip" || len(body) > len(longText)/5 {
		t.Fatalf("json: encoding %q, %d bytes of %d", encoding, len(body), len(longText))
	}
	zr, err := gzip.NewReader(strings.NewReader(string(body)))
	if err != nil {
		t.Fatal(err)
	}
	if plain, _ := io.ReadAll(zr); !strings.Contains(string(plain), longText) {
		t.Error("json does not survive the round trip")
	}

	if encoding, body = fetch("/text/json", "identity"); encoding != "" || !strings.Contains(string(body), longText) {
		t.Errorf("a client that did not ask got encoding %q", encoding)
	}
	// The chat answers over a stream: compressing it would hold the words back.
	if encoding, body = fetch("/text/stream", "gzip"); encoding != "" || !strings.Contains(string(body), longText) {
		t.Errorf("stream: encoding %q, want none", encoding)
	}
}
