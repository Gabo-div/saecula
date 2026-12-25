package chat

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"slices"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/firebase/genkit/go/ai"
	"github.com/firebase/genkit/go/genkit"
	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
	"google.golang.org/genai"

	"saecula/back/internal/auth"
	"saecula/back/internal/httpx"
	"saecula/back/internal/ratelimit"
)

// maxChatRetries bounds retries of transient upstream (LLM) errors.
const maxChatRetries = 2

// isTransient reports whether an LLM error is a temporary overload/limit worth
// retrying (model busy, rate limited, briefly unavailable).
func isTransient(err error) bool {
	if err == nil {
		return false
	}
	s := err.Error()
	return strings.Contains(s, "UNAVAILABLE") ||
		strings.Contains(s, "503") ||
		strings.Contains(s, "RESOURCE_EXHAUSTED") ||
		strings.Contains(s, "429") ||
		strings.Contains(s, "high demand")
}

const systemPrompt = `You are Saecula's study assistant, helping a Catholic reader
understand Sacred Scripture, the Catechism of the Catholic Church, and the
Catholic faith.

SCOPE: Only answer questions about Catholicism, Christianity, Scripture,
theology, Church teaching, liturgy, saints, Church history, or the spiritual
life. If asked about unrelated topics (politics, sports, technology, other
religions' doctrines, etc.), politely decline and redirect to faith-related
matters.

Ground every claim in the app's own sources using the tools:
- Call search_scripture / search_catechism to find relevant passages before
  quoting or asserting their content. Never invent a verse or paragraph.
- Use get_verses / get_catechism to read a passage in full when needed.
- Use graph_related to surface connections (e.g. when a verse is read in the
  liturgy).

Always cite by id inline, exactly as returned: Scripture as BOOK.CHAPTER.VERSE
(e.g. JHN.3.16) and the Catechism as CCC.<number> (e.g. CCC.2077).

FORMAT: Use Markdown for structure — headings (##), bullet points, **bold** for
emphasis, *italics* for terms. Keep responses concise, faithful to the
Magisterium, and answer in the user's language.`

// maxMessageLen bounds one question, in characters. The whole conversation is
// sent to the model on every turn, so its size is what a chat costs.
const maxMessageLen = 4000

// languagePrompt points the tools at the edition the reader uses; without a
// lang they look in the English one. Anything but a known code is ignored, as
// it would go straight into the system prompt.
func languagePrompt(lang string) string {
	if !slices.Contains([]string{"en", "es", "la"}, lang) {
		lang = "en"
	}
	return fmt.Sprintf(`

LANGUAGE: The reader's app is set to %q. Pass lang %q to every tool that takes
one, and try another language only if it returns nothing.`, lang, lang)
}

// API serves the AI assistant. When no model is configured (model == "", for
// want of a provider API key) the chat endpoint reports 503 but conversation
// history endpoints still work.
type API struct {
	repo      Repository
	g         *genkit.Genkit
	tools     []ai.ToolRef
	model     string
	maxTurns  int
	maxTokens int
	limiter   *ratelimit.Window
	perDay    int // questions per user, 0 for no limit
}

func NewAPI(repo Repository, g *genkit.Genkit, tools []ai.ToolRef, model string, maxTurns, maxTokens, ratePerMin, perDay int) *API {
	return &API{
		repo:      repo,
		g:         g,
		tools:     tools,
		model:     model,
		maxTurns:  maxTurns,
		maxTokens: maxTokens,
		limiter:   ratelimit.New(ratePerMin),
		perDay:    perDay,
	}
}

func (a *API) Pattern() string { return "/chat" }

func (a *API) Routes() chi.Router {
	r := chi.NewRouter()
	r.Post("/", a.Chat)
	r.Get("/conversations", a.ListConversations)
	r.Get("/conversations/{id}", a.GetConversation)
	r.Delete("/conversations/{id}", a.DeleteConversation)
	return r
}

type chatRequest struct {
	ConversationID string `json:"conversation_id"`
	Message        string `json:"message"`
	Lang           string `json:"lang"`
}

// toolCall summarizes one tool invocation on an assistant turn. It is persisted
// (and streamed back to the client) so the UI can show which tools produced a
// message even after a reload.
type toolCall struct {
	Name   string `json:"name"`
	Input  any    `json:"input,omitempty"`
	Output any    `json:"output,omitempty"`
	Ref    string `json:"ref,omitempty"`
	Status string `json:"status"` // "started" | "completed"
}

// POST /api/chat — streams the answer as Server-Sent Events.
func (a *API) Chat(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	if a.g == nil || a.model == "" {
		httpx.WriteError(w, http.StatusServiceUnavailable, "chat is not enabled on this server")
		return
	}
	if !a.limiter.Allow(userID) {
		httpx.WriteError(w, http.StatusTooManyRequests, "too many requests, slow down")
		return
	}

	var req chatRequest
	if err := httpx.DecodeJSON(r, &req); err != nil {
		httpx.WriteError(w, http.StatusBadRequest, "invalid body")
		return
	}
	req.Message = strings.TrimSpace(req.Message)
	if req.Message == "" {
		httpx.WriteError(w, http.StatusBadRequest, "message is required")
		return
	}
	if utf8.RuneCountInString(req.Message) > maxMessageLen {
		httpx.WriteError(w, http.StatusBadRequest, "message is too long")
		return
	}
	if req.ConversationID != "" && uuid.Validate(req.ConversationID) != nil {
		httpx.WriteError(w, http.StatusNotFound, "conversation not found")
		return
	}

	// Ownership + history: a supplied conversation must belong to the caller;
	// otherwise it is created only after a successful answer.
	var history []Message
	if req.ConversationID != "" {
		if _, err := a.repo.GetConversation(r.Context(), userID, req.ConversationID); err != nil {
			if errors.Is(err, ErrNotFound) {
				httpx.WriteError(w, http.StatusNotFound, "conversation not found")
				return
			}
			httpx.WriteError(w, http.StatusInternalServerError, "load conversation failed")
			return
		}
		msgs, err := a.repo.Messages(r.Context(), userID, req.ConversationID)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "load history failed")
			return
		}
		history = msgs
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		httpx.WriteError(w, http.StatusInternalServerError, "streaming unsupported")
		return
	}
	if a.perDay > 0 {
		ok, err := a.repo.TakeQuestion(r.Context(), userID, a.perDay)
		if err != nil {
			httpx.WriteError(w, http.StatusInternalServerError, "count question failed")
			return
		}
		if !ok {
			httpx.WriteJSON(w, http.StatusTooManyRequests, map[string]any{
				"error":       "daily question limit reached",
				"daily_limit": a.perDay,
			})
			return
		}
	}
	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache, no-transform")
	w.Header().Set("Connection", "keep-alive")
	w.WriteHeader(http.StatusOK)

	// Build the model conversation: system + persisted history + new turn.
	messages := make([]*ai.Message, 0, len(history)+1)
	for _, m := range history {
		if m.Role == "assistant" {
			messages = append(messages, ai.NewModelMessage(ai.NewTextPart(m.Content)))
		} else {
			messages = append(messages, ai.NewUserMessage(ai.NewTextPart(m.Content)))
		}
	}
	messages = append(messages, ai.NewUserMessage(ai.NewTextPart(req.Message)))

	// The request context already carries the authenticated userID (set by the
	// auth middleware), so tools can scope by user without extra wiring.
	streamed := false
	toolCalls := []toolCall{}
	opts := []ai.GenerateOption{
		ai.WithSystem(systemPrompt + languagePrompt(req.Lang)),
		ai.WithMessages(messages...),
		ai.WithTools(a.tools...),
		ai.WithModelName(a.model),
		ai.WithMaxTurns(a.maxTurns),
		// Gemini's own config type: another provider needs its own here.
		ai.WithConfig(&genai.GenerateContentConfig{MaxOutputTokens: int32(a.maxTokens)}),
		ai.WithStreaming(func(_ context.Context, chunk *ai.ModelResponseChunk) error {
			if t := chunk.Text(); t != "" {
				streamed = true
				sse(w, flusher, "token", map[string]string{"text": t})
			}
			for _, p := range chunk.Content {
				if p.IsToolRequest() && p.ToolRequest != nil {
					toolCalls = append(toolCalls, toolCall{
						Name:   p.ToolRequest.Name,
						Input:  p.ToolRequest.Input,
						Ref:    p.ToolRequest.Ref,
						Status: "started",
					})
					sse(w, flusher, "tool_start", map[string]any{
						"name":  p.ToolRequest.Name,
						"input": p.ToolRequest.Input,
						"ref":   p.ToolRequest.Ref,
					})
				}
				if p.IsToolResponse() && p.ToolResponse != nil {
					for i := range toolCalls {
						if toolCalls[i].Ref == p.ToolResponse.Ref {
							toolCalls[i].Output = p.ToolResponse.Output
							toolCalls[i].Status = "completed"
							break
						}
					}
					sse(w, flusher, "tool_end", map[string]any{
						"name":   p.ToolResponse.Name,
						"output": p.ToolResponse.Output,
						"ref":    p.ToolResponse.Ref,
					})
				}
			}
			return nil
		}),
	}

	// Retry transient upstream errors (503/UNAVAILABLE/429) with backoff, but
	// only while nothing has been streamed yet — once tokens are on the wire a
	// retry would duplicate them.
	var resp *ai.ModelResponse
	var err error
	for attempt := 0; ; attempt++ {
		resp, err = genkit.Generate(r.Context(), a.g, opts...)
		if err == nil || streamed || attempt >= maxChatRetries || !isTransient(err) {
			break
		}
		slog.Warn("chat generate transient error; retrying", "attempt", attempt+1, "error", err)
		time.Sleep(time.Duration(700<<attempt) * time.Millisecond)
	}
	if err != nil {
		// Nothing is persisted on failure, so a retry re-asks cleanly.
		slog.Error("chat generate failed", "error", err, "model", a.model)
		// A reader who hangs up has still spent the question: the model ran.
		if a.perDay > 0 && !streamed && r.Context().Err() == nil {
			if rerr := a.repo.ReturnQuestion(r.Context(), userID); rerr != nil {
				slog.Error("return chat question", "error", rerr)
			}
		}
		msg := "the assistant could not answer"
		if isTransient(err) {
			msg = "the assistant is busy right now, please try again"
		}
		sse(w, flusher, "error", map[string]string{"message": msg})
		return
	}

	// Persist only on clean completion: create the conversation if this was a
	// new thread, then store the user turn and the assistant turn.
	convID := req.ConversationID
	if convID == "" {
		conv, cerr := a.repo.CreateConversation(r.Context(), userID, title(req.Message))
		if cerr != nil {
			sse(w, flusher, "error", map[string]string{"message": "could not save conversation"})
			return
		}
		convID = conv.ID
	}
	if _, err := a.repo.AddMessage(r.Context(), convID, "user", req.Message, nil); err != nil {
		sse(w, flusher, "error", map[string]string{"message": "could not save message"})
		return
	}
	answer := resp.Text()
	msg, err := a.repo.AddMessage(r.Context(), convID, "assistant", answer,
		map[string]any{"model": a.model, "toolCalls": toolCalls})
	if err != nil {
		sse(w, flusher, "error", map[string]string{"message": "could not save answer"})
		return
	}

	sse(w, flusher, "done", map[string]any{
		"conversation_id": convID,
		"message_id":      msg.ID,
		"model":           a.model,
		"toolCalls":       toolCalls,
	})
}

// title derives a short conversation title from the first user message.
func title(msg string) string {
	msg = strings.TrimSpace(msg)
	runes := []rune(msg)
	if len(runes) > 60 {
		return strings.TrimSpace(string(runes[:60])) + "…"
	}
	return msg
}

// --- conversation history endpoints ---

func (a *API) ListConversations(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	convs, err := a.repo.ListConversations(r.Context(), userID)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "list failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"conversations": convs})
}

func (a *API) GetConversation(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	id := chi.URLParam(r, "id")
	if uuid.Validate(id) != nil {
		httpx.WriteError(w, http.StatusNotFound, "conversation not found")
		return
	}
	conv, err := a.repo.GetConversation(r.Context(), userID, id)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			httpx.WriteError(w, http.StatusNotFound, "conversation not found")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "load failed")
		return
	}
	msgs, err := a.repo.Messages(r.Context(), userID, id)
	if err != nil {
		httpx.WriteError(w, http.StatusInternalServerError, "load messages failed")
		return
	}
	httpx.WriteJSON(w, http.StatusOK, map[string]any{"conversation": conv, "messages": msgs})
}

func (a *API) DeleteConversation(w http.ResponseWriter, r *http.Request) {
	userID, ok := auth.UserIDFromContext(r.Context())
	if !ok {
		httpx.WriteError(w, http.StatusUnauthorized, "unauthenticated")
		return
	}
	id := chi.URLParam(r, "id")
	if uuid.Validate(id) != nil {
		httpx.WriteError(w, http.StatusNotFound, "conversation not found")
		return
	}
	if err := a.repo.DeleteConversation(r.Context(), userID, id); err != nil {
		if errors.Is(err, ErrNotFound) {
			httpx.WriteError(w, http.StatusNotFound, "conversation not found")
			return
		}
		httpx.WriteError(w, http.StatusInternalServerError, "delete failed")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// sse writes one Server-Sent Event frame and flushes it.
func sse(w http.ResponseWriter, f http.Flusher, event string, data any) {
	b, _ := json.Marshal(data)
	_, _ = fmt.Fprintf(w, "event: %s\ndata: %s\n\n", event, b)
	f.Flush()
}
