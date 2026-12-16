package crypto

import (
	"bytes"
	"testing"
)

func TestVaultEnvelopeRoundTrip(t *testing.T) {
	master := []byte("correct horse battery staple")
	v, err := CreateVault(master)
	if err != nil {
		t.Fatalf("CreateVault: %v", err)
	}
	key, err := UnlockVault(v, master)
	if err != nil {
		t.Fatalf("UnlockVault: %v", err)
	}
	if len(key) != 32 {
		t.Fatalf("vault key len = %d, want 32", len(key))
	}
}

func TestUnlockVaultRejectsWrongPassword(t *testing.T) {
	v, err := CreateVault([]byte("right master password"))
	if err != nil {
		t.Fatalf("CreateVault: %v", err)
	}
	if _, err := UnlockVault(v, []byte("wrong master password")); err == nil {
		t.Fatal("expected wrong password error")
	}
}

func TestUnlockVaultRejectsCorruptedMetadata(t *testing.T) {
	v, err := CreateVault([]byte("correct horse battery staple"))
	if err != nil {
		t.Fatalf("CreateVault: %v", err)
	}
	corrupt := bytes.Clone(v.WrappedKey)
	corrupt[len(corrupt)-1] ^= 0xff
	v.WrappedKey = corrupt
	if _, err := UnlockVault(v, []byte("correct horse battery staple")); err == nil {
		t.Fatal("expected corrupted metadata error")
	}
}

func TestNewSaltAndNonceAreUnique(t *testing.T) {
	a, _ := NewSalt()
	b, _ := NewSalt()
	if bytes.Equal(a, b) {
		t.Fatal("salts must be unique")
	}
	n1, _ := newNonce()
	n2, _ := newNonce()
	if bytes.Equal(n1, n2) {
		t.Fatal("nonces must be unique")
	}
}
