package crypto

import (
	"bytes"
	"crypto/rand"
	"encoding/binary"
	"errors"
	"math/big"
	"strings"
	"unicode"
)

var (
	ErrMalformedRecord = errors.New("malformed encrypted record")
	ErrRecordAuth      = errors.New("record authentication failed")
)

var recordMagic = [4]byte{'K', 'O', 'P', '1'}

func randRead(b []byte) (int, error) { return rand.Read(b) }

func recordKey(vaultKey []byte) ([]byte, error) {
	return deriveSubKey(vaultKey, "keyone-pass/record/v1")
}

func recordAAD(version uint32) []byte {
	return []byte("keyone-pass/record/v1")
}

// EncryptRecord seals a serialized record under a HKDF-derived record key.
func EncryptRecord(vaultKey, plaintext []byte) ([]byte, error) {
	key, err := recordKey(vaultKey)
	if err != nil {
		return nil, err
	}
	defer zero(key)
	sealed, err := seal(key, plaintext, recordAAD(1))
	if err != nil {
		return nil, err
	}
	out := make([]byte, 0, len(recordMagic)+4+len(sealed))
	out = append(out, recordMagic[:]...)
	ver := make([]byte, 4)
	binary.LittleEndian.PutUint32(ver, 1)
	out = append(out, ver...)
	out = append(out, sealed...)
	return out, nil
}

// DecryptRecord authenticates and opens a versioned encrypted record.
func DecryptRecord(vaultKey, envelope []byte) ([]byte, error) {
	if len(envelope) < len(recordMagic)+4+nonceLength || !bytes.Equal(envelope[:4], recordMagic[:]) {
		return nil, ErrMalformedRecord
	}
	version := binary.LittleEndian.Uint32(envelope[4:8])
	if version != 1 {
		return nil, ErrUnsupportedVersion
	}
	key, err := recordKey(vaultKey)
	if err != nil {
		return nil, err
	}
	defer zero(key)
	plaintext, err := open(key, envelope[8:], recordAAD(version))
	if err != nil {
		return nil, ErrRecordAuth
	}
	return plaintext, nil
}

const (
	lowerChars = "abcdefghijkmnopqrstuvwxyz"
	upperChars = "ABCDEFGHJKLMNPQRSTUVWXYZ"
	digitChars = "23456789"
	symbolChars = "!@#$%^&*()-_=+[]{}"
)

// GeneratePassword creates a cryptographically secure password with optional classes.
func GeneratePassword(length int, upper, digits, symbols, excludeAmbiguous bool) (string, error) {
	if length < 4 || length > 256 {
		return "", errors.New("password length must be between 4 and 256")
	}
	classes := []string{lowerChars}
	if upper {
		classes = append(classes, upperChars)
	}
	if digits {
		classes = append(classes, digitChars)
	}
	if symbols {
		classes = append(classes, symbolChars)
	}
	alphabet := strings.Join(classes, "")
	if excludeAmbiguous {
		alphabet = strings.Map(func(r rune) rune {
			if strings.ContainsRune("lI1Oo0", r) {
				return -1
			}
			return r
		}, alphabet)
	}
	out := make([]byte, 0, length)
	for i, class := range classes {
		if i >= length {
			break
		}
		c, err := secureChoice(class)
		if err != nil {
			return "", err
		}
		out = append(out, c)
	}
	for len(out) < length {
		c, err := secureChoice(alphabet)
		if err != nil {
			return "", err
		}
		out = append(out, c)
	}
	if err := secureShuffle(out); err != nil {
		return "", err
	}
	return string(out), nil
}

func secureChoice(set string) (byte, error) {
	if set == "" {
		return 0, errors.New("empty character set")
	}
	n, err := rand.Int(rand.Reader, big.NewInt(int64(len(set))))
	if err != nil {
		return 0, err
	}
	return set[n.Int64()], nil
}

func secureShuffle(b []byte) error {
	for i := len(b) - 1; i > 0; i-- {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(i+1)))
		if err != nil {
			return err
		}
		j := n.Int64()
		b[i], b[j] = b[j], b[i]
	}
	return nil
}

type PasswordFinding struct {
	ID       string
	Password string
}

type PasswordAnalysis struct {
	Weak   []string
	Reused []string
}

// AnalyzePasswords computes local-only weak/reuse findings.
func AnalyzePasswords(items []PasswordFinding) PasswordAnalysis {
	var result PasswordAnalysis
	counts := make(map[string][]string)
	for _, item := range items {
		p := item.Password
		if p == "" {
			continue
		}
		counts[p] = append(counts[p], item.ID)
		if scorePassword(p) < 45 {
			result.Weak = append(result.Weak, item.ID)
		}
	}
	for _, ids := range counts {
		if len(ids) > 1 {
			result.Reused = append(result.Reused, ids...)
		}
	}
	return result
}

func scorePassword(p string) int {
	if len(p) < 8 {
		return 10
	}
	score := 20
	var lower, upper, digit, symbol bool
	for _, r := range p {
		switch {
		case unicode.IsLower(r):
			lower = true
		case unicode.IsUpper(r):
			upper = true
		case unicode.IsDigit(r):
			digit = true
		default:
			symbol = true
		}
	}
	for _, ok := range []bool{lower, upper, digit, symbol} {
		if ok {
			score += 15
		}
	}
	if len(p) >= 16 {
		score += 10
	}
	if strings.Contains(strings.ToLower(p), "password") {
		score -= 25
	}
	if score < 0 {
		return 0
	}
	if score > 100 {
		return 100
	}
	return score
}

// PasswordScore exposes the local strength score for UI display.
func PasswordScore(p string) int { return scorePassword(p) }
