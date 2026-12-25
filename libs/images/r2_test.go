package images

import (
	"bytes"
	"context"
	"image"
	"image/color"
	"image/jpeg"
	"image/png"
	"io"
	"maps"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

// bucket is an S3 server that keeps what it is sent.
func bucket(t *testing.T) (*R2, map[string][]byte) {
	t.Helper()
	objects := map[string][]byte{}
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		key := strings.TrimPrefix(r.URL.Path, "/art/")
		switch {
		case r.URL.Query().Has("location"):
			_, _ = io.WriteString(w, `<LocationConstraint xmlns="http://s3.amazonaws.com/doc/2006-03-01/"></LocationConstraint>`)
		case r.Method == http.MethodPut:
			body, _ := io.ReadAll(r.Body)
			objects[key] = body
			w.Header().Set("ETag", `"x"`)
		case r.Method == http.MethodDelete:
			delete(objects, key)
			w.WriteHeader(http.StatusNoContent)
		}
	}))
	t.Cleanup(server.Close)
	r2, err := NewR2(R2Config{Endpoint: server.URL, AccessKey: "key", Secret: "secret", Bucket: "art"})
	if err != nil {
		t.Fatal(err)
	}
	return r2, objects
}

func TestR2PublishesEveryWidthThatTheOriginalFills(t *testing.T) {
	r2, objects := bucket(t)
	variants, err := r2.Publish(context.Background(), "daily", "emmaus", sampleJPEG(1600, 800))
	if err != nil {
		t.Fatal(err)
	}
	want := map[string]string{"1200": "daily/emmaus-1200.jpg", "600": "daily/emmaus-600.jpg"}
	if !maps.Equal(variants, want) || len(objects) != 2 {
		t.Fatalf("variants = %v with %d objects, want %v", variants, len(objects), want)
	}

	small, err := r2.Publish(context.Background(), "daily", "small", sampleJPEG(700, 700))
	if err != nil {
		t.Fatal(err)
	}
	if !maps.Equal(small, map[string]string{"600": "daily/small-600.jpg"}) {
		t.Fatalf("a 700px original must not be made larger: %v", small)
	}
	if _, err := r2.Publish(context.Background(), "daily", "tiny", sampleJPEG(300, 300)); err == nil {
		t.Fatal("an original that fills no width must be refused")
	}
}

func TestR2RemovesPictures(t *testing.T) {
	r2, objects := bucket(t)
	if _, err := r2.Publish(context.Background(), "daily", "emmaus", sampleJPEG(1600, 800)); err != nil {
		t.Fatal(err)
	}
	if err := r2.Remove(context.Background(), "daily/emmaus-1200.jpg", "daily/emmaus-600.jpg"); err != nil {
		t.Fatal(err)
	}
	if len(objects) != 0 {
		t.Fatalf("%d objects are left", len(objects))
	}
}

func TestSize(t *testing.T) {
	w, h, err := Size(sampleJPEG(800, 600))
	if err != nil || w != 800 || h != 600 {
		t.Fatalf("Size = %d x %d, %v", w, h, err)
	}
	if _, _, err := Size([]byte("not a picture")); err == nil {
		t.Fatal("text is not a picture")
	}
}

// JPEG has no transparency: what is see-through in the original would come out black.
func TestTransparentPartsBecomeWhite(t *testing.T) {
	var original bytes.Buffer
	if err := png.Encode(&original, image.NewNRGBA(image.Rect(0, 0, 800, 800))); err != nil {
		t.Fatal(err)
	}
	out, err := resizeJPEG(original.Bytes(), 600)
	if err != nil {
		t.Fatal(err)
	}
	img, err := jpeg.Decode(bytes.NewReader(out))
	if err != nil {
		t.Fatal(err)
	}
	if gray := color.GrayModel.Convert(img.At(300, 300)).(color.Gray).Y; gray < 250 {
		t.Fatalf("a transparent pixel came out with a brightness of %d", gray)
	}
}
