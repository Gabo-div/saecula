package notifications

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
)

// PushMessage is one Expo push notification. See
// https://docs.expo.dev/push-notifications/sending-notifications/.
type PushMessage struct {
	To    string `json:"to"`
	Title string `json:"title"`
	Body  string `json:"body"`
}

// ExpoPushSender sends push messages through Expo's push API with a plain
// net/http client — no SDK dependency for one POST call (same shape as
// internal/mailer's ResendMailer). Nothing calls this yet: it exists so a
// future remote-push trigger (liturgical calendar changes, app news) has
// somewhere to send from without another migration or module.
type ExpoPushSender struct {
	client *http.Client
	// baseURL is overridable for tests; defaults to Expo's real API.
	baseURL string
}

func NewExpoPushSender() *ExpoPushSender {
	return &ExpoPushSender{client: &http.Client{}, baseURL: "https://exp.host/--/api/v2/push/send"}
}

func (s *ExpoPushSender) Send(ctx context.Context, messages []PushMessage) error {
	payload, err := json.Marshal(messages)
	if err != nil {
		return fmt.Errorf("marshal expo push payload: %w", err)
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.baseURL, bytes.NewReader(payload))
	if err != nil {
		return fmt.Errorf("build expo push request: %w", err)
	}
	req.Header.Set("Content-Type", "application/json")

	resp, err := s.client.Do(req)
	if err != nil {
		return fmt.Errorf("expo push request: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return fmt.Errorf("expo push: unexpected status %d", resp.StatusCode)
	}
	return nil
}
