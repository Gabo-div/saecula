package server

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"saecula/back/internal/httpx"
)

// API is the contract every feature module implements to be mounted on the
// server. Adding a new API to the backend = implement this interface and
// pass it to New — no router code changes.
type API interface {
	// Pattern is the mount point, e.g. "/timeline".
	Pattern() string
	// Routes returns the module's sub-router.
	Routes() chi.Router
}

const (
	// maxBodyBytes caps every request body but an upload. The largest legitimate
	// one is a text saved from the admin panel, a few kilobytes.
	maxBodyBytes = 1 << 20
	// maxUploadBytes caps a picture sent from the admin panel.
	maxUploadBytes = 20 << 20
	uploadTimeout  = 2 * time.Minute
)

// Config wires the server from injected dependencies.
type Config struct {
	Addr string
	// TrustedProxies are the CIDRs of the reverse proxies in front of the
	// server. X-Forwarded-For is believed only when this is set; empty means
	// clients connect directly and the socket address is the client.
	TrustedProxies []string
	// AuthMiddleware guards everything mounted under /api.
	AuthMiddleware func(http.Handler) http.Handler
	// PublicAPIs mount at their own pattern with no auth (e.g. /auth).
	PublicAPIs []API
	// ProtectedAPIs mount under /api behind AuthMiddleware
	// (e.g. Pattern "/timeline" serves at /api/timeline).
	ProtectedAPIs []API
}

// Server owns the HTTP lifecycle. Handlers and middleware arrive fully
// constructed — the server never builds its own dependencies.
type Server struct {
	http *http.Server
}

func New(cfg Config) *Server {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	if len(cfg.TrustedProxies) > 0 {
		r.Use(middleware.ClientIPFromXFF(cfg.TrustedProxies...))
	} else {
		r.Use(middleware.ClientIPFromRemoteAddr)
	}
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(conditionalTimeout(30 * time.Second))
	r.Use(corsMiddleware)
	r.Use(limitBody)
	// JSON only: a compressed event stream would hold the chat's words back.
	r.Use(middleware.Compress(5, "application/json"))

	r.Get("/health", func(w http.ResponseWriter, _ *http.Request) {
		httpx.WriteJSON(w, http.StatusOK, map[string]string{"status": "ok"})
	})

	for _, api := range cfg.PublicAPIs {
		r.Mount(api.Pattern(), api.Routes())
	}

	r.Route("/api", func(r chi.Router) {
		if cfg.AuthMiddleware != nil {
			r.Use(cfg.AuthMiddleware)
		}
		for _, api := range cfg.ProtectedAPIs {
			r.Mount(api.Pattern(), api.Routes())
		}
	})

	return &Server{
		http: &http.Server{
			Addr:              cfg.Addr,
			Handler:           r,
			ReadHeaderTimeout: 10 * time.Second,
		},
	}
}

// conditionalTimeout applies a request timeout to every route except the
// streaming ones. middleware.Timeout cancels the request context and wraps the
// ResponseWriter in a non-flushing buffer, both of which break a long-lived
// Server-Sent Events response (and abort the upstream LLM call).
func conditionalTimeout(d time.Duration) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		timed := middleware.Timeout(d)(next)
		uploading := middleware.Timeout(uploadTimeout)(next)
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if streams(r) {
				next.ServeHTTP(w, r)
				return
			}
			if uploads(r) {
				uploading.ServeHTTP(w, r)
				return
			}
			timed.ServeHTTP(w, r)
		})
	}
}

// streams reports whether a request holds its response open. Chat streams only
// on POST — its conversation-history routes are ordinary requests and keep the
// timeout. Every MCP method streams: the transport answers over SSE.
func streams(r *http.Request) bool {
	path := strings.TrimSuffix(r.URL.Path, "/")
	if r.Method == http.MethodPost && path == "/api/chat" {
		return true
	}
	return path == "/mcp" || strings.HasPrefix(r.URL.Path, "/mcp/")
}

// uploads reports whether a request carries a picture.
func uploads(r *http.Request) bool {
	return r.Method == http.MethodPost && r.URL.Path == "/api/curation/pictures"
}

func limitBody(next http.Handler) http.Handler {
	small := middleware.RequestSize(maxBodyBytes)(next)
	large := middleware.RequestSize(maxUploadBytes)(next)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if uploads(r) {
			large.ServeHTTP(w, r)
			return
		}
		small.ServeHTTP(w, r)
	})
}

// corsMiddleware reflects any Origin so browser clients (Expo web, local
// tools) can call the API. Authentication is Bearer-token based — no
// cookies — so a permissive CORS policy does not enable CSRF.
func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if origin := r.Header.Get("Origin"); origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type")
			w.Header().Set("Access-Control-Max-Age", "86400")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// Handler exposes the routed http.Handler so tests (and any embedder) can
// serve it directly via httptest without binding a port.
func (s *Server) Handler() http.Handler { return s.http.Handler }

// Run blocks until ctx is cancelled or the listener fails, then drains
// in-flight requests gracefully.
func (s *Server) Run(ctx context.Context) error {
	serverErr := make(chan error, 1)
	go func() {
		slog.Info("http server listening", "addr", s.http.Addr)
		if err := s.http.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErr <- err
		}
	}()

	select {
	case err := <-serverErr:
		return err
	case <-ctx.Done():
		slog.Info("shutdown signal received, draining connections")
	}

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	if err := s.http.Shutdown(shutdownCtx); err != nil {
		return err
	}
	slog.Info("server stopped cleanly")
	return nil
}
