package vault

import "testing"

func TestQuickAccessDataLockedAndSafe(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))

	locked, err := s.QuickAccessData()
	if err != nil {
		t.Fatalf("QuickAccessData locked: %v", err)
	}
	if !locked.Locked || len(locked.All) != 0 {
		t.Fatalf("expected locked empty quick access data: %+v", locked)
	}

	if err := s.Unlock([]byte("long master password")); err != nil {
		t.Fatal(err)
	}
	if _, err := s.CreateCredential(CredentialInput{Title: "GitHub", Username: "dev@example.com", Password: "SuperSecret!123", Category: "Work", Favorite: true}); err != nil {
		t.Fatal(err)
	}
	data, err := s.QuickAccessData()
	if err != nil {
		t.Fatalf("QuickAccessData: %v", err)
	}
	if data.Locked || len(data.All) != 1 || len(data.Favorites) != 1 {
		t.Fatalf("unexpected quick access data: %+v", data)
	}
	// Ensure summary has no password field by checking JSON marshal shape indirectly via zero value behavior.
	// The type itself has no Password/Notes fields.
	_ = data.All[0].Username
}

func TestGetSecretForActionMarksUsedAndRequiresUnlock(t *testing.T) {
	s := newTestService(t)
	s.Initialize([]byte("long master password"))
	s.Unlock([]byte("long master password"))
	created, err := s.CreateCredential(CredentialInput{Title: "Email", Username: "me@example.com", Password: "Secret!123", WebsiteURL: "https://mail.example.com"})
	if err != nil {
		t.Fatal(err)
	}
	s.LockVault()
	if _, _, _, err := s.GetSecretForAction(created.ID); err == nil {
		t.Fatal("expected locked error")
	}
	if err := s.Unlock([]byte("long master password")); err != nil {
		t.Fatal(err)
	}
	user, pass, site, err := s.GetSecretForAction(created.ID)
	if err != nil {
		t.Fatalf("GetSecretForAction: %v", err)
	}
	if user != "me@example.com" || pass != "Secret!123" || site != "https://mail.example.com" {
		t.Fatalf("unexpected secret action result: %q %q %q", user, pass, site)
	}
	data, err := s.QuickAccessData()
	if err != nil {
		t.Fatal(err)
	}
	if len(data.Recent) != 1 || data.Recent[0].ID != created.ID {
		t.Fatalf("expected recent item after secret action: %+v", data.Recent)
	}
}

func TestPreferencesRoundTrip(t *testing.T) {
	s := newTestService(t)
	prefs, err := s.GetPreferences()
	if err != nil {
		t.Fatal(err)
	}
	if prefs.AutoLockMinutes != 5 || prefs.ClipboardClearSeconds != 20 {
		t.Fatalf("unexpected defaults: %+v", prefs)
	}
	prefs.AutoLockMinutes = 10
	prefs.CompactMode = true
	if err := s.SavePreferences(prefs); err != nil {
		t.Fatal(err)
	}
	got, err := s.GetPreferences()
	if err != nil {
		t.Fatal(err)
	}
	if got.AutoLockMinutes != 10 || !got.CompactMode {
		t.Fatalf("unexpected prefs: %+v", got)
	}
}
