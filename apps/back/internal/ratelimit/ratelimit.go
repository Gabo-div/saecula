// Package ratelimit throttles a caller identified by an opaque string key:
// the chat endpoint keys on user ID, the public MCP endpoint on API key ID, the
// auth endpoints on client IP.
package ratelimit

import (
	"sync"
	"time"
)

// Window is a per-process sliding one-minute window.
//
// In-memory only — correct for a single instance; a replicated backend needs a
// shared store (Redis) behind this same Allow method.
type Window struct {
	mu        sync.Mutex
	perMin    int
	hits      map[string][]time.Time
	lastSweep time.Time
	now       func() time.Time // injected clock so expiry is testable
}

// New returns a window allowing perMin hits per key per minute. A perMin of
// zero or less disables limiting.
func New(perMin int) *Window {
	return &Window{perMin: perMin, hits: map[string][]time.Time{}, now: time.Now}
}

// Allow records a hit for key and reports whether it stays within the limit.
func (w *Window) Allow(key string) bool {
	if w.perMin <= 0 {
		return true
	}
	w.mu.Lock()
	defer w.mu.Unlock()

	now := w.now()
	cutoff := now.Add(-time.Minute)
	w.sweep(now, cutoff)

	kept := w.hits[key][:0]
	for _, t := range w.hits[key] {
		if t.After(cutoff) {
			kept = append(kept, t)
		}
	}
	if len(kept) >= w.perMin {
		w.hits[key] = kept
		return false
	}
	w.hits[key] = append(kept, now)
	return true
}

// sweep drops keys with no hit inside the window, at most once a minute.
// Anonymous callers choose their own keys, so without it the map only grows.
func (w *Window) sweep(now, cutoff time.Time) {
	if now.Sub(w.lastSweep) < time.Minute {
		return
	}
	w.lastSweep = now
	for key, hits := range w.hits {
		if len(hits) == 0 || !hits[len(hits)-1].After(cutoff) {
			delete(w.hits, key)
		}
	}
}
