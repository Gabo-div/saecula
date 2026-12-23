package admin

import (
	"bytes"
	"encoding/json"
	"errors"
	"regexp"
)

var namePattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_]*$`)

// validName reports whether s is safe to splice into Cypher as a label or a
// relationship type, neither of which can be a query parameter.
func validName(s string) bool { return namePattern.MatchString(s) }

// parseProps decodes node properties keeping integers as int64. Plain
// encoding/json would store every number as a float, and the readers only
// recognize integer chapters and years.
func parseProps(raw json.RawMessage) (map[string]any, error) {
	if len(raw) == 0 {
		return map[string]any{}, nil
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	var v any
	if err := dec.Decode(&v); err != nil {
		return nil, err
	}
	props, ok := v.(map[string]any)
	if !ok {
		return nil, errors.New("props must be a JSON object")
	}
	return numbers(props).(map[string]any), nil
}

func numbers(v any) any {
	switch x := v.(type) {
	case json.Number:
		if i, err := x.Int64(); err == nil {
			return i
		}
		f, _ := x.Float64()
		return f
	case []any:
		for i := range x {
			x[i] = numbers(x[i])
		}
	case map[string]any:
		for k := range x {
			x[k] = numbers(x[k])
		}
	}
	return v
}
