// Package vault orchestrates encrypted local credential storage.
package vault

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"keyone-pass/internal/crypto"
	"keyone-pass/internal/platform"
	"keyone-pass/internal/store"
)

var (
	ErrVaultLocked    = errors.New("vault is locked")
	ErrNotInitialized = errors.New("vault is not initialized")
	ErrAlreadyExists  = errors.New("vault is already initialized")
	ErrInvalidInput   = errors.New("invalid credential input")
	ErrNotFound       = errors.New("credential not found")
)

type CredentialInput struct {
	Title      string   `json:"title"`
	WebsiteURL string   `json:"websiteUrl"`
	Username   string   `json:"username"`
	Password   string   `json:"password"`
	Notes      string   `json:"notes"`
	Category   string   `json:"category"`
	Tags       []string `json:"tags"`
	Favorite   bool     `json:"favorite"`
	IconURL    string   `json:"iconUrl"`
}

type CredentialView struct {
	ID            string   `json:"id"`
	Title         string   `json:"title"`
	WebsiteURL    string   `json:"websiteUrl"`
	Username      string   `json:"username"`
	Password      string   `json:"password"`
	Notes         string   `json:"notes"`
	Category      string   `json:"category"`
	Tags          []string `json:"tags"`
	Favorite      bool     `json:"favorite"`
	IconURL       string   `json:"iconUrl"`
	CreatedAt     string   `json:"createdAt"`
	ModifiedAt    string   `json:"modifiedAt"`
	LastAccessed  string   `json:"lastAccessed"`
	AccessCount   int      `json:"accessCount"`
	PasswordScore int      `json:"passwordScore"`
}

type CredentialFilter struct {
	Query          string `json:"query"`
	Category       string `json:"category"`
	FavoritesOnly  bool   `json:"favoritesOnly"`
	RecentOnly     bool   `json:"recentOnly"`
}

type DashboardData struct {
	TotalCredentials  int              `json:"totalCredentials"`
	SharedCredentials int              `json:"sharedCredentials"`
	Favorites         int              `json:"favorites"`
	Recent            []CredentialView `json:"recent"`
	CategoryCounts    map[string]int   `json:"categoryCounts"`
	WeakCount         int              `json:"weakCount"`
	ReusedCount       int              `json:"reusedCount"`
	VaultCreatedAt    string           `json:"vaultCreatedAt"`
	Shortcut          string           `json:"shortcut"`
}

type FindingItem struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

type SecurityReport struct {
	Weak     []FindingItem `json:"weak"`
	Reused   []FindingItem `json:"reused"`
	Duplicates []FindingItem `json:"duplicates"`
	Total    int           `json:"total"`
	Strong   int           `json:"strong"`
}

type recentEntry struct {
	ID  string
	At  int64
}

type Service struct {
	mu       sync.RWMutex
	store    *store.Store
	meta     *crypto.VaultMetadata
	vaultKey []byte
	recent   []recentEntry
	created  time.Time
}

func New(dbPath string) (*Service, error) {
	s, err := store.Open(dbPath)
	if err != nil {
		return nil, err
	}
	svc := &Service{store: s}
	raw, err := s.LoadMeta()
	if err != nil {
		s.Close()
		return nil, err
	}
	if raw != nil {
		var meta crypto.VaultMetadata
		if err := json.Unmarshal(raw, &meta); err != nil {
			s.Close()
			return nil, fmt.Errorf("load vault metadata: %w", err)
		}
		svc.meta = &meta
	}
	return svc, nil
}

func (s *Service) Close() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	zeroKey(s.vaultKey)
	return s.store.Close()
}

func (s *Service) IsInitialized() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.meta != nil
}

func (s *Service) isUnlockedLocked() bool {
	if len(s.vaultKey) != 32 {
		return false
	}
	for _, b := range s.vaultKey {
		if b != 0 {
			return true
		}
	}
	return false
}

func (s *Service) IsUnlocked() bool {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.isUnlockedLocked()
}

func (s *Service) requireUnlocked() error {
	if !s.isUnlockedLocked() {
		return ErrVaultLocked
	}
	return nil
}

func (s *Service) Initialize(master []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.meta != nil {
		return ErrAlreadyExists
	}
	if err := validateMaster(master); err != nil {
		return err
	}
	meta, err := crypto.CreateVault(master)
	if err != nil {
		return err
	}
	protector, err := platform.Protect(meta.Salt)
	if err == nil {
		meta.DPAPIProtector = protector
	}
	raw, err := json.Marshal(meta)
	if err != nil {
		return err
	}
	if err := s.store.SaveMeta(raw); err != nil {
		return err
	}
	s.meta = meta
	s.created = time.Now().UTC()
	return nil
}

func (s *Service) Unlock(master []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.meta == nil {
		return ErrNotInitialized
	}
	key, err := crypto.UnlockVault(s.meta, master)
	if err != nil {
		return err
	}
	s.vaultKey = key
	return nil
}

func (s *Service) LockVault() {
	s.mu.Lock()
	defer s.mu.Unlock()
	zeroKey(s.vaultKey)
}

func (s *Service) CreateCredential(in CredentialInput) (*CredentialView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() {
		return nil, ErrVaultLocked
	}
	in.WebsiteURL = normalizeURL(in.WebsiteURL)
	if err := validateCredential(in); err != nil {
		return nil, err
	}
	id := uuid.NewString()
	rec, err := s.buildRecord(id, in, time.Now().UTC(), nil)
	if err != nil {
		return nil, err
	}
	if err := s.store.UpsertCredential(rec); err != nil {
		return nil, err
	}
	view, err := s.viewFromRecord(rec)
	if err != nil {
		return nil, err
	}
	view.Password = ""
	view.Notes = ""
	return view, nil
}

func (s *Service) UpdateCredential(id string, in CredentialInput) (*CredentialView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() {
		return nil, ErrVaultLocked
	}
	in.WebsiteURL = normalizeURL(in.WebsiteURL)
	if err := validateCredential(in); err != nil {
		return nil, err
	}
	rows, err := s.store.ListCredentials()
	if err != nil {
		return nil, err
	}
	var existing *store.CredentialRecord
	for _, r := range rows {
		if r.ID == id {
			existing = r
			break
		}
	}
	if existing == nil {
		return nil, ErrNotFound
	}
	rec, err := s.buildRecord(id, in, time.Now().UTC(), existing)
	if err != nil {
		return nil, err
	}
	if err := s.store.UpsertCredential(rec); err != nil {
		return nil, err
	}
	view, err := s.viewFromRecord(rec)
	if err != nil {
		return nil, err
	}
	view.Password = ""
	view.Notes = ""
	return view, nil
}

func (s *Service) DeleteCredential(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() {
		return ErrVaultLocked
	}
	return s.store.DeleteCredential(id)
}

func (s *Service) GetCredential(id string) (*CredentialView, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() {
		return nil, ErrVaultLocked
	}
	rows, err := s.store.ListCredentials()
	if err != nil {
		return nil, err
	}
	for _, rec := range rows {
		if rec.ID == id {
			view, err := s.viewFromRecord(rec)
			if err != nil {
				return nil, err
			}
			s.touchRecent(id, rec)
			return view, nil
		}
	}
	return nil, ErrNotFound
}

func (s *Service) ListCredentials(filter CredentialFilter) ([]CredentialView, error) {
	s.mu.RLock()
	if !s.isUnlockedLocked() {
		s.mu.RUnlock()
		return nil, ErrVaultLocked
	}
	rows, err := s.store.ListCredentials()
	s.mu.RUnlock()
	if err != nil {
		return nil, err
	}
	query := strings.ToLower(strings.TrimSpace(filter.Query))
	category := strings.TrimSpace(filter.Category)
	views := make([]CredentialView, 0, len(rows))
	for _, rec := range rows {
		if filter.FavoritesOnly && !rec.Favorite {
			continue
		}
		if category != "" && category != "All" && rec.Category != category {
			continue
		}
		view, err := s.viewFromRecord(rec)
		if err != nil {
			return nil, err
		}
		if query != "" && !matchesQuery(*view, query) {
			continue
		}
		view.Password = ""
		view.Notes = ""
		views = append(views, *view)
	}
	if filter.RecentOnly {
		sort.Slice(views, func(i, j int) bool {
			return views[i].LastAccessed > views[j].LastAccessed
		})
	} else {
		sort.Slice(views, func(i, j int) bool {
			if views[i].Favorite != views[j].Favorite {
				return views[i].Favorite
			}
			return views[i].Title < views[j].Title
		})
	}
	return views, nil
}

func (s *Service) Dashboard() (*DashboardData, error) {
	views, err := s.ListCredentials(CredentialFilter{})
	if err != nil {
		return nil, err
	}
	report, err := s.SecurityReport()
	if err != nil {
		return nil, err
	}
	result := &DashboardData{
		TotalCredentials: len(views),
		Favorites:        0,
		SharedCredentials: 0,
		CategoryCounts:   map[string]int{},
		WeakCount:        len(report.Weak),
		ReusedCount:      len(report.Reused),
		Shortcut:         "Ctrl + Shift + V",
	}
	for _, v := range views {
		if v.Favorite {
			result.Favorites++
		}
		result.CategoryCounts[v.Category]++
	}
	s.mu.RLock()
	result.VaultCreatedAt = formatUnix(s.created.Unix())
	s.mu.RUnlock()
	recent, err := s.ListCredentials(CredentialFilter{RecentOnly: true})
	if err != nil {
		return nil, err
	}
	if len(recent) > 5 {
		recent = recent[:5]
	}
	result.Recent = recent
	return result, nil
}

func (s *Service) SecurityReport() (*SecurityReport, error) {
	s.mu.RLock()
	if !s.isUnlockedLocked() {
		s.mu.RUnlock()
		return nil, ErrVaultLocked
	}
	key := append([]byte(nil), s.vaultKey...)
	s.mu.RUnlock()
	defer zeroKey(key)

	rows, err := s.store.ListCredentials()
	if err != nil {
		return nil, err
	}
	findings := make([]crypto.PasswordFinding, 0, len(rows))
	titles := make(map[string]string, len(rows))
	for _, rec := range rows {
		plain, err := crypto.DecryptRecord(key, rec.Payload)
		if err != nil {
			return nil, err
		}
		var payload credentialPayload
		if err := json.Unmarshal(plain, &payload); err != nil {
			return nil, err
		}
		findings = append(findings, crypto.PasswordFinding{ID: rec.ID, Password: payload.Password})
		titles[rec.ID] = payload.Title
	}
	analysis := crypto.AnalyzePasswords(findings)
	report := &SecurityReport{
		Total: len(rows),
		Weak:  make([]FindingItem, 0, len(analysis.Weak)),
		Reused: make([]FindingItem, 0, len(analysis.Reused)),
		Duplicates: make([]FindingItem, 0),
	}
	seen := map[string]bool{}
	for _, id := range analysis.Weak {
		report.Weak = append(report.Weak, FindingItem{ID: id, Title: titles[id]})
		seen[id] = true
	}
	for _, id := range analysis.Reused {
		report.Reused = append(report.Reused, FindingItem{ID: id, Title: titles[id]})
		seen[id] = true
	}
	// Duplicates are same title + username; findings are computed from decrypted data locally.
	byKey := map[string][]string{}
	for _, rec := range rows {
		plain, err := crypto.DecryptRecord(key, rec.Payload)
		if err != nil {
			return nil, err
		}
		var payload credentialPayload
		json.Unmarshal(plain, &payload)
		k := strings.ToLower(payload.Title + "|" + payload.Username)
		byKey[k] = append(byKey[k], rec.ID)
	}
	for _, ids := range byKey {
		if len(ids) > 1 {
			for _, id := range ids {
				report.Duplicates = append(report.Duplicates, FindingItem{ID: id, Title: titles[id]})
				seen[id] = true
			}
		}
	}
	report.Strong = len(rows) - len(seen)
	return report, nil
}

type credentialPayload struct {
	Title      string   `json:"title"`
	WebsiteURL string   `json:"websiteUrl"`
	Username   string   `json:"username"`
	Password   string   `json:"password"`
	Notes      string   `json:"notes"`
	Tags       []string `json:"tags"`
	IconURL    string   `json:"iconUrl,omitempty"`
}

func (s *Service) buildRecord(id string, in CredentialInput, now time.Time, existing *store.CredentialRecord) (*store.CredentialRecord, error) {
	plain, err := json.Marshal(credentialPayload{
		Title: in.Title, WebsiteURL: in.WebsiteURL, Username: in.Username,
		Password: in.Password, Notes: in.Notes, Tags: in.Tags, IconURL: in.IconURL,
	})
	if err != nil {
		return nil, err
	}
	enc, err := crypto.EncryptRecord(s.vaultKey, plain)
	if err != nil {
		return nil, err
	}
	created := now.Unix()
	lastUsed := int64(0)
	access := 0
	if existing != nil {
		created = existing.CreatedUnix
		lastUsed = existing.LastUsedUnix
		access = existing.AccessCount
	}
	return &store.CredentialRecord{
		ID: id, Payload: enc, TitleHint: in.Title, Category: in.Category,
		Favorite: in.Favorite, Tags: in.Tags, CreatedUnix: created,
		ModifiedUnix: now.Unix(), LastUsedUnix: lastUsed, AccessCount: access,
	}, nil
}

func (s *Service) viewFromRecord(rec *store.CredentialRecord) (*CredentialView, error) {
	plain, err := crypto.DecryptRecord(s.vaultKey, rec.Payload)
	if err != nil {
		return nil, err
	}
	var p credentialPayload
	if err := json.Unmarshal(plain, &p); err != nil {
		return nil, err
	}
	return &CredentialView{
		ID: rec.ID, Title: p.Title, WebsiteURL: p.WebsiteURL, Username: p.Username,
		Password: p.Password, Notes: p.Notes, Category: rec.Category, Tags: rec.Tags,
		Favorite: rec.Favorite, IconURL: p.IconURL, CreatedAt: formatUnix(rec.CreatedUnix),
		ModifiedAt: formatUnix(rec.ModifiedUnix), LastAccessed: formatUnix(rec.LastUsedUnix),
		AccessCount: rec.AccessCount, PasswordScore: crypto.PasswordScore(p.Password),
	}, nil
}

func (s *Service) touchRecent(id string, rec *store.CredentialRecord) {
	s.recent = append([]recentEntry{{ID: id, At: time.Now().Unix()}}, s.recent...)
	if len(s.recent) > 50 {
		s.recent = s.recent[:50]
	}
	rec.LastUsedUnix = time.Now().Unix()
	rec.AccessCount++
	s.store.UpsertCredential(rec)
}

func matchesQuery(v CredentialView, query string) bool {
	for _, field := range []string{v.Title, v.Username, v.WebsiteURL, v.Category, strings.Join(v.Tags, " ")} {
		if strings.Contains(strings.ToLower(field), query) {
			return true
		}
	}
	return false
}

func validateMaster(master []byte) error {
	characters := utf8.RuneCount(master)
	if characters < 10 || characters > 256 {
		return errors.New("master password must be 10-256 characters")
	}
	return nil
}

func validateCredential(in CredentialInput) error {
	in.WebsiteURL = normalizeURL(in.WebsiteURL)
	if strings.TrimSpace(in.Title) == "" || len(in.Title) > 200 {
		return fmt.Errorf("%w: title", ErrInvalidInput)
	}
	if len(in.Username) > 256 || len(in.Password) > 1024 || len(in.Notes) > 8000 {
		return fmt.Errorf("%w: field too long", ErrInvalidInput)
	}
	if len(in.Tags) > 20 {
		return fmt.Errorf("%w: too many tags", ErrInvalidInput)
	}
	if strings.TrimSpace(in.WebsiteURL) != "" {
		u, err := url.Parse(in.WebsiteURL)
		if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
			return fmt.Errorf("%w: invalid website URL", ErrInvalidInput)
		}
	}
	if in.Category == "" {
		in.Category = "Other"
	}
	return nil
}

func normalizeURL(raw string) string {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return ""
	}
	if !strings.Contains(raw, "://") {
		return "https://" + raw
	}
	return raw
}

func formatUnix(unix int64) string {
	if unix <= 0 {
		return ""
	}
	return time.Unix(unix, 0).UTC().Format(time.RFC3339)
}

func zeroKey(b []byte) {
	for i := range b {
		b[i] = 0
	}
}

// CredentialSummary is a safe view for quick access (no password or notes).
type CredentialSummary struct {
	ID            string   `json:"id"`
	Title         string   `json:"title"`
	WebsiteURL    string   `json:"websiteUrl"`
	Username      string   `json:"username"`
	Category      string   `json:"category"`
	Tags          []string `json:"tags"`
	Favorite      bool     `json:"favorite"`
	IconURL       string   `json:"iconUrl"`
	LastAccessed  string   `json:"lastAccessed"`
	AccessCount   int      `json:"accessCount"`
	PasswordScore int      `json:"passwordScore"`
}

type QuickAccessData struct {
	Favorites []CredentialSummary `json:"favorites"`
	Recent    []CredentialSummary `json:"recent"`
	All       []CredentialSummary `json:"all"`
	Shortcut  string              `json:"shortcut"`
	Locked    bool                `json:"locked"`
}

type Preferences struct {
	AutoLockMinutes      int    `json:"autoLockMinutes"`
	ClipboardClearSeconds int   `json:"clipboardClearSeconds"`
	QuickAccessShortcut  string `json:"quickAccessShortcut"`
	CompactMode          bool   `json:"compactMode"`
	LockOnSessionLock    bool   `json:"lockOnSessionLock"`
}

func DefaultPreferences() Preferences {
	return Preferences{
		AutoLockMinutes:       5,
		ClipboardClearSeconds: 20,
		QuickAccessShortcut:   "Ctrl+Shift+V",
		CompactMode:           false,
		LockOnSessionLock:     true,
	}
}

func (s *Service) summaryFromRecord(rec *store.CredentialRecord) (*CredentialSummary, error) {
	view, err := s.viewFromRecord(rec)
	if err != nil {
		return nil, err
	}
	return &CredentialSummary{
		ID: view.ID, Title: view.Title, WebsiteURL: view.WebsiteURL, Username: view.Username,
		Category: view.Category, Tags: view.Tags, Favorite: view.Favorite, IconURL: view.IconURL,
		LastAccessed: view.LastAccessed, AccessCount: view.AccessCount, PasswordScore: view.PasswordScore,
	}, nil
}

func (s *Service) ListQuickAccessSummaries() ([]CredentialSummary, error) {
	s.mu.RLock()
	if !s.isUnlockedLocked() {
		s.mu.RUnlock()
		return nil, ErrVaultLocked
	}
	rows, err := s.store.ListCredentials()
	s.mu.RUnlock()
	if err != nil {
		return nil, err
	}
	out := make([]CredentialSummary, 0, len(rows))
	for _, rec := range rows {
		summary, err := s.summaryFromRecord(rec)
		if err != nil {
			return nil, err
		}
		out = append(out, *summary)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Favorite != out[j].Favorite {
			return out[i].Favorite
		}
		return strings.ToLower(out[i].Title) < strings.ToLower(out[j].Title)
	})
	return out, nil
}

func (s *Service) QuickAccessData() (*QuickAccessData, error) {
	prefs, _ := s.GetPreferences()
	s.mu.RLock()
	unlocked := s.isUnlockedLocked()
	s.mu.RUnlock()
	if !unlocked {
		return &QuickAccessData{Favorites: []CredentialSummary{}, Recent: []CredentialSummary{}, All: []CredentialSummary{}, Shortcut: prefs.QuickAccessShortcut, Locked: true}, nil
	}
	all, err := s.ListQuickAccessSummaries()
	if err != nil {
		return nil, err
	}
	favorites := make([]CredentialSummary, 0, len(all))
	for _, item := range all {
		if item.Favorite {
			favorites = append(favorites, item)
		}
	}
	recent := append([]CredentialSummary(nil), all...)
	sort.Slice(recent, func(i, j int) bool {
		if recent[i].LastAccessed == recent[j].LastAccessed {
			return recent[i].AccessCount > recent[j].AccessCount
		}
		return recent[i].LastAccessed > recent[j].LastAccessed
	})
	filteredRecent := make([]CredentialSummary, 0, len(recent))
	for _, item := range recent {
		if item.LastAccessed != "" || item.AccessCount > 0 {
			filteredRecent = append(filteredRecent, item)
		}
	}
	if len(favorites) > 8 { favorites = favorites[:8] }
	if len(filteredRecent) > 10 { filteredRecent = filteredRecent[:10] }
	return &QuickAccessData{Favorites: favorites, Recent: filteredRecent, All: all, Shortcut: prefs.QuickAccessShortcut, Locked: false}, nil
}

func (s *Service) MarkCredentialUsed(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() {
		return ErrVaultLocked
	}
	rows, err := s.store.ListCredentials()
	if err != nil {
		return err
	}
	for _, rec := range rows {
		if rec.ID == id {
			rec.LastUsedUnix = time.Now().Unix()
			rec.AccessCount++
			return s.store.UpsertCredential(rec)
		}
	}
	return ErrNotFound
}

func (s *Service) GetSecretForAction(id string) (username, password, website string, err error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() {
		return "", "", "", ErrVaultLocked
	}
	rows, err := s.store.ListCredentials()
	if err != nil {
		return "", "", "", err
	}
	for _, rec := range rows {
		if rec.ID == id {
			view, err := s.viewFromRecord(rec)
			if err != nil {
				return "", "", "", err
			}
			// Mark used on explicit secret action.
			rec.LastUsedUnix = time.Now().Unix()
			rec.AccessCount++
			_ = s.store.UpsertCredential(rec)
			return view.Username, view.Password, view.WebsiteURL, nil
		}
	}
	return "", "", "", ErrNotFound
}

func (s *Service) GetPreferences() (Preferences, error) {
	prefs := DefaultPreferences()
	s.mu.RLock()
	st := s.store
	s.mu.RUnlock()
	raw, ok, err := st.GetSetting("preferences")
	if err != nil || !ok || raw == "" {
		return prefs, err
	}
	if err := json.Unmarshal([]byte(raw), &prefs); err != nil {
		return DefaultPreferences(), nil
	}
	if prefs.AutoLockMinutes < 0 { prefs.AutoLockMinutes = 5 }
	if prefs.ClipboardClearSeconds <= 0 { prefs.ClipboardClearSeconds = 20 }
	if prefs.QuickAccessShortcut == "" { prefs.QuickAccessShortcut = "Ctrl+Shift+V" }
	return prefs, nil
}

func (s *Service) SavePreferences(prefs Preferences) error {
	if prefs.AutoLockMinutes < 0 { prefs.AutoLockMinutes = 0 }
	if prefs.ClipboardClearSeconds <= 0 { prefs.ClipboardClearSeconds = 20 }
	if prefs.QuickAccessShortcut == "" { prefs.QuickAccessShortcut = "Ctrl+Shift+V" }
	raw, err := json.Marshal(prefs)
	if err != nil {
		return err
	}
	s.mu.RLock()
	st := s.store
	s.mu.RUnlock()
	return st.SetSetting("preferences", string(raw))
}

type SecureFileView struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	SizeBytes   int64  `json:"sizeBytes"`
	CreatedAt   string `json:"createdAt"`
	ExpiresAt   string `json:"expiresAt"`
	Expired     bool   `json:"expired"`
	StoragePath string `json:"storagePath"`
}

func (s *Service) secureFilesDir() (string, error) {
	base, err := os.UserConfigDir()
	if err != nil { base = "." }
	dir := filepath.Join(base, "KeyOne Pass", "files")
	if err := os.MkdirAll(dir, 0o700); err != nil { return "", err }
	return dir, nil
}

func (s *Service) ListSecureFiles() ([]SecureFileView, error) {
	s.mu.RLock()
	if !s.isUnlockedLocked() { s.mu.RUnlock(); return nil, ErrVaultLocked }
	key := append([]byte(nil), s.vaultKey...)
	s.mu.RUnlock()
	defer zeroKey(key)

	rows, err := s.store.ListSecureFiles()
	if err != nil { return nil, err }
	out := make([]SecureFileView, 0, len(rows))
	now := time.Now().Unix()
	for _, rec := range rows {
		nameBytes, err := crypto.DecryptRecord(key, rec.EncryptedName)
		if err != nil { return nil, err }
		expired := rec.ExpiresUnix > 0 && rec.ExpiresUnix <= now
		out = append(out, SecureFileView{
			ID: rec.ID, Name: string(nameBytes), SizeBytes: rec.SizeBytes,
			CreatedAt: formatUnix(rec.CreatedUnix), ExpiresAt: formatUnix(rec.ExpiresUnix),
			Expired: expired, StoragePath: rec.StoragePath,
		})
	}
	return out, nil
}

func (s *Service) AddSecureFile(sourcePath string, expiresMinutes int) (*SecureFileView, error) {
	s.mu.RLock()
	if !s.isUnlockedLocked() { s.mu.RUnlock(); return nil, ErrVaultLocked }
	key := append([]byte(nil), s.vaultKey...)
	s.mu.RUnlock()
	defer zeroKey(key)

	// #nosec G304 -- path is chosen by the local user via native file dialog.
	plain, err := os.ReadFile(sourcePath)
	if err != nil { return nil, err }
	if len(plain) > 50*1024*1024 { return nil, fmt.Errorf("file too large (max 50 MB)") }
	enc, err := crypto.EncryptRecord(key, plain)
	if err != nil { return nil, err }
	name := filepath.Base(sourcePath)
	nameEnc, err := crypto.EncryptRecord(key, []byte(name))
	if err != nil { return nil, err }
	dir, err := s.secureFilesDir()
	if err != nil { return nil, err }
	id := uuid.NewString()
	storagePath := filepath.Join(dir, id+".bin")
	if err := os.WriteFile(storagePath, enc, 0o600); err != nil { return nil, err }
	var expiresUnix int64
	if expiresMinutes > 0 { expiresUnix = time.Now().Add(time.Duration(expiresMinutes) * time.Minute).Unix() }
	rec := &store.SecureFileRecord{ID: id, NameHint: "encrypted", EncryptedName: nameEnc, StoragePath: storagePath, SizeBytes: int64(len(plain)), CreatedUnix: time.Now().Unix(), ExpiresUnix: expiresUnix}
	if err := s.store.UpsertSecureFile(rec); err != nil { _ = os.Remove(storagePath); return nil, err }
	return &SecureFileView{ID: id, Name: name, SizeBytes: int64(len(plain)), CreatedAt: formatUnix(rec.CreatedUnix), ExpiresAt: formatUnix(rec.ExpiresUnix), Expired: false, StoragePath: storagePath}, nil
}

func (s *Service) ExportSecureFile(id string, destPath string) error {
	s.mu.RLock()
	if !s.isUnlockedLocked() { s.mu.RUnlock(); return ErrVaultLocked }
	key := append([]byte(nil), s.vaultKey...)
	s.mu.RUnlock()
	defer zeroKey(key)

	rows, err := s.store.ListSecureFiles()
	if err != nil { return err }
	for _, rec := range rows {
		if rec.ID == id {
			if rec.ExpiresUnix > 0 && rec.ExpiresUnix <= time.Now().Unix() { return fmt.Errorf("file has expired and is no longer available") }
			// #nosec G304 -- storage path is internal app-managed path.
			enc, err := os.ReadFile(rec.StoragePath)
			if err != nil { return err }
			plain, err := crypto.DecryptRecord(key, enc)
			if err != nil { return err }
			// #nosec G304 -- destination chosen by local user via save dialog.
			if err := os.WriteFile(destPath, plain, 0o600); err != nil { return err }
			zeroKey(plain)
			return nil
		}
	}
	return ErrNotFound
}

func (s *Service) DeleteSecureFile(id string) error {
	s.mu.RLock()
	unlocked := s.isUnlockedLocked()
	s.mu.RUnlock()
	if !unlocked { return ErrVaultLocked }
	rows, err := s.store.ListSecureFiles()
	if err != nil { return err }
	for _, rec := range rows {
		if rec.ID == id {
			_ = os.Remove(rec.StoragePath)
			return s.store.DeleteSecureFile(id)
		}
	}
	return s.store.DeleteSecureFile(id)
}

func (s *Service) CleanupExpiredSecureFiles() (int, error) {
	s.mu.RLock()
	unlocked := s.isUnlockedLocked()
	s.mu.RUnlock()
	if !unlocked { return 0, nil } // cleanup when unlocked; safe no-op
	rows, err := s.store.ListSecureFiles()
	if err != nil { return 0, err }
	now := time.Now().Unix()
	count := 0
	for _, rec := range rows {
		if rec.ExpiresUnix > 0 && rec.ExpiresUnix <= now {
			_ = os.Remove(rec.StoragePath)
			_ = s.store.DeleteSecureFile(rec.ID)
			count++
		}
	}
	return count, nil
}

func (s *Service) UpdateSecureFileExpiry(id string, expiresMinutes int) error {
	s.mu.RLock()
	if !s.isUnlockedLocked() { s.mu.RUnlock(); return ErrVaultLocked }
	s.mu.RUnlock()
	rows, err := s.store.ListSecureFiles()
	if err != nil { return err }
	for _, rec := range rows {
		if rec.ID == id {
			if expiresMinutes > 0 { rec.ExpiresUnix = time.Now().Add(time.Duration(expiresMinutes) * time.Minute).Unix() } else { rec.ExpiresUnix = 0 }
			return s.store.UpsertSecureFile(rec)
		}
	}
	return ErrNotFound
}

func domainMatches(host, domain string) bool {
	host = strings.ToLower(strings.TrimPrefix(strings.TrimSpace(host), "www."))
	domain = strings.ToLower(strings.TrimPrefix(strings.TrimSpace(domain), "www."))
	if host == "" || domain == "" { return false }
	if host == domain { return true }
	if strings.HasSuffix(host, "."+domain) { return true }
	if strings.HasSuffix(domain, "."+host) { return true }
	// fallback: compare base name (github.com -> github)
	hostBase := strings.Split(host, ".")[0]
	domainBase := strings.Split(domain, ".")[0]
	if hostBase != "" && hostBase == domainBase { return true }
	return false
}

func (s *Service) ListForDomain(domain string) ([]map[string]string, error) {
	s.mu.RLock()
	if !s.isUnlockedLocked() { s.mu.RUnlock(); return nil, ErrVaultLocked }
	rows, err := s.store.ListCredentials()
	s.mu.RUnlock()
	if err != nil { return nil, err }
	domain = strings.ToLower(strings.TrimPrefix(strings.TrimSpace(domain), "www."))
	out := []map[string]string{}
	for _, rec := range rows {
		view, err := s.viewFromRecord(rec)
		if err != nil { return nil, err }
		host := ""
		if view.WebsiteURL != "" {
			if u, err := url.Parse(normalizeURL(view.WebsiteURL)); err == nil { host = strings.ToLower(strings.TrimPrefix(u.Hostname(), "www.")) }
		}
		title := strings.ToLower(strings.TrimSpace(view.Title))
		domainBase := strings.Split(domain, ".")[0]
		titleMatch := domainBase != "" && (title == domainBase || strings.Contains(title, domainBase))
		if domainMatches(host, domain) || (host == "" && titleMatch) {
			out = append(out, map[string]string{"id": view.ID, "title": view.Title, "username": view.Username, "password": view.Password, "url": view.WebsiteURL, "domain": host})
		}
	}
	return out, nil
}

func (s *Service) StoreGetSetting(key string) (string, bool, error) {
	s.mu.RLock(); st := s.store; s.mu.RUnlock()
	return st.GetSetting(key)
}
func (s *Service) StoreSetSetting(key, value string) error {
	s.mu.RLock(); st := s.store; s.mu.RUnlock()
	return st.SetSetting(key, value)
}

func (s *Service) HasRecovery() bool {
	s.mu.RLock(); defer s.mu.RUnlock()
	return s.meta != nil && len(s.meta.RecoveryWrappedKey) > 0
}

func (s *Service) SetupRecovery() (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !s.isUnlockedLocked() { return "", ErrVaultLocked }
	if s.meta == nil { return "", ErrNotInitialized }
	code, salt, wrapped, verifier, err := crypto.CreateRecoveryWrap(s.vaultKey)
	if err != nil { return "", err }
	s.meta.RecoverySalt = salt
	s.meta.RecoveryWrappedKey = wrapped
	s.meta.RecoveryVerifier = verifier
	raw, err := json.Marshal(s.meta)
	if err != nil { return "", err }
	if err := s.store.SaveMeta(raw); err != nil { return "", err }
	return code, nil
}

func (s *Service) ResetMasterPasswordWithRecovery(code string, newMaster []byte) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.meta == nil { return ErrNotInitialized }
	if len(s.meta.RecoveryWrappedKey) == 0 { return errors.New("recovery key is not configured") }
	if err := validateMaster(newMaster); err != nil { return err }
	vaultKey, err := crypto.RecoverVaultKey(code, s.meta.RecoverySalt, s.meta.RecoveryWrappedKey, s.meta.RecoveryVerifier)
	if err != nil { return err }
	updated, err := crypto.RewrapWithNewMaster(s.meta, vaultKey, newMaster)
	if err != nil { zeroKey(vaultKey); return err }
	raw, err := json.Marshal(updated)
	if err != nil { zeroKey(vaultKey); return err }
	if err := s.store.SaveMeta(raw); err != nil { zeroKey(vaultKey); return err }
	s.meta = updated
	s.vaultKey = vaultKey
	return nil
}
func (s *Service) StoreAddAuditLog(level, eventType, message string) error {
	s.mu.RLock(); st := s.store; s.mu.RUnlock()
	id := uuid.NewString()
	return st.AddAuditLog(&store.AuditLogRecord{ID: id, CreatedUnix: time.Now().Unix(), Level: level, EventType: eventType, Message: message})
}
func (s *Service) StoreListAuditLogs(limit int) ([]map[string]any, error) {
	s.mu.RLock(); st := s.store; s.mu.RUnlock()
	rows, err := st.ListAuditLogs(limit)
	if err != nil { return nil, err }
	out := make([]map[string]any, 0, len(rows))
	for _, r := range rows {
		out = append(out, map[string]any{"id":r.ID,"createdAt":formatUnix(r.CreatedUnix),"level":r.Level,"eventType":r.EventType,"message":r.Message})
	}
	return out, nil
}

func (s *Service) SaveFromBrowser(title, urlStr, username, password string) error {
	if strings.TrimSpace(password) == "" {
		return fmt.Errorf("password is required")
	}
	s.mu.RLock()
	unlocked := s.isUnlockedLocked()
	s.mu.RUnlock()
	if !unlocked {
		return ErrVaultLocked
	}

	norm := normalizeURL(urlStr)
	domain := ""
	if u, err := url.Parse(norm); err == nil {
		domain = strings.ToLower(strings.TrimPrefix(u.Hostname(), "www."))
	}

	rows, err := s.ListCredentials(CredentialFilter{})
	if err != nil {
		return err
	}
	for _, r := range rows {
		host := ""
		if r.WebsiteURL != "" {
			if u, err := url.Parse(normalizeURL(r.WebsiteURL)); err == nil {
				host = strings.ToLower(strings.TrimPrefix(u.Hostname(), "www."))
			}
		}
		sameUser := strings.EqualFold(strings.TrimSpace(r.Username), strings.TrimSpace(username))
		sameHost := host != "" && domain != "" && host == domain
		if sameHost && sameUser {
			full, err := s.GetCredential(r.ID)
			if err != nil {
				return err
			}
			_, err = s.UpdateCredential(r.ID, CredentialInput{
				Title:      full.Title,
				WebsiteURL: full.WebsiteURL,
				Username:   username,
				Password:   password,
				Notes:      full.Notes,
				Category:   full.Category,
				Tags:       full.Tags,
				Favorite:   full.Favorite,
				IconURL:    full.IconURL,
			})
			return err
		}
	}

	if strings.TrimSpace(title) == "" {
		title = domain
	}
	if strings.TrimSpace(title) == "" {
		title = "Saved login"
	}
	_, err = s.CreateCredential(CredentialInput{
		Title:      strings.TrimSpace(title),
		WebsiteURL: norm,
		Username:   username,
		Password:   password,
		Category:   "Logins",
	})
	return err
}
