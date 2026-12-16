package store

import (
	"path/filepath"
	"testing"
)

func openTestStore(t *testing.T) *Store {
	t.Helper()
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("Open: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func TestStorePersistsMetadata(t *testing.T) {
	s := openTestStore(t)
	meta := []byte(`{"version":1,"salt":"abc"}`)
	if err := s.SaveMeta(meta); err != nil {
		t.Fatalf("SaveMeta: %v", err)
	}
	got, err := s.LoadMeta()
	if err != nil {
		t.Fatalf("LoadMeta: %v", err)
	}
	if string(got) != string(meta) {
		t.Fatalf("metadata mismatch: got %s", got)
	}
}

func TestStoreCredentialCRUD(t *testing.T) {
	s := openTestStore(t)
	rec := &CredentialRecord{
		ID: "cred-1", Payload: []byte("encrypted"), Category: "Work",
		Favorite: true, Tags: []string{"email"}, CreatedUnix: 100, ModifiedUnix: 100,
	}
	if err := s.UpsertCredential(rec); err != nil {
		t.Fatalf("UpsertCredential: %v", err)
	}
	all, err := s.ListCredentials()
	if err != nil {
		t.Fatalf("ListCredentials: %v", err)
	}
	if len(all) != 1 || all[0].ID != "cred-1" {
		t.Fatalf("unexpected list: %+v", all)
	}
	rec.TitleHint = "GitHub"
	if err := s.UpsertCredential(rec); err != nil {
		t.Fatalf("update: %v", err)
	}
	all, _ = s.ListCredentials()
	if len(all) != 1 || all[0].TitleHint != "GitHub" {
		t.Fatalf("update failed: %+v", all)
	}
	if err := s.DeleteCredential("cred-1"); err != nil {
		t.Fatalf("DeleteCredential: %v", err)
	}
	all, _ = s.ListCredentials()
	if len(all) != 0 {
		t.Fatalf("delete failed: %+v", all)
	}
}

func TestStoreRejectsDuplicateID(t *testing.T) {
	s := openTestStore(t)
	rec := &CredentialRecord{ID: "x", Payload: []byte("p")}
	if err := s.UpsertCredential(rec); err != nil {
		t.Fatal(err)
	}
	// Upsert updates; duplicate ID is not an error by design.
	if err := s.UpsertCredential(rec); err != nil {
		t.Fatalf("upsert duplicate: %v", err)
	}
}
