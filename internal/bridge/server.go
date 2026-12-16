package bridge

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
)

type Service interface {
	IsUnlocked() bool
	ListForDomain(domain string) ([]map[string]string, error)
	SaveFromBrowser(title, url, username, password string) error
}

type Server struct {
	mu    sync.RWMutex
	token string
	ln    net.Listener
	srv   *http.Server
	svc   Service
}

func New(svc Service) *Server { return &Server{svc: svc} }

func (s *Server) Token() string { s.mu.RLock(); defer s.mu.RUnlock(); return s.token }
func (s *Server) Addr() string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	if s.ln == nil {
		return ""
	}
	return "http://" + s.ln.Addr().String()
}

func randomToken() string {
	b := make([]byte, 24)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func (s *Server) Start(fixedPort int, token string) (string, error) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.ln != nil {
		return "http://" + s.ln.Addr().String(), nil
	}
	if token == "" {
		token = randomToken()
	}
	s.token = token
	addr := "127.0.0.1:0"
	if fixedPort > 0 {
		addr = fmt.Sprintf("127.0.0.1:%d", fixedPort)
	}
	ln, err := net.Listen("tcp", addr)
	if err != nil {
		// fallback to random port if fixed is busy
		ln, err = net.Listen("tcp", "127.0.0.1:0")
		if err != nil {
			return "", err
		}
	}
	s.ln = ln
	mux := http.NewServeMux()
	mux.HandleFunc("/status", s.handleStatus)
	mux.HandleFunc("/credentials", s.handleCredentials)
	mux.HandleFunc("/credentials/save", s.handleSaveCredential)
	s.srv = &http.Server{Handler: s.withCORS(mux)}
	go s.srv.Serve(ln)
	return "http://" + ln.Addr().String(), nil
}

func (s *Server) Stop() {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.srv != nil {
		_ = s.srv.Close()
	}
	if s.ln != nil {
		_ = s.ln.Close()
	}
	s.ln = nil
	s.srv = nil
}

func (s *Server) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-KeyOne-Token")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Private-Network", "true")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) auth(r *http.Request) bool {
	s.mu.RLock()
	token := s.token
	s.mu.RUnlock()
	return token != "" && r.Header.Get("X-KeyOne-Token") == token
}

func (s *Server) handleStatus(w http.ResponseWriter, r *http.Request) {
	if !s.auth(r) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	writeJSON(w, map[string]any{"ok": true, "unlocked": s.svc.IsUnlocked()})
}

func (s *Server) handleCredentials(w http.ResponseWriter, r *http.Request) {
	if !s.auth(r) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	if !s.svc.IsUnlocked() {
		writeJSON(w, map[string]any{"ok": false, "locked": true, "items": []any{}})
		return
	}
	domain := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("domain")))
	domain = strings.TrimPrefix(domain, "www.")
	items, err := s.svc.ListForDomain(domain)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	writeJSON(w, map[string]any{"ok": true, "items": items})
}

type saveCredentialRequest struct {
	Title    string `json:"title"`
	URL      string `json:"url"`
	Username string `json:"username"`
	Password string `json:"password"`
}

func (s *Server) handleSaveCredential(w http.ResponseWriter, r *http.Request) {
	if !s.auth(r) {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}
	if !s.svc.IsUnlocked() {
		w.WriteHeader(http.StatusLocked)
		writeJSON(w, map[string]any{"ok": false, "locked": true, "error": "Vault is locked"})
		return
	}
	var req saveCredentialRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, "invalid json", http.StatusBadRequest)
		return
	}
	req.Title = strings.TrimSpace(req.Title)
	req.URL = strings.TrimSpace(req.URL)
	req.Username = strings.TrimSpace(req.Username)
	if strings.TrimSpace(req.Password) == "" {
		w.WriteHeader(http.StatusBadRequest)
		writeJSON(w, map[string]any{"ok": false, "error": "Password is empty"})
		return
	}
	if err := s.svc.SaveFromBrowser(req.Title, req.URL, req.Username, req.Password); err != nil {
		w.WriteHeader(http.StatusInternalServerError)
		writeJSON(w, map[string]any{"ok": false, "error": err.Error()})
		return
	}
	writeJSON(w, map[string]any{"ok": true})
}

func writeJSON(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(v)
}
