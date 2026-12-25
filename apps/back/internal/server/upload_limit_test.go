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

type picturesAPI struct{}

func (picturesAPI) Pattern() string { return "/curation" }

func (picturesAPI) Routes() chi.Router {
	r := chi.NewRouter()
	r.HandleFunc("/pictures", func(w http.ResponseWriter, r *http.Request) {
		if _, err := io.Copy(io.Discard, r.Body); err != nil {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
		}
	})
	return r
}

func TestOnlyAPictureCanBeLargerThanAMegabyte(t *testing.T) {
	ts := httptest.NewServer(server.New(server.Config{ProtectedAPIs: []server.API{picturesAPI{}}}).Handler())
	defer ts.Close()
	send := func(method string, size int) int {
		req, err := http.NewRequest(method, ts.URL+"/api/curation/pictures", strings.NewReader(strings.Repeat("a", size)))
		if err != nil {
			t.Fatal(err)
		}
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		_ = res.Body.Close()
		return res.StatusCode
	}
	if got := send(http.MethodPost, 15<<20); got != http.StatusOK {
		t.Fatalf("a 15 MB picture = %d, want 200", got)
	}
	if got := send(http.MethodPost, 30<<20); got != http.StatusRequestEntityTooLarge {
		t.Fatalf("a 30 MB picture = %d, want 413", got)
	}
	if got := send(http.MethodPut, 2<<20); got != http.StatusRequestEntityTooLarge {
		t.Fatalf("a 2 MB PUT = %d, want 413", got)
	}
}
