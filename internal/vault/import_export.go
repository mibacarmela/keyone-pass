package vault

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"io"
	"strings"

	"keyone-pass/internal/crypto"
)

type ExportCredential struct {
	Title     string   `json:"title"`
	Website   string   `json:"website"`
	Username  string   `json:"username"`
	Password  string   `json:"password"`
	Notes     string   `json:"notes"`
	Category  string   `json:"category"`
	Tags      []string `json:"tags"`
	Favorite  bool     `json:"favorite"`
}

type ImportResult struct {
	Imported int      `json:"imported"`
	Skipped  int      `json:"skipped"`
	Errors   []string `json:"errors"`
}

func csvSafe(v string) string {
	if v == "" {
		return v
	}
	first := v[0]
	if first == '=' || first == '+' || first == '-' || first == '@' {
		return "'" + v
	}
	return v
}

func (s *Service) ExportCredentialsJSON() (string, error) {
	items, err := s.listAllDecrypted()
	if err != nil {
		return "", err
	}
	out := make([]ExportCredential, 0, len(items))
	for _, it := range items {
		out = append(out, ExportCredential{Title: it.Title, Website: it.WebsiteURL, Username: it.Username, Password: it.Password, Notes: it.Notes, Category: it.Category, Tags: it.Tags, Favorite: it.Favorite})
	}
	b, err := json.MarshalIndent(map[string]any{"format": "keyone-pass", "version": 1, "items": out}, "", "  ")
	if err != nil {
		return "", err
	}
	return string(b), nil
}

func (s *Service) ExportCredentialsCSV() (string, error) {
	items, err := s.listAllDecrypted()
	if err != nil {
		return "", err
	}
	var buf bytes.Buffer
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"title", "website", "username", "password", "notes", "category", "tags", "favorite"})
	for _, it := range items {
		_ = w.Write([]string{csvSafe(it.Title), csvSafe(it.WebsiteURL), csvSafe(it.Username), csvSafe(it.Password), csvSafe(it.Notes), csvSafe(it.Category), csvSafe(strings.Join(it.Tags, ",")), fmt.Sprintf("%t", it.Favorite)})
	}
	w.Flush()
	return buf.String(), w.Error()
}

func (s *Service) listAllDecrypted() ([]CredentialView, error) {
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
	out := make([]CredentialView, 0, len(rows))
	for _, rec := range rows {
		view, err := s.viewFromRecord(rec)
		if err != nil {
			return nil, err
		}
		out = append(out, *view)
	}
	return out, nil
}

func (s *Service) ImportCredentials(format string, content string) (*ImportResult, error) {
	s.mu.RLock()
	unlocked := s.isUnlockedLocked()
	s.mu.RUnlock()
	if !unlocked {
		return nil, ErrVaultLocked
	}
	format = strings.ToLower(strings.TrimSpace(format))
	var items []CredentialInput
	var err error
	switch format {
	case "csv":
		items, err = parseGenericCSV(content)
	case "bitwarden_json":
		items, err = parseBitwardenJSON(content)
	case "onepassword_csv":
		items, err = parse1PasswordCSV(content)
	case "keyone_json":
		items, err = parseKeyOneJSON(content)
	default:
		// auto detect
		items, err = parseAuto(content)
	}
	if err != nil {
		return nil, err
	}
	res := &ImportResult{}
	for i, in := range items {
		if strings.TrimSpace(in.Title) == "" && strings.TrimSpace(in.Username) == "" && strings.TrimSpace(in.Password) == "" {
			res.Skipped++
			continue
		}
		if strings.TrimSpace(in.Title) == "" {
			in.Title = in.Username
		}
		if strings.TrimSpace(in.Title) == "" {
			in.Title = "Imported login"
		}
		if strings.TrimSpace(in.Category) == "" {
			in.Category = "Imported"
		}
		_, err := s.CreateCredential(in)
		if err != nil {
			res.Skipped++
			if len(res.Errors) < 10 {
				res.Errors = append(res.Errors, fmt.Sprintf("row %d: %v", i+1, err))
			}
			continue
		}
		res.Imported++
	}
	return res, nil
}

func parseAuto(content string) ([]CredentialInput, error) {
	trimmed := strings.TrimSpace(content)
	if strings.HasPrefix(trimmed, "{") || strings.HasPrefix(trimmed, "[") {
		// try bitwarden then keyone
		if items, err := parseBitwardenJSON(trimmed); err == nil && len(items) > 0 {
			return items, nil
		}
		if items, err := parseKeyOneJSON(trimmed); err == nil && len(items) > 0 {
			return items, nil
		}
	}
	return parseGenericCSV(content)
}

func parseKeyOneJSON(content string) ([]CredentialInput, error) {
	var wrap struct {
		Items []ExportCredential `json:"items"`
	}
	if err := json.Unmarshal([]byte(content), &wrap); err == nil && len(wrap.Items) > 0 {
		out := make([]CredentialInput, 0, len(wrap.Items))
		for _, it := range wrap.Items {
			out = append(out, CredentialInput{Title: it.Title, WebsiteURL: it.Website, Username: it.Username, Password: it.Password, Notes: it.Notes, Category: it.Category, Tags: it.Tags, Favorite: it.Favorite})
		}
		return out, nil
	}
	var arr []ExportCredential
	if err := json.Unmarshal([]byte(content), &arr); err == nil {
		out := make([]CredentialInput, 0, len(arr))
		for _, it := range arr {
			out = append(out, CredentialInput{Title: it.Title, WebsiteURL: it.Website, Username: it.Username, Password: it.Password, Notes: it.Notes, Category: it.Category, Tags: it.Tags, Favorite: it.Favorite})
		}
		return out, nil
	}
	return nil, fmt.Errorf("unsupported JSON format")
}

func parseBitwardenJSON(content string) ([]CredentialInput, error) {
	var root struct {
		Items []struct {
			Name     string `json:"name"`
			Notes    string `json:"notes"`
			Favorite bool   `json:"favorite"`
			Login    struct {
				Username string `json:"username"`
				Password string `json:"password"`
				URIs     []struct {
					URI string `json:"uri"`
				} `json:"uris"`
			} `json:"login"`
		} `json:"items"`
	}
	if err := json.Unmarshal([]byte(content), &root); err != nil {
		return nil, err
	}
	if len(root.Items) == 0 {
		return nil, fmt.Errorf("no Bitwarden items found")
	}
	out := make([]CredentialInput, 0, len(root.Items))
	for _, it := range root.Items {
		url := ""
		if len(it.Login.URIs) > 0 {
			url = it.Login.URIs[0].URI
		}
		out = append(out, CredentialInput{Title: it.Name, WebsiteURL: url, Username: it.Login.Username, Password: it.Login.Password, Notes: it.Notes, Favorite: it.Favorite, Category: "Imported"})
	}
	return out, nil
}

func parseCSV(content string) ([][]string, error) {
	r := csv.NewReader(strings.NewReader(content))
	r.FieldsPerRecord = -1
	r.LazyQuotes = true
	return r.ReadAll()
}

func headerIndex(header []string, names ...string) int {
	for i, h := range header {
		h = strings.ToLower(strings.TrimSpace(strings.TrimPrefix(h, "\uFEFF")))
		for _, n := range names {
			if h == n {
				return i
			}
		}
	}
	return -1
}

func parseGenericCSV(content string) ([]CredentialInput, error) {
	rows, err := parseCSV(content)
	if err != nil {
		return nil, err
	}
	if len(rows) < 2 {
		return nil, fmt.Errorf("CSV file is empty")
	}
	header := rows[0]
	iTitle := headerIndex(header, "title", "name")
	iURL := headerIndex(header, "website", "url", "login_uri", "uri")
	iUser := headerIndex(header, "username", "login_username", "user", "email")
	iPass := headerIndex(header, "password", "login_password")
	iNotes := headerIndex(header, "notes", "comment")
	iCat := headerIndex(header, "category", "type")
	iTags := headerIndex(header, "tags")
	iFav := headerIndex(header, "favorite", "favourite")
	// fallback by common fixed positions
	if iTitle < 0 && iUser < 0 && iPass < 0 {
		iTitle, iURL, iUser, iPass, iNotes = 0, 1, 2, 3, 4
	}
	out := []CredentialInput{}
	for _, row := range rows[1:] {
		get := func(i int) string {
			if i < 0 || i >= len(row) {
				return ""
			}
			return strings.TrimSpace(row[i])
		}
		tags := []string{}
		if raw := get(iTags); raw != "" {
			for _, t := range strings.Split(raw, ",") {
				t = strings.TrimSpace(t)
				if t != "" {
					tags = append(tags, t)
				}
			}
		}
		fav := strings.EqualFold(get(iFav), "true") || get(iFav) == "1"
		out = append(out, CredentialInput{Title: get(iTitle), WebsiteURL: get(iURL), Username: get(iUser), Password: get(iPass), Notes: get(iNotes), Category: get(iCat), Tags: tags, Favorite: fav})
	}
	return out, nil
}

func parse1PasswordCSV(content string) ([]CredentialInput, error) {
	rows, err := parseCSV(content)
	if err != nil {
		return nil, err
	}
	if len(rows) < 2 {
		return nil, fmt.Errorf("CSV file is empty")
	}
	header := rows[0]
	// 1Password common columns
	iTitle := headerIndex(header, "title", "name")
	iURL := headerIndex(header, "url", "website", "urls")
	iUser := headerIndex(header, "username")
	iPass := headerIndex(header, "password")
	iNotes := headerIndex(header, "notesplain", "notes")
	if iTitle < 0 && iUser < 0 && iPass < 0 {
		return nil, fmt.Errorf("not a 1Password CSV")
	}
	out := []CredentialInput{}
	for _, row := range rows[1:] {
		get := func(i int) string { if i < 0 || i >= len(row) { return "" }; return strings.TrimSpace(row[i]) }
		out = append(out, CredentialInput{Title: get(iTitle), WebsiteURL: get(iURL), Username: get(iUser), Password: get(iPass), Notes: get(iNotes), Category: "Imported"})
	}
	return out, nil
}

// ensure io import used? not needed but keep compile clean
var _ = io.Discard

func (s *Service) ExportCredentialsEncrypted(exportPassword string) (string, error) {
	plain, err := s.ExportCredentialsJSON()
	if err != nil { return "", err }
	enc, err := crypto.EncryptBackup([]byte(exportPassword), []byte(plain))
	if err != nil { return "", err }
	return string(enc), nil
}

func (s *Service) ImportCredentialsEncrypted(exportPassword string, content string) (*ImportResult, error) {
	plain, err := crypto.DecryptBackup([]byte(exportPassword), []byte(content))
	if err != nil { return nil, err }
	return s.ImportCredentials("keyone_json", string(plain))
}
