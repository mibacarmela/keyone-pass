package vault

import (
	"encoding/json"
	"path/filepath"
	"strings"
	"testing"

	"keyone-pass/internal/store"
)

func TestCorruptedCredentialPayloadHandling(t *testing.T) {
	dbPath := filepath.Join(t.TempDir(), "vault.db")
	s, err := New(dbPath)
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(func() { s.Close() })

	if err := s.Initialize([]byte("long master password")); err != nil {
		t.Fatalf("Initialize: %v", err)
	}
	if err := s.Unlock([]byte("long master password")); err != nil {
		t.Fatalf("Unlock: %v", err)
	}

	created, err := s.CreateCredential(CredentialInput{
		Title:    "CorruptMe",
		Username: "user@example.com",
		Password: "Secret!123",
		Category: "Work",
	})
	if err != nil {
		t.Fatalf("CreateCredential: %v", err)
	}

	// Corrupt the stored payload directly in the DB.
	rawStore, err := store.Open(dbPath)
	if err != nil {
		t.Fatalf("open raw store: %v", err)
	}
	rows, err := rawStore.ListCredentials()
	if err != nil {
		rawStore.Close()
		t.Fatalf("ListCredentials: %v", err)
	}
	var target *store.CredentialRecord
	for _, r := range rows {
		if r.ID == created.ID {
			target = r
			break
		}
	}
	if target == nil {
		rawStore.Close()
		t.Fatal("target credential not found in raw store")
	}
	corrupted := append([]byte(nil), target.Payload...)
	if len(corrupted) < 16 {
		rawStore.Close()
		t.Fatalf("payload unexpectedly short: %d", len(corrupted))
	}
	corrupted[len(corrupted)-1] ^= 0xFF
	target.Payload = corrupted
	if err := rawStore.UpsertCredential(target); err != nil {
		rawStore.Close()
		t.Fatalf("UpsertCredential corrupted: %v", err)
	}
	if err := rawStore.Close(); err != nil {
		t.Fatalf("close raw store: %v", err)
	}

	// Re-open service to ensure it reads corrupted data from disk.
	s2, err := New(dbPath)
	if err != nil {
		t.Fatalf("New reopen: %v", err)
	}
	defer s2.Close()
	if err := s2.Unlock([]byte("long master password")); err != nil {
		t.Fatalf("Unlock reopen: %v", err)
	}

	if _, err := s2.GetCredential(created.ID); err == nil {
		t.Fatal("expected error when reading corrupted credential payload")
	}

	// Listing should also surface the corruption rather than silently returning bad data.
	if _, err := s2.ListCredentials(CredentialFilter{}); err == nil {
		t.Fatal("expected error when listing with corrupted credential payload")
	}
}

func TestFavoriteToggleAndDeletionIsolation(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	s.Unlock([]byte("long master password"))

	a, err := s.CreateCredential(CredentialInput{
		Title: "Alpha", Username: "a@example.com", Password: "SecretA!12345",
		Category: "Work", Favorite: false,
	})
	if err != nil {
		t.Fatalf("create A: %v", err)
	}
	b, err := s.CreateCredential(CredentialInput{
		Title: "Beta", Username: "b@example.com", Password: "SecretB!12345",
		Category: "Personal", Favorite: true,
	})
	if err != nil {
		t.Fatalf("create B: %v", err)
	}
	c, err := s.CreateCredential(CredentialInput{
		Title: "Gamma", Username: "c@example.com", Password: "SecretC!12345",
		Category: "Work", Favorite: false,
	})
	if err != nil {
		t.Fatalf("create C: %v", err)
	}

	// Toggle A to favorite.
	if _, err := s.UpdateCredential(a.ID, CredentialInput{
		Title: "Alpha", Username: "a@example.com", Password: "SecretA!12345",
		Category: "Work", Favorite: true,
	}); err != nil {
		t.Fatalf("toggle A favorite on: %v", err)
	}
	// Toggle B to not favorite.
	if _, err := s.UpdateCredential(b.ID, CredentialInput{
		Title: "Beta", Username: "b@example.com", Password: "SecretB!12345",
		Category: "Personal", Favorite: false,
	}); err != nil {
		t.Fatalf("toggle B favorite off: %v", err)
	}

	gotA, err := s.GetCredential(a.ID)
	if err != nil {
		t.Fatalf("Get A: %v", err)
	}
	gotB, err := s.GetCredential(b.ID)
	if err != nil {
		t.Fatalf("Get B: %v", err)
	}
	if !gotA.Favorite {
		t.Fatalf("expected A to be favorite after toggle on, got %+v", gotA)
	}
	if gotB.Favorite {
		t.Fatalf("expected B to be non-favorite after toggle off, got %+v", gotB)
	}

	// Delete B only; A and C must remain intact (deletion isolation).
	if err := s.DeleteCredential(b.ID); err != nil {
		t.Fatalf("Delete B: %v", err)
	}
	if _, err := s.GetCredential(b.ID); err == nil {
		t.Fatal("expected deleted credential B to be not found")
	}
	gotA2, err := s.GetCredential(a.ID)
	if err != nil {
		t.Fatalf("A missing after deleting B: %v", err)
	}
	gotC, err := s.GetCredential(c.ID)
	if err != nil {
		t.Fatalf("C missing after deleting B: %v", err)
	}
	if gotA2.Title != "Alpha" || gotA2.Username != "a@example.com" || gotA2.Password != "SecretA!12345" || !gotA2.Favorite {
		t.Fatalf("A changed after deleting B: %+v", gotA2)
	}
	if gotC.Title != "Gamma" || gotC.Username != "c@example.com" || gotC.Password != "SecretC!12345" || gotC.Favorite {
		t.Fatalf("C changed after deleting B: %+v", gotC)
	}

	list, err := s.ListCredentials(CredentialFilter{})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(list) != 2 {
		t.Fatalf("expected 2 credentials after deleting 1 of 3, got %d", len(list))
	}
	ids := map[string]bool{}
	for _, v := range list {
		ids[v.ID] = true
	}
	if !ids[a.ID] || ids[b.ID] || !ids[c.ID] {
		t.Fatalf("unexpected remaining IDs: %+v", ids)
	}
}

func TestDashboardJSONDoesNotContainPasswords(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	s.Unlock([]byte("long master password"))

	secrets := []string{"DashSecret!Alpha-123", "DashSecret!Beta-456"}
	for i, pw := range secrets {
		_, err := s.CreateCredential(CredentialInput{
			Title:    []string{"Alpha", "Beta"}[i],
			Username: "user@example.com",
			Password: pw,
			Category: "Work",
			Favorite: i == 0,
		})
		if err != nil {
			t.Fatalf("CreateCredential: %v", err)
		}
		// Access one to populate recent.
	}

	// Ensure at least one item is in recent by reading it.
	list, err := s.ListCredentials(CredentialFilter{})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(list) > 0 {
		if _, err := s.GetCredential(list[0].ID); err != nil {
			t.Fatalf("GetCredential to populate recent: %v", err)
		}
	}

	dash, err := s.Dashboard()
	if err != nil {
		t.Fatalf("Dashboard: %v", err)
	}
	if dash.TotalCredentials != 2 {
		t.Fatalf("expected 2 credentials, got %d", dash.TotalCredentials)
	}

	data, err := json.Marshal(dash)
	if err != nil {
		t.Fatalf("Marshal dashboard: %v", err)
	}
	jsonStr := string(data)
	for _, secret := range secrets {
		if strings.Contains(jsonStr, secret) {
			t.Fatalf("dashboard JSON leaked password %q: %s", secret, jsonStr)
		}
	}
	// Also ensure no "password" field carries a non-empty secret-like value in recent items.
	var raw map[string]interface{}
	if err := json.Unmarshal(data, &raw); err != nil {
		t.Fatalf("Unmarshal dashboard: %v", err)
	}
	recent, _ := raw["recent"].([]interface{})
	for _, item := range recent {
		m, _ := item.(map[string]interface{})
		if pw, ok := m["password"].(string); ok && pw != "" {
			t.Fatalf("dashboard recent item contains non-empty password: %v", m)
		}
	}
}
