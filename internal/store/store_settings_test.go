package store

import "testing"

func TestStoreSettingsRoundTrip(t *testing.T) {
	s := openTestStore(t)
	value, ok, err := s.GetSetting("quick_access")
	if err != nil {
		t.Fatalf("GetSetting: %v", err)
	}
	if ok || value != "" {
		t.Fatalf("expected missing setting, got ok=%v value=%q", ok, value)
	}
	if err := s.SetSetting("quick_access", `{"enabled":true}`); err != nil {
		t.Fatalf("SetSetting: %v", err)
	}
	value, ok, err = s.GetSetting("quick_access")
	if err != nil {
		t.Fatalf("GetSetting: %v", err)
	}
	if !ok || value != `{"enabled":true}` {
		t.Fatalf("unexpected setting: ok=%v value=%q", ok, value)
	}
	if err := s.SetSetting("quick_access", `{"enabled":false}`); err != nil {
		t.Fatalf("SetSetting update: %v", err)
	}
	value, ok, _ = s.GetSetting("quick_access")
	if !ok || value != `{"enabled":false}` {
		t.Fatalf("unexpected updated setting: ok=%v value=%q", ok, value)
	}
}

func TestStoreSettingRequiresKey(t *testing.T) {
	s := openTestStore(t)
	if err := s.SetSetting("", "x"); err == nil {
		t.Fatal("expected error for empty key")
	}
}
