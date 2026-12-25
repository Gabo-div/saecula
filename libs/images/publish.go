package images

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strconv"
)

// category chooses the R2 key prefix from an asset's role flags.
func category(a Asset) string {
	switch {
	case a.IsBackground:
		return "backgrounds"
	case a.IsShare:
		return "share"
	case a.SubjectKind == "saint":
		return "saints"
	default:
		return "daily"
	}
}

// needsPublish reports whether a is missing a variant URL for any width in
// variantWidths — i.e. whether it still needs (re)publishing.
func needsPublish(a *Asset) bool {
	for _, w := range variantWidths {
		if a.Variants[strconv.Itoa(w)] == "" {
			return true
		}
	}
	return false
}

func writeManifest(path string, assets []Asset) error {
	out, err := json.MarshalIndent(assets, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(out, '\n'), 0o644)
}

// Publish downloads each not-yet-published asset's source, generates every
// variant width, uploads them to R2 under deterministic keys, and writes the
// manifest back to disk immediately after each asset succeeds. Assets that
// already have every variant URL are skipped. Idempotent: same keys
// overwrite. On a per-asset download/upload error, Publish returns the error;
// assets completed in prior iterations are already persisted on disk, so a
// re-run retries only what's missing.
func Publish(ctx context.Context, cfg R2Config, manifestPath string) error {
	assets, err := LoadManifest(manifestPath)
	if err != nil {
		return err
	}
	r2, err := NewR2(cfg)
	if err != nil {
		return err
	}

	for i := range assets {
		a := &assets[i]
		if !needsPublish(a) {
			fmt.Printf("%s: already published, skipping\n", a.ID)
			continue
		}
		if a.Source == "" {
			return fmt.Errorf("%s: source is required to publish", a.ID)
		}
		original, err := download(ctx, a.Source)
		if err != nil {
			return fmt.Errorf("%s: %w", a.ID, err)
		}
		srcW, err := imageWidth(original)
		if err != nil {
			return fmt.Errorf("%s: %w", a.ID, err)
		}
		// Background/share art must fill the 1200w hero + 1080w share render, so
		// it needs the full width. Profile art (saint portraits) only needs the
		// smallest variant. Either way we never upscale.
		minW := smallestVariantWidth()
		if a.IsBackground || a.IsShare {
			minW = maxVariantWidth()
		}
		if srcW < minW {
			return fmt.Errorf("%s: source width %dpx is below the %dpx minimum for its role — use a larger source",
				a.ID, srcW, minW)
		}
		variants, err := r2.Publish(ctx, category(*a), a.ID, original)
		if err != nil {
			return fmt.Errorf("%s: %w", a.ID, err)
		}
		a.Variants = variants
		if err := writeManifest(manifestPath, assets); err != nil {
			return fmt.Errorf("%s: write manifest: %w", a.ID, err)
		}
		fmt.Printf("%s: published %d variants\n", a.ID, len(variants))
	}

	return nil
}

func download(ctx context.Context, url string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	// Wikimedia requires a descriptive User-Agent on direct file fetches.
	req.Header.Set("User-Agent", "SaeculaImageCurator/1.0 (contact@saecula.app)")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("download %s: status %d", url, resp.StatusCode)
	}
	return io.ReadAll(resp.Body)
}
