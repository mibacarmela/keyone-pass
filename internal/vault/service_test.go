package vault

import (
	"path/filepath"
	"strings"
	"testing"

	"keyone-pass/internal/crypto"
)

func newTestService(t *testing.T) *Service {
	t.Helper()
	s, err := New(filepath.Join(t.TempDir(), "vault.db"))
	if err != nil {
		t.Fatalf("New: %v", err)
	}
	t.Cleanup(func() { s.Close() })
	return s
}

func TestVaultLifecycleAndWrongPassword(t *testing.T) {
	s := newTestService(t)
	if s.IsInitialized() {
		t.Fatal("new vault should not be initialized")
	}
	if err := s.Initialize([]byte("long master password")); err != nil {
		t.Fatalf("Initialize: %v", err)
	}
	if !s.IsInitialized() {
		t.Fatal("vault should be initialized")
	}
	if s.IsUnlocked() {
		t.Fatal("vault should not be unlocked after creation")
	}
	if err := s.Unlock([]byte("wrong password")); err == nil {
		t.Fatal("wrong password accepted")
	}
	if err := s.Unlock([]byte("long master password")); err != nil {
		t.Fatalf("Unlock: %v", err)
	}
	if !s.IsUnlocked() {
		t.Fatal("vault should be unlocked")
	}
	s.LockVault()
	if s.IsUnlocked() {
		t.Fatal("lock failed")
	}
}

func TestCredentialCRUDAndSecretIsolation(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	s.Unlock([]byte("long master password"))

	input := CredentialInput{
		Title: "GitHub", WebsiteURL: "https://github.com", Username: "dev@example.com",
		Password: "SuperSecret!123", Notes: "work account", Category: "Work",
		Tags: []string{"dev"}, Favorite: true,
	}
	created, err := s.CreateCredential(input)
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	if created.Title != "GitHub" || created.Password != "" {
		t.Fatalf("list DTO leaked password: %+v", created)
	}
	list, err := s.ListCredentials(CredentialFilter{})
	if err != nil {
		t.Fatalf("List: %v", err)
	}
	if len(list) != 1 || list[0].Password != "" {
		t.Fatalf("list DTO leaked password: %+v", list)
	}
	detail, err := s.GetCredential(created.ID)
	if err != nil {
		t.Fatalf("Get: %v", err)
	}
	if detail.Password != input.Password {
		t.Fatalf("detail password mismatch")
	}

	input.Title = "GitHub Updated"
	input.Password = "AnotherSecret!456"
	if _, err := s.UpdateCredential(created.ID, input); err != nil {
		t.Fatalf("Update: %v", err)
	}
	detail, _ = s.GetCredential(created.ID)
	if detail.Title != "GitHub Updated" || detail.Password != "AnotherSecret!456" {
		t.Fatalf("update failed: %+v", detail)
	}

	if err := s.DeleteCredential(created.ID); err != nil {
		t.Fatalf("Delete: %v", err)
	}
	list, _ = s.ListCredentials(CredentialFilter{})
	if len(list) != 0 {
		t.Fatalf("delete failed: %+v", list)
	}
}

func TestSearchFavoritesAndAnalytics(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	s.Unlock([]byte("long master password"))

	items := []CredentialInput{
		{Title: "GitHub", Username: "dev@example.com", Password: "password", Category: "Work", Favorite: true},
		{Title: "Gmail", Username: "me@example.com", Password: "password", Category: "Personal"},
		{Title: "Slack", Username: "dev@example.com", Password: "Str0ng!Unique#Passphrase", Category: "Work"},
	}
	for _, in := range items {
		if _, err := s.CreateCredential(in); err != nil {
			t.Fatal(err)
		}
	}

	search, _ := s.ListCredentials(CredentialFilter{Query: "git"})
	if len(search) != 1 || search[0].Title != "GitHub" {
		t.Fatalf("search failed: %+v", search)
	}
	favs, _ := s.ListCredentials(CredentialFilter{FavoritesOnly: true})
	if len(favs) != 1 || !favs[0].Favorite {
		t.Fatalf("favorites failed: %+v", favs)
	}
	cat, _ := s.ListCredentials(CredentialFilter{Category: "Work"})
	if len(cat) != 2 {
		t.Fatalf("category filter failed: %+v", cat)
	}

	dash, err := s.Dashboard()
	if err != nil {
		t.Fatalf("Dashboard: %v", err)
	}
	if dash.TotalCredentials != 3 || dash.Favorites != 1 || dash.SharedCredentials != 0 {
		t.Fatalf("dashboard stats wrong: %+v", dash)
	}
	sec, err := s.SecurityReport()
	if err != nil {
		t.Fatalf("SecurityReport: %v", err)
	}
	if len(sec.Weak) != 2 || len(sec.Reused) != 2 {
		t.Fatalf("security findings wrong: %+v", sec)
	}
}

func TestLockedOperationsRejected(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	if _, err := s.ListCredentials(CredentialFilter{}); err == nil {
		t.Fatal("list succeeded while locked")
	}
	if _, err := s.CreateCredential(CredentialInput{Title: "A", Password: "b"}); err == nil {
		t.Fatal("create succeeded while locked")
	}
}

func TestValidationAndURLNormalization(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	s.Unlock([]byte("long master password"))
	if _, err := s.CreateCredential(CredentialInput{Title: "", Password: "x"}); err == nil {
		t.Fatal("empty title accepted")
	}
	if _, err := s.CreateCredential(CredentialInput{Title: "A", Password: strings.Repeat("x", 2000)}); err == nil {
		t.Fatal("oversized password accepted")
	}
	created, err := s.CreateCredential(CredentialInput{Title: "A", Password: "x", WebsiteURL: "github.com"})
	if err != nil {
		t.Fatalf("Create: %v", err)
	}
	detail, _ := s.GetCredential(created.ID)
	if detail.WebsiteURL != "https://github.com" {
		t.Fatalf("URL normalization failed: %s", detail.WebsiteURL)
	}
}

func TestPersistenceAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "vault.db")
	s1, _ := New(path)
	s1.Initialize([]byte("long master password"))
	s1.Unlock([]byte("long master password"))
	created, err := s1.CreateCredential(CredentialInput{Title: "Persistent", Password: "Secret!123"})
	if err != nil {
		t.Fatal(err)
	}
	s1.Close()

	s2, _ := New(path)
	defer s2.Close()
	if err := s2.Unlock([]byte("long master password")); err != nil {
		t.Fatalf("Unlock after restart: %v", err)
	}
	detail, err := s2.GetCredential(created.ID)
	if err != nil || detail.Password != "Secret!123" {
		t.Fatalf("persistence failed: %+v err=%v", detail, err)
	}
}

func TestSecurityReportUsesCryptoAnalysis(t *testing.T) {
	result := crypto.AnalyzePasswords([]crypto.PasswordFinding{{ID: "1", Password: "123"}})
	if len(result.Weak) != 1 {
		t.Fatal("expected weak finding from crypto analyzer")
	}
}
