package images

import (
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
)

// allowedPrefixes are the only key prefixes the proxy will fetch — the R2
// layout the manifest publishes under. This pins the proxy to our own art and
// blocks it from being turned into an open fetcher.
var allowedPrefixes = []string{"saints/", "backgrounds/", "share/", "daily/"}

// ProxyAPI streams image bytes from the R2 origin through the backend, for
// clients that can reach the backend but not the public internet (e.g. a dev
// emulator with no outbound route). Mounted as a PUBLIC route: the browser/RN
// Image loader sends no auth token, and the bytes are public art anyway.
type ProxyAPI struct {
	origin string
	client *http.Client
}

func NewProxyAPI(origin string) *ProxyAPI {
	return &ProxyAPI{origin: strings.TrimRight(origin, "/"), client: &http.Client{Timeout: 20 * time.Second}}
}

func (p *ProxyAPI) Pattern() string { return "/img" }

func (p *ProxyAPI) Routes() chi.Router {
	r := chi.NewRouter()
	r.Get("/*", p.serve)
	return r
}

func (p *ProxyAPI) serve(w http.ResponseWriter, r *http.Request) {
	key := chi.URLParam(r, "*")
	if key == "" || strings.Contains(key, "..") || p.origin == "" {
		http.NotFound(w, r)
		return
	}
	allowed := false
	for _, pre := range allowedPrefixes {
		if strings.HasPrefix(key, pre) {
			allowed = true
			break
		}
	}
	if !allowed {
		http.NotFound(w, r)
		return
	}

	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, p.origin+"/"+key, nil)
	if err != nil {
		http.Error(w, "bad image request", http.StatusBadGateway)
		return
	}
	resp, err := p.client.Do(req)
	if err != nil {
		http.Error(w, "upstream image fetch failed", http.StatusBadGateway)
		return
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		http.Error(w, "image not found", resp.StatusCode)
		return
	}

	if ct := resp.Header.Get("Content-Type"); ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	w.Header().Set("Cache-Control", "public, max-age=604800, immutable")
	w.WriteHeader(http.StatusOK)
	_, _ = io.Copy(w, resp.Body)
}
