package crypto

import (
	"bytes"
	"encoding/binary"
	"testing"
)

func TestDecryptRecordRejectsWrongVersionEnvelope(t *testing.T) {
	key := make([]byte, 32)
	if _, err := randRead(key); err != nil {
		t.Fatal(err)
	}
	enc, err := EncryptRecord(key, []byte(`{"title":"ok"}`))
	if err != nil {
		t.Fatalf("EncryptRecord: %v", err)
	}
	// Flip version from 1 to 2 while keeping magic/payload intact.
	bad := bytes.Clone(enc)
	binary.LittleEndian.PutUint32(bad[4:8], 2)

	_, err = DecryptRecord(key, bad)
	if err != ErrUnsupportedVersion {
		t.Fatalf("expected ErrUnsupportedVersion, got %v", err)
	}
}

func TestRecordAndVerifierContextSeparation(t *testing.T) {
	vaultKey := make([]byte, 32)
	if _, err := randRead(vaultKey); err != nil {
		t.Fatal(err)
	}

	recordK, err := deriveSubKey(vaultKey, "keyone-pass/record/v1")
	if err != nil {
		t.Fatalf("derive record key: %v", err)
	}
	defer zero(recordK)
	verifierK, err := deriveSubKey(vaultKey, "keyone-pass/verifier/v1")
	if err != nil {
		t.Fatalf("derive verifier key: %v", err)
	}
	defer zero(verifierK)
	if bytes.Equal(recordK, verifierK) {
		t.Fatal("record and verifier subkeys must differ")
	}

	// A record envelope must not decrypt when its sealed payload is interpreted
	// under verifier context (different key + different AAD).
	plain := []byte(`{"title":"Email","password":"s3cret!"}`)
	env, err := EncryptRecord(vaultKey, plain)
	if err != nil {
		t.Fatalf("EncryptRecord: %v", err)
	}
	sealedPayload := env[8:] // strip magic+version
	if _, err := open(verifierK, sealedPayload, verifierAAD(VaultFormatVersion)); err == nil {
		t.Fatal("verifier key/AAD must not open record payload")
	}
	// Same key but wrong AAD must also fail (AAD separation).
	if _, err := open(recordK, sealedPayload, verifierAAD(VaultFormatVersion)); err == nil {
		t.Fatal("record key with verifier AAD must not open record payload")
	}

	// Conversely, a verifier-style sealed value must not be accepted as a record.
	verifierSealed, err := seal(verifierK, []byte("keyone-pass-verified"), verifierAAD(VaultFormatVersion))
	if err != nil {
		t.Fatalf("seal verifier: %v", err)
	}
	forged := make([]byte, 0, 8+len(verifierSealed))
	forged = append(forged, recordMagic[:]...)
	ver := make([]byte, 4)
	binary.LittleEndian.PutUint32(ver, 1)
	forged = append(forged, ver...)
	forged = append(forged, verifierSealed...)
	if _, err := DecryptRecord(vaultKey, forged); err == nil {
		t.Fatal("DecryptRecord must reject verifier-context sealed payload")
	}
}

func TestGeneratePasswordUniqueness(t *testing.T) {
	const n = 20
	seen := make(map[string]struct{}, n)
	for i := 0; i < n; i++ {
		p, err := GeneratePassword(24, true, true, true, false)
		if err != nil {
			t.Fatalf("GeneratePassword: %v", err)
		}
		seen[p] = struct{}{}
	}
	if len(seen) < 2 {
		t.Fatalf("expected generated passwords to be unique, got %d distinct out of %d", len(seen), n)
	}
}
