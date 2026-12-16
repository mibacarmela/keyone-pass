package store

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"keyone-pass/internal/crypto"
)

func TestStoreMetadataPersistsAfterReopen(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "vault.db")

	s1, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open first: %v", err)
	}
	meta := []byte(`{"version":1,"salt":"persisted","wrappedKey":"abc","verifier":"def"}`)
	if err := s1.SaveMeta(meta); err != nil {
		t.Fatalf("SaveMeta: %v", err)
	}
	if err := s1.Close(); err != nil {
		t.Fatalf("Close first: %v", err)
	}

	s2, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open second: %v", err)
	}
	t.Cleanup(func() { s2.Close() })

	got, err := s2.LoadMeta()
	if err != nil {
		t.Fatalf("LoadMeta after reopen: %v", err)
	}
	if string(got) != string(meta) {
		t.Fatalf("metadata mismatch after reopen: got %q want %q", got, meta)
	}
}

func TestStoreCredentialPayloadEncryptedAtRest(t *testing.T) {
	dir := t.TempDir()
	dbPath := filepath.Join(dir, "vault.db")
	s, err := Open(dbPath)
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { s.Close() })

	secretPassword := "SuperSecret!AtRest-Only-9f3a"
	secretNotes := "TopSecretNotes-AtRest-7c2b"
	plaintext := []byte(`{"title":"Example","username":"u","password":"` + secretPassword + `","notes":"` + secretNotes + `"}`)

	vaultKey := make([]byte, 32)
	for i := range vaultKey {
		vaultKey[i] = byte(i + 1)
	}
	encryptedPayload, err := crypto.EncryptRecord(vaultKey, plaintext)
	if err != nil {
		t.Fatalf("EncryptRecord: %v", err)
	}
	// Sanity: the encrypted payload itself must not contain the secrets.
	if strings.Contains(string(encryptedPayload), secretPassword) || strings.Contains(string(encryptedPayload), secretNotes) {
		t.Fatal("encrypted payload unexpectedly contains plaintext secret")
	}

	rec := &CredentialRecord{
		ID:           "cred-at-rest",
		Payload:      encryptedPayload,
		TitleHint:    "Example",
		Category:     "Work",
		Favorite:     false,
		Tags:         []string{"test"},
		CreatedUnix:  100,
		ModifiedUnix: 100,
	}
	if err := s.UpsertCredential(rec); err != nil {
		t.Fatalf("UpsertCredential: %v", err)
	}
	if err := s.Close(); err != nil {
		t.Fatalf("Close: %v", err)
	}

	// Assert raw DB bytes do not contain the plaintext secrets.
	raw, err := os.ReadFile(dbPath)
	if err != nil {
		t.Fatalf("ReadFile db: %v", err)
	}
	rawStr := string(raw)
	if strings.Contains(rawStr, secretPassword) {
		t.Fatal("raw DB file contains plaintext password")
	}
	if strings.Contains(rawStr, secretNotes) {
		t.Fatal("raw DB file contains plaintext notes")
	}

	// Also confirm the row is actually present (test not vacuous).
	s2, err := Open(dbPath)
	if err != nil {
		t.Fatalf("reopen: %v", err)
	}
	defer s2.Close()
	rows, err := s2.ListCredentials()
	if err != nil {
		t.Fatalf("ListCredentials: %v", err)
	}
	if len(rows) != 1 || rows[0].ID != "cred-at-rest" {
		t.Fatalf("expected stored credential row, got %+v", rows)
	}
}
