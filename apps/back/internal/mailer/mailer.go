// Package mailer sends transactional emails (verification/reset codes).
package mailer

import (
	"context"
	"log/slog"
)

// Mailer sends a plain-text or HTML email. Injected into internal/auth so
// handlers never talk to a concrete provider.
type Mailer interface {
	Send(ctx context.Context, to, subject, body string) error
}

// LoggingMailer is the dev fallback used when no provider is configured: it
// logs the email instead of sending it, so verify/reset flows still work
// locally without a real Resend account.
type LoggingMailer struct{}

func NewLoggingMailer() *LoggingMailer { return &LoggingMailer{} }

var _ Mailer = (*LoggingMailer)(nil)

func (m *LoggingMailer) Send(_ context.Context, to, subject, body string) error {
	slog.Info("mailer: no provider configured, logging email", "to", to, "subject", subject, "body", body)
	return nil
}
