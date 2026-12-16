// Package store persists encrypted vault metadata and credential envelopes in SQLite.
package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"

	_ "modernc.org/sqlite"
)

type Store struct {
	db *sql.DB
}

type CredentialRecord struct {
	ID            string
	Payload       []byte
	TitleHint     string
	Category      string
	Favorite      bool
	Tags          []string
	CreatedUnix   int64
	ModifiedUnix  int64
	LastUsedUnix  int64
	AccessCount   int
}

func Open(path string) (*Store, error) {
	if path == "" {
		return nil, errors.New("database path required")
	}
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return nil, err
	}
	db, err := sql.Open("sqlite", path)
	if err != nil {
		return nil, err
	}
	s := &Store{db: db}
	if err := s.migrate(); err != nil {
		db.Close()
		return nil, err
	}
	return s, nil
}

func (s *Store) Close() error { return s.db.Close() }

func (s *Store) migrate() error {
	const schema = `
CREATE TABLE IF NOT EXISTS vault_meta (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS credentials (
  id TEXT PRIMARY KEY,
  payload BLOB NOT NULL,
  title_hint TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Other',
  favorite INTEGER NOT NULL DEFAULT 0,
  tags TEXT NOT NULL DEFAULT '[]',
  created_unix INTEGER NOT NULL,
  modified_unix INTEGER NOT NULL,
  last_used_unix INTEGER NOT NULL DEFAULT 0,
  access_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_credentials_category ON credentials(category);
CREATE INDEX IF NOT EXISTS idx_credentials_favorite ON credentials(favorite);
CREATE INDEX IF NOT EXISTS idx_credentials_last_used ON credentials(last_used_unix);
CREATE INDEX IF NOT EXISTS idx_credentials_access_count ON credentials(access_count);
CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS secure_files (
  id TEXT PRIMARY KEY,
  name_hint TEXT NOT NULL DEFAULT '',
  encrypted_name BLOB NOT NULL,
  storage_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  created_unix INTEGER NOT NULL,
  expires_unix INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_secure_files_expires ON secure_files(expires_unix);
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  created_unix INTEGER NOT NULL,
  level TEXT NOT NULL,
  event_type TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_unix);
`
	_, err := s.db.Exec(schema)
	return err
}

func (s *Store) SaveMeta(payload []byte) error {
	_, err := s.db.Exec(`INSERT INTO vault_meta(id, payload) VALUES(1, ?)
		ON CONFLICT(id) DO UPDATE SET payload = excluded.payload`, payload)
	return err
}

func (s *Store) LoadMeta() ([]byte, error) {
	var payload []byte
	err := s.db.QueryRow(`SELECT payload FROM vault_meta WHERE id = 1`).Scan(&payload)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	return payload, err
}

func (s *Store) GetSetting(key string) (string, bool, error) {
	var value string
	err := s.db.QueryRow(`SELECT value FROM app_settings WHERE key = ?`, key).Scan(&value)
	if errors.Is(err, sql.ErrNoRows) {
		return "", false, nil
	}
	if err != nil {
		return "", false, err
	}
	return value, true, nil
}

func (s *Store) SetSetting(key, value string) error {
	if key == "" {
		return errors.New("setting key required")
	}
	_, err := s.db.Exec(`INSERT INTO app_settings(key, value) VALUES(?, ?)
		ON CONFLICT(key) DO UPDATE SET value = excluded.value`, key, value)
	return err
}

func (s *Store) UpsertCredential(rec *CredentialRecord) error {
	if rec == nil || rec.ID == "" || len(rec.Payload) == 0 {
		return errors.New("invalid credential record")
	}
	tags, err := json.Marshal(rec.Tags)
	if err != nil {
		return err
	}
	fav := 0
	if rec.Favorite {
		fav = 1
	}
	_, err = s.db.Exec(`INSERT INTO credentials
		(id, payload, title_hint, category, favorite, tags, created_unix, modified_unix, last_used_unix, access_count)
		VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET
			payload=excluded.payload, title_hint=excluded.title_hint, category=excluded.category,
			favorite=excluded.favorite, tags=excluded.tags, modified_unix=excluded.modified_unix,
			last_used_unix=excluded.last_used_unix, access_count=excluded.access_count`,
		rec.ID, rec.Payload, rec.TitleHint, rec.Category, fav, string(tags),
		rec.CreatedUnix, rec.ModifiedUnix, rec.LastUsedUnix, rec.AccessCount)
	return err
}

func (s *Store) ListCredentials() ([]*CredentialRecord, error) {
	rows, err := s.db.Query(`SELECT id, payload, title_hint, category, favorite, tags,
		created_unix, modified_unix, last_used_unix, access_count FROM credentials`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []*CredentialRecord
	for rows.Next() {
		rec := &CredentialRecord{}
		var fav int
		var tagsJSON string
		if err := rows.Scan(&rec.ID, &rec.Payload, &rec.TitleHint, &rec.Category, &fav,
			&tagsJSON, &rec.CreatedUnix, &rec.ModifiedUnix, &rec.LastUsedUnix, &rec.AccessCount); err != nil {
			return nil, err
		}
		rec.Favorite = fav == 1
		if err := json.Unmarshal([]byte(tagsJSON), &rec.Tags); err != nil {
			return nil, err
		}
		out = append(out, rec)
	}
	return out, rows.Err()
}

func (s *Store) DeleteCredential(id string) error {
	_, err := s.db.Exec(`DELETE FROM credentials WHERE id = ?`, id)
	return err
}

type SecureFileRecord struct {
	ID            string
	NameHint      string
	EncryptedName []byte
	StoragePath   string
	SizeBytes     int64
	CreatedUnix   int64
	ExpiresUnix   int64
}

func (s *Store) UpsertSecureFile(rec *SecureFileRecord) error {
	if rec == nil || rec.ID == "" || rec.StoragePath == "" || len(rec.EncryptedName) == 0 {
		return errors.New("invalid secure file record")
	}
	_, err := s.db.Exec(`INSERT INTO secure_files (id, name_hint, encrypted_name, storage_path, size_bytes, created_unix, expires_unix)
		VALUES(?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT(id) DO UPDATE SET name_hint=excluded.name_hint, encrypted_name=excluded.encrypted_name, storage_path=excluded.storage_path, size_bytes=excluded.size_bytes, expires_unix=excluded.expires_unix`,
		rec.ID, rec.NameHint, rec.EncryptedName, rec.StoragePath, rec.SizeBytes, rec.CreatedUnix, rec.ExpiresUnix)
	return err
}

func (s *Store) ListSecureFiles() ([]*SecureFileRecord, error) {
	rows, err := s.db.Query(`SELECT id, name_hint, encrypted_name, storage_path, size_bytes, created_unix, expires_unix FROM secure_files ORDER BY created_unix DESC`)
	if err != nil { return nil, err }
	defer rows.Close()
	var out []*SecureFileRecord
	for rows.Next() {
		rec := &SecureFileRecord{}
		if err := rows.Scan(&rec.ID, &rec.NameHint, &rec.EncryptedName, &rec.StoragePath, &rec.SizeBytes, &rec.CreatedUnix, &rec.ExpiresUnix); err != nil { return nil, err }
		out = append(out, rec)
	}
	return out, rows.Err()
}

func (s *Store) DeleteSecureFile(id string) error {
	_, err := s.db.Exec(`DELETE FROM secure_files WHERE id = ?`, id)
	return err
}

type AuditLogRecord struct {
	ID          string
	CreatedUnix int64
	Level       string
	EventType   string
	Message     string
}

func (s *Store) AddAuditLog(rec *AuditLogRecord) error {
	if rec == nil || rec.ID == "" { return errors.New("invalid audit log") }
	_, err := s.db.Exec(`INSERT INTO audit_logs (id, created_unix, level, event_type, message) VALUES (?, ?, ?, ?, ?)`,
		rec.ID, rec.CreatedUnix, rec.Level, rec.EventType, rec.Message)
	return err
}

func (s *Store) ListAuditLogs(limit int) ([]*AuditLogRecord, error) {
	if limit <= 0 || limit > 500 { limit = 100 }
	rows, err := s.db.Query(`SELECT id, created_unix, level, event_type, message FROM audit_logs ORDER BY created_unix DESC LIMIT ?`, limit)
	if err != nil { return nil, err }
	defer rows.Close()
	var out []*AuditLogRecord
	for rows.Next() {
		r := &AuditLogRecord{}
		if err := rows.Scan(&r.ID, &r.CreatedUnix, &r.Level, &r.EventType, &r.Message); err != nil { return nil, err }
		out = append(out, r)
	}
	return out, rows.Err()
}
