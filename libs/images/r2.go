package images

import (
	"bytes"
	"context"
	"fmt"
	"strconv"
	"strings"

	"github.com/minio/minio-go/v7"
	"github.com/minio/minio-go/v7/pkg/credentials"
)

// R2Config holds the credentials to write to the bucket. All from env.
type R2Config struct {
	Endpoint  string // e.g. <accountid>.r2.cloudflarestorage.com, or http://localhost:9000 for a local server
	AccessKey string
	Secret    string
	Bucket    string
}

// Complete tells whether every setting is there.
func (c R2Config) Complete() bool {
	return c.Endpoint != "" && c.AccessKey != "" && c.Secret != "" && c.Bucket != ""
}

// R2 is the bucket the app reads its pictures from.
type R2 struct {
	client *minio.Client
	bucket string
}

func NewR2(cfg R2Config) (*R2, error) {
	host, local := strings.CutPrefix(cfg.Endpoint, "http://")
	client, err := minio.New(host, &minio.Options{
		Creds:  credentials.NewStaticV4(cfg.AccessKey, cfg.Secret, ""),
		Secure: !local,
	})
	if err != nil {
		return nil, fmt.Errorf("r2 client: %w", err)
	}
	return &R2{client: client, bucket: cfg.Bucket}, nil
}

// Publish uploads a copy of the original for every width that it fills, and returns
// their keys by width. The base of the URL is prepended when they are read.
func (r *R2) Publish(ctx context.Context, category, id string, original []byte) (map[string]string, error) {
	srcW, err := imageWidth(original)
	if err != nil {
		return nil, err
	}
	variants := map[string]string{}
	for _, w := range variantWidths {
		if w > srcW {
			continue // never upscale
		}
		data, err := resizeJPEG(original, w)
		if err != nil {
			return nil, fmt.Errorf("@%d: %w", w, err)
		}
		key := objectKey(category, id, w)
		if _, err := r.client.PutObject(ctx, r.bucket, key, bytes.NewReader(data), int64(len(data)),
			minio.PutObjectOptions{ContentType: "image/jpeg"}); err != nil {
			return nil, fmt.Errorf("put %s: %w", key, err)
		}
		variants[strconv.Itoa(w)] = key
	}
	if len(variants) == 0 {
		return nil, fmt.Errorf("source width %dpx fits no variant", srcW)
	}
	return variants, nil
}

func (r *R2) Remove(ctx context.Context, keys ...string) error {
	for _, key := range keys {
		if err := r.client.RemoveObject(ctx, r.bucket, key, minio.RemoveObjectOptions{}); err != nil {
			return fmt.Errorf("remove %s: %w", key, err)
		}
	}
	return nil
}
