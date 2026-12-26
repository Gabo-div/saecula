// Package feedback takes what users tell us about the app, and the answers of the
// assistant they report, and shows it to the admins.
package feedback

import (
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"saecula/back/internal/auth"
	"saecula/back/internal/httpx"
	"saecula/back/internal/ratelimit"
	"saecula/db/gen"
)

const (
	maxMessage = 4000 // characters, like a question to the assistant
	maxAnswer  = 50_000
	maxVersion = 64
	perMinute  = 5
	listSize   = 200
)

var platforms = []string{"android", "ios", "web"}

type API struct {
	q            *gen.Queries
	requireAdmin func(http.Handler) http.Handler
	limiter      *ratelimit.Window
}

func NewAPI(pool *pgxpool.Pool, requireAdmin func(http.Handler) http.Handler) *API {
	return &API{q: gen.New(pool), requireAdmin: requireAdmin, limiter: ratelimit.New(perMinute)}
}

func (a *API) Pattern() string { return "/feedback" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/", a.Add)
	r.With(a.requireAdmin).Get("/", a.List)
	return r
}

type addRequest struct {
	// Message is why, and can be empty, when an answer is reported.
	Message    string `json:"message"`
	Question   string `json:"question"`
	Answer     string `json:"answer"`
	Platform   string `json:"platform"`
	AppVersion string `json:"app_version"`
}

type item struct {
	ID         string    `json:"id"`
	Email      string    `json:"email"`
	Message    string    `json:"message"`
	Question   string    `json:"question"`
	Answer     string    `json:"answer"`
	Platform   string    `json:"platform"`
	AppVersion string    `json:"app_version"`
	CreatedAt  time.Time `json:"created_at"`
}

func (a *API) Add(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	var req addRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	req.Message = strings.TrimSpace(req.Message)
	req.Answer = strings.TrimSpace(req.Answer)
	if req.Message == "" && req.Answer == "" {
		httpx.WriteError(w, http.StatusBadRequest, "a message or an answer is required")
		return
	}
	if utf8.RuneCountInString(req.Message) > maxMessage ||
		utf8.RuneCountInString(req.Question) > maxMessage ||
		utf8.RuneCountInString(req.Answer) > maxAnswer {
		httpx.WriteError(w, http.StatusBadRequest, "message, question or answer is too long")
		return
	}
	if !slices.Contains(platforms, req.Platform) || len(req.AppVersion) > maxVersion {
		httpx.WriteError(w, http.StatusBadRequest, "invalid platform or app_version")
		return
	}
	if !a.limiter.Allow(userID) {
		httpx.WriteError(w, http.StatusTooManyRequests, "too many requests, slow down")
		return
	}
	if err := a.q.AddFeedback(r.Context(), gen.AddFeedbackParams{
		UserID: userID, Message: req.Message, Question: req.Question, Answer: req.Answer,
		Platform: req.Platform, AppVersion: req.AppVersion,
	}); err != nil {
		slog.Error("add feedback", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	httpx.WriteJSON(w, http.StatusCreated, map[string]string{"status": "ok"})
}

// List returns the newest messages. Admins only.
func (a *API) List(w http.ResponseWriter, r *http.Request) {
	rows, err := a.q.ListFeedback(r.Context(), listSize)
	if err != nil {
		slog.Error("list feedback", "error", err)
		httpx.WriteError(w, http.StatusInternalServerError, "internal error")
		return
	}
	items := make([]item, len(rows))
	for i, row := range rows {
		items[i] = item(row)
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"feedback": items})
}
