package notifications

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestExpoPushSenderSendsExpectedPayload(t *testing.T) {
	var gotBody []PushMessage
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_ = json.NewDecoder(r.Body).Decode(&gotBody)
		w.WriteHeader(http.StatusOK)
	}))
	defer srv.Close()

	s := NewExpoPushSender()
	s.baseURL = srv.URL

	msgs := []PushMessage{{To: "ExponentPushToken[abc]", Title: "Hi", Body: "there"}}
	if err := s.Send(context.Background(), msgs); err != nil {
		t.Fatalf("Send: %v", err)
	}
	if len(gotBody) != 1 || gotBody[0].To != "ExponentPushToken[abc]" {
		t.Errorf("gotBody = %+v, want %+v", gotBody, msgs)
	}
}

func TestExpoPushSenderNonOKStatus(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusBadRequest)
	}))
	defer srv.Close()

	s := NewExpoPushSender()
	s.baseURL = srv.URL

	if err := s.Send(context.Background(), []PushMessage{{To: "x", Title: "a", Body: "b"}}); err == nil {
		t.Fatal("expected an error on non-2xx response")
	}
}
