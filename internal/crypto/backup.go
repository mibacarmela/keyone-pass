package crypto

import (
	"encoding/json"
	"errors"
)

const backupAAD = "keyone-pass/backup/v1"

type EncryptedBackup struct {
	Version uint32    `json:"version"`
	Salt    []byte    `json:"salt"`
	KDF     KDFParams `json:"kdf"`
	Data    []byte    `json:"data"`
}

func EncryptBackup(password []byte, plaintext []byte) ([]byte, error) {
	if len(password) < 8 {
		return nil, errors.New("export password must be at least 8 characters")
	}
	salt, err := NewSalt()
	if err != nil {
		return nil, err
	}
	params := DefaultKDFParams()
	key := deriveWrapKey(password, salt, params)
	enc, err := seal(key, plaintext, []byte(backupAAD))
	zero(key)
	if err != nil {
		return nil, err
	}
	b, err := json.Marshal(EncryptedBackup{Version: 1, Salt: salt, KDF: params, Data: enc})
	if err != nil {
		return nil, err
	}
	return b, nil
}

func DecryptBackup(password []byte, payload []byte) ([]byte, error) {
	var b EncryptedBackup
	if err := json.Unmarshal(payload, &b); err != nil {
		return nil, errors.New("invalid encrypted backup file")
	}
	if b.Version != 1 || len(b.Salt) == 0 || len(b.Data) == 0 {
		return nil, errors.New("invalid encrypted backup file")
	}
	key := deriveWrapKey(password, b.Salt, b.KDF)
	plain, err := open(key, b.Data, []byte(backupAAD))
	zero(key)
	if err != nil {
		return nil, errors.New("invalid export password or corrupted backup")
	}
	return plain, nil
}
