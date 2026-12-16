//go:build windows

package platform

import "testing"

func TestDPAPIRoundTripCurrentUser(t *testing.T) {
	secret := []byte("keyone-pass test protector")
	protected, err := Protect(secret)
	if err != nil {
		t.Fatalf("Protect: %v", err)
	}
	got, err := Unprotect(protected)
	if err != nil {
		t.Fatalf("Unprotect: %v", err)
	}
	if string(got) != string(secret) {
		t.Fatalf("round trip mismatch")
	}
}
