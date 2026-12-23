package server_test

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"

	"saecula/back/internal/server"
)

type drainAPI struct{ read int64 }

func (*drainAPI) Pattern() string { return "/drain" }

func (d *drainAPI) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/", func(w http.ResponseWriter, r *http.Request) {
		n, err := io.Copy(io.Discard, r.Body)
		d.read = n
		if err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
		}
	})
	return r
}

func TestRequestBodiesAreCapped(t *testing.T) {
	api := &drainAPI{}
	ts := httptest.NewServer(server.New(server.Config{PublicAPIs: []server.API{api}}).Handler())
	defer ts.Close()
	send := func(size int) int {
		res, err := http.Post(ts.URL+"/drain", "application/json", strings.NewReader(strings.Repeat("a", size)))
		if err != nil {
			t.Fatal(err)
		}
		_ = res.Body.Close()
		return res.StatusCode
	}
	if got := send(1 << 20); got != http.StatusOK {
		t.Fatalf("1 MB = %d, want 200", got)
	}
	if got := send(5 << 20); got != http.StatusRequestEntityTooLarge || api.read > 1<<20 {
		t.Fatalf("5 MB = %d after reading %d bytes, want 413 at 1 MB", got, api.read)
	}
}
