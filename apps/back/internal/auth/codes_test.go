package auth

import "testing"

func TestGenerateCodeIsSixDigits(t *testing.T) {
	for i := 0; i < 50; i++ {
		code, err := generateCode()
		if err != nil {
			t.Fatalf("generateCode: %v", err)
		}
		if len(code) != 6 {
			t.Fatalf("code %q has length %d, want 6", code, len(code))
		}
		for _, r := range code {
			if r < '0' || r > '9' {
				t.Fatalf("code %q contains non-digit %q", code, r)
			}
		}
	}
}

func TestHashCodeIsDeterministicAndDistinct(t *testing.T) {
	//nolint:staticcheck // intentional: testing determinism of same input
	if hashCode("123456") != hashCode("123456") {
		t.Fatal("hashCode must be deterministic")
	}
	if hashCode("123456") == hashCode("654321") {
		t.Fatal("different codes must hash differently")
	}
}
