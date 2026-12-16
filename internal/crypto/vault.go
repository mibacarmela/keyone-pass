// Package crypto implements KeyOne Pass versioned envelope encryption.
// All cryptographic operations use maintained Go standard/x/crypto primitives.
package crypto

import (
	"crypto/aes"
	"crypto/cipher"
	"crypto/rand"
	"errors"
	"fmt"

	"golang.org/x/crypto/argon2"
	"golang.org/x/crypto/hkdf"
	"crypto/sha256"
)

const (
	VaultFormatVersion = 1
	keyLength          = 32
	saltLength         = 16
	nonceLength        = 12
)

var (
	ErrInvalidPassword    = errors.New("invalid master password")
	ErrCorruptedVault     = errors.New("vault metadata is corrupted")
	ErrUnsupportedVersion = errors.New("unsupported vault format version")
)

type KDFParams struct {
	Time    uint32 `json:"time"`
	Memory  uint32 `json:"memory"`
	Threads uint8  `json:"threads"`
}

type VaultMetadata struct {
	Version            uint32    `json:"version"`
	Salt               []byte    `json:"salt"`
	KDF                KDFParams `json:"kdf"`
	WrappedKey         []byte    `json:"wrappedKey"`
	Verifier           []byte    `json:"verifier"`
	DPAPIProtector     []byte    `json:"dpapiProtector,omitempty"`
	RecoverySalt       []byte    `json:"recoverySalt,omitempty"`
	RecoveryWrappedKey []byte    `json:"recoveryWrappedKey,omitempty"`
	RecoveryVerifier   []byte    `json:"recoveryVerifier,omitempty"`
}

func DefaultKDFParams() KDFParams {
	return KDFParams{Time: 3, Memory: 64 * 1024, Threads: 4}
}

func NewSalt() ([]byte, error) {
	b := make([]byte, saltLength)
	if _, err := rand.Read(b); err != nil {
		return nil, err
	}
	return b, nil
}

func newNonce() ([]byte, error) {
	b := make([]byte, nonceLength)
	if _, err := rand.Read(b); err != nil {
		return nil, err
	}
	return b, nil
}

func deriveWrapKey(password, salt []byte, p KDFParams) []byte {
	return argon2.IDKey(password, salt, p.Time, p.Memory, p.Threads, keyLength)
}

func deriveSubKey(vaultKey []byte, info string) ([]byte, error) {
	out := make([]byte, keyLength)
	r := hkdf.New(sha256.New, vaultKey, nil, []byte(info))
	if _, err := readFull(r, out); err != nil {
		return nil, err
	}
	return out, nil
}

func readFull(r interface{ Read([]byte) (int, error) }, b []byte) (int, error) {
	total := 0
	for total < len(b) {
		n, err := r.Read(b[total:])
		total += n
		if err != nil {
			return total, err
		}
	}
	return total, nil
}

func seal(key, plaintext, aad []byte) ([]byte, error) {
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce, err := newNonce()
	if err != nil {
		return nil, err
	}
	out := make([]byte, 0, len(nonce)+len(plaintext)+gcm.Overhead())
	out = append(out, nonce...)
	out = gcm.Seal(out, nonce, plaintext, aad)
	return out, nil
}

func open(key, payload, aad []byte) ([]byte, error) {
	if len(payload) < nonceLength {
		return nil, ErrCorruptedVault
	}
	block, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	gcm, err := cipher.NewGCM(block)
	if err != nil {
		return nil, err
	}
	nonce, ciphertext := payload[:nonceLength], payload[nonceLength:]
	return gcm.Open(nil, nonce, ciphertext, aad)
}

func wrapAAD(version uint32) []byte {
	return []byte(fmt.Sprintf("keyone-pass/vault-wrap/v%d", version))
}

func verifierAAD(version uint32) []byte {
	return []byte(fmt.Sprintf("keyone-pass/vault-verifier/v%d", version))
}

// CreateVault creates version-1 encrypted vault metadata from a master password.
func CreateVault(master []byte) (*VaultMetadata, error) {
	if len(master) == 0 {
		return nil, errors.New("master password required")
	}
	salt, err := NewSalt()
	if err != nil {
		return nil, err
	}
	vaultKey := make([]byte, keyLength)
	if _, err := rand.Read(vaultKey); err != nil {
		return nil, err
	}
	params := DefaultKDFParams()
	wrapKey := deriveWrapKey(master, salt, params)
	wrapped, err := seal(wrapKey, vaultKey, wrapAAD(VaultFormatVersion))
	zero(wrapKey)
	if err != nil {
		zero(vaultKey)
		return nil, err
	}
	verifierKey, err := deriveSubKey(vaultKey, "keyone-pass/verifier/v1")
	if err != nil {
		zero(vaultKey)
		return nil, err
	}
	verifier, err := seal(verifierKey, []byte("keyone-pass-verified"), verifierAAD(VaultFormatVersion))
	zero(verifierKey)
	if err != nil {
		zero(vaultKey)
		return nil, err
	}
	return &VaultMetadata{
		Version:    VaultFormatVersion,
		Salt:       salt,
		KDF:        params,
		WrappedKey: wrapped,
		Verifier:   verifier,
	}, nil
}

// UnlockVault validates a master password and returns an unwrapped vault key.
func UnlockVault(meta *VaultMetadata, master []byte) ([]byte, error) {
	if meta == nil {
		return nil, ErrCorruptedVault
	}
	if meta.Version != VaultFormatVersion {
		return nil, ErrUnsupportedVersion
	}
	if len(meta.Salt) != saltLength || len(meta.WrappedKey) <= nonceLength || len(meta.Verifier) <= nonceLength {
		return nil, ErrCorruptedVault
	}
	wrapKey := deriveWrapKey(master, meta.Salt, meta.KDF)
	vaultKey, err := open(wrapKey, meta.WrappedKey, wrapAAD(meta.Version))
	zero(wrapKey)
	if err != nil {
		return nil, ErrInvalidPassword
	}
	verifierKey, err := deriveSubKey(vaultKey, "keyone-pass/verifier/v1")
	if err != nil {
		zero(vaultKey)
		return nil, ErrCorruptedVault
	}
	plaintext, err := open(verifierKey, meta.Verifier, verifierAAD(meta.Version))
	zero(verifierKey)
	if err != nil || string(plaintext) != "keyone-pass-verified" {
		zero(vaultKey)
		return nil, ErrInvalidPassword
	}
	return vaultKey, nil
}

func zero(b []byte) {
	for i := range b {
		b[i] = 0
	}
}
