package ratelimit

import (
	"fmt"
	"testing"
	"time"
)

func TestWindowLimitsPerKey(t *testing.T) {
	w := New(2)

	first, second := w.Allow("a"), w.Allow("a")
	if !first || !second {
		t.Fatal("first two hits for a key must be allowed")
	}
	if w.Allow("a") {
		t.Error("third hit exceeded the limit but was allowed")
	}
	if !w.Allow("b") {
		t.Error("a different key must have its own budget")
	}
}

func TestWindowDisabled(t *testing.T) {
	w := New(0)
	for i := 0; i < 100; i++ {
		if !w.Allow("a") {
			t.Fatalf("perMin=0 must disable limiting, blocked at hit %d", i)
		}
	}
}

func TestWindowForgetsIdleKeys(t *testing.T) {
	now := time.Date(2026, 1, 1, 0, 0, 0, 0, time.UTC)
	w := New(5)
	w.now = func() time.Time { return now }
	for i := range 100 {
		w.Allow(fmt.Sprintf("client-%d", i))
	}

	now = now.Add(2 * time.Minute)
	w.Allow("someone-new")

	if len(w.hits) != 1 {
		t.Fatalf("tracked keys = %d, want only the active one", len(w.hits))
	}
}
