package vault

import (
	"strings"
	"testing"
)

func TestInitializeAcceptsMultibyteMasterPasswordWithinCharacterLimit(t *testing.T) {
	s := newTestService(t)

	// 130 Arabic letters are 260 UTF-8 bytes but only 130 characters.
	password := strings.Repeat("ا", 130)
	if err := s.Initialize([]byte(password)); err != nil {
		t.Fatalf("Initialize rejected a %d-character password: %v", len([]rune(password)), err)
	}
	if !s.IsInitialized() {
		t.Fatal("vault should be initialized")
	}
	if err := s.Unlock([]byte(password)); err != nil {
		t.Fatalf("Unlock with the same password: %v", err)
	}
}

func TestInitializeAcceptsPasswordAtUnicodeCharacterLimit(t *testing.T) {
	s := newTestService(t)

	// 256 emoji are 1024 UTF-8 bytes but exactly 256 characters.
	password := strings.Repeat("😀", 256)
	if err := s.Initialize([]byte(password)); err != nil {
		t.Fatalf("Initialize rejected a 256-character password: %v", err)
	}
	if err := s.Unlock([]byte(password)); err != nil {
		t.Fatalf("Unlock with the same password: %v", err)
	}
}
