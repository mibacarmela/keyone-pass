package crypto

import (
	"bytes"
	"encoding/json"
	"testing"
)

type recordPayload struct {
	Title    string `json:"title"`
	Username string `json:"username"`
	Password string `json:"password"`
	Notes    string `json:"notes"`
}

func TestRecordRoundTripAndUniqueness(t *testing.T) {
	key := make([]byte, 32)
	if _, err := randRead(key); err != nil {
		t.Fatal(err)
	}
	plain, _ := json.Marshal(recordPayload{Title: "Email", Username: "a@example.com", Password: "s3cret!", Notes: "work"})
	a, err := EncryptRecord(key, plain)
	if err != nil {
		t.Fatalf("EncryptRecord: %v", err)
	}
	b, err := EncryptRecord(key, plain)
	if err != nil {
		t.Fatalf("EncryptRecord: %v", err)
	}
	if bytes.Equal(a, b) {
		t.Fatal("two encryptions of same plaintext must differ")
	}
	out, err := DecryptRecord(key, a)
	if err != nil {
		t.Fatalf("DecryptRecord: %v", err)
	}
	if !bytes.Equal(out, plain) {
		t.Fatal("round trip mismatch")
	}
}

func TestDecryptRecordRejectsTampering(t *testing.T) {
	key := make([]byte, 32)
	randRead(key)
	enc, _ := EncryptRecord(key, []byte(`{"title":"A"}`))
	enc[len(enc)-1] ^= 1
	if _, err := DecryptRecord(key, enc); err == nil {
		t.Fatal("expected authentication failure")
	}
}

func TestDecryptRecordRejectsMalformedEnvelope(t *testing.T) {
	key := make([]byte, 32)
	if _, err := DecryptRecord(key, []byte("short")); err == nil {
		t.Fatal("expected malformed envelope error")
	}
}

func TestGeneratePasswordConstraints(t *testing.T) {
	p, err := GeneratePassword(20, true, true, true, false)
	if err != nil {
		t.Fatalf("GeneratePassword: %v", err)
	}
	if len(p) != 20 {
		t.Fatalf("len=%d want 20", len(p))
	}
	if !bytes.ContainsAny([]byte(p), "abcdefghijklmnopqrstuvwxyz") ||
		!bytes.ContainsAny([]byte(p), "ABCDEFGHIJKLMNOPQRSTUVWXYZ") ||
		!bytes.ContainsAny([]byte(p), "0123456789") {
		t.Fatal("generated password missing required class")
	}
}

func TestPasswordStrengthFindsWeakAndReused(t *testing.T) {
	items := []PasswordFinding{
		{ID: "1", Password: "password"},
		{ID: "2", Password: "password"},
		{ID: "3", Password: "Tr0ub4dor&3-correct-horse-battery"},
	}
	findings := AnalyzePasswords(items)
	if len(findings.Weak) != 2 {
		t.Fatalf("weak=%d want 2", len(findings.Weak))
	}
	if len(findings.Reused) != 2 {
		t.Fatalf("reused=%d want 2", len(findings.Reused))
	}
}
