package crypto

import (
	"crypto/rand"
	"encoding/base32"
	"errors"
	"strings"
)

var ErrInvalidRecoveryCode = errors.New("invalid recovery code")

func normalizeRecoveryCode(code string) string {
	code = strings.ToUpper(strings.TrimSpace(code))
	code = strings.ReplaceAll(code, "-", "")
	code = strings.ReplaceAll(code, " ", "")
	return code
}

func GenerateRecoveryCode() (string, error) {
	b := make([]byte, 20) // 160 bits
	if _, err := rand.Read(b); err != nil { return "", err }
	enc := base32.StdEncoding.WithPadding(base32.NoPadding).EncodeToString(b)
	// group for readability
	parts := []string{}
	for i := 0; i < len(enc); i += 4 {
		end := i + 4
		if end > len(enc) { end = len(enc) }
		parts = append(parts, enc[i:end])
	}
	return strings.Join(parts, "-"), nil
}

func CreateRecoveryWrap(vaultKey []byte) (code string, salt []byte, wrapped []byte, verifier []byte, err error) {
	code, err = GenerateRecoveryCode()
	if err != nil { return "", nil, nil, nil, err }
	salt, err = NewSalt()
	if err != nil { return "", nil, nil, nil, err }
	params := DefaultKDFParams()
	wrapKey := deriveWrapKey([]byte(normalizeRecoveryCode(code)), salt, params)
	wrapped, err = seal(wrapKey, vaultKey, []byte("keyone-pass/recovery-wrap/v1"))
	zero(wrapKey)
	if err != nil { return "", nil, nil, nil, err }
	vk, err := deriveSubKey(vaultKey, "keyone-pass/recovery-verifier/v1")
	if err != nil { return "", nil, nil, nil, err }
	verifier, err = seal(vk, []byte("keyone-pass-recovery-verified"), []byte("keyone-pass/recovery-verifier/v1"))
	zero(vk)
	if err != nil { return "", nil, nil, nil, err }
	return code, salt, wrapped, verifier, nil
}

func RecoverVaultKey(code string, salt, wrapped, verifier []byte) ([]byte, error) {
	if len(salt) == 0 || len(wrapped) == 0 || len(verifier) == 0 { return nil, ErrInvalidRecoveryCode }
	params := DefaultKDFParams()
	wrapKey := deriveWrapKey([]byte(normalizeRecoveryCode(code)), salt, params)
	vaultKey, err := open(wrapKey, wrapped, []byte("keyone-pass/recovery-wrap/v1"))
	zero(wrapKey)
	if err != nil { return nil, ErrInvalidRecoveryCode }
	vk, err := deriveSubKey(vaultKey, "keyone-pass/recovery-verifier/v1")
	if err != nil { zero(vaultKey); return nil, ErrInvalidRecoveryCode }
	plain, err := open(vk, verifier, []byte("keyone-pass/recovery-verifier/v1"))
	zero(vk)
	if err != nil || string(plain) != "keyone-pass-recovery-verified" {
		zero(vaultKey)
		return nil, ErrInvalidRecoveryCode
	}
	return vaultKey, nil
}

func RewrapWithNewMaster(meta *VaultMetadata, vaultKey []byte, newMaster []byte) (*VaultMetadata, error) {
	if meta == nil { return nil, ErrCorruptedVault }
	if len(newMaster) == 0 { return nil, errors.New("master password required") }
	salt, err := NewSalt()
	if err != nil { return nil, err }
	params := DefaultKDFParams()
	wrapKey := deriveWrapKey(newMaster, salt, params)
	wrapped, err := seal(wrapKey, vaultKey, wrapAAD(meta.Version))
	zero(wrapKey)
	if err != nil { return nil, err }
	verifierKey, err := deriveSubKey(vaultKey, "keyone-pass/verifier/v1")
	if err != nil { return nil, err }
	verifier, err := seal(verifierKey, []byte("keyone-pass-verified"), verifierAAD(meta.Version))
	zero(verifierKey)
	if err != nil { return nil, err }
	updated := *meta
	updated.Salt = salt
	updated.KDF = params
	updated.WrappedKey = wrapped
	updated.Verifier = verifier
	return &updated, nil
}
