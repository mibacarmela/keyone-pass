package main

import (
	"context"
	"crypto/rand"
	"crypto/tls"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/smtp"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"keyone-pass/internal/bridge"
	"keyone-pass/internal/crypto"
	"keyone-pass/internal/platform"
	"keyone-pass/internal/vault"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// App exposes KeyOne Pass operations to the Wails frontend.
type App struct {
	ctx         context.Context
	vault       *vault.Service
	initialized bool

	mu                sync.Mutex
	hotkey            *platform.HotkeyManager
	tray              *platform.TrayManager
	instance          *platform.SingleInstance
	prevForeground    platform.WindowHandle
	quickAccessOpen   bool
	autoLockTimer     *time.Timer
	clipboardCancel   func()
	prefs             vault.Preferences
	quitting          bool
	bridge            *bridge.Server
	failedUnlocks     int
}

type Status struct {
	Initialized bool `json:"initialized"`
	Unlocked    bool `json:"unlocked"`
}

type InitRequest struct {
	MasterPassword string `json:"masterPassword"`
}

type UnlockRequest struct {
	MasterPassword string `json:"masterPassword"`
}

type GenerateRequest struct {
	Length           int  `json:"length"`
	Upper            bool `json:"upper"`
	Digits           bool `json:"digits"`
	Symbols          bool `json:"symbols"`
	ExcludeAmbiguous bool `json:"excludeAmbiguous"`
}

type GenerateResponse struct {
	Password string `json:"password"`
	Score    int    `json:"score"`
}

type RefreshResponse struct {
	Status    Status                `json:"status"`
	Dashboard *vault.DashboardData  `json:"dashboard"`
}

type QuickAccessActionResult struct {
	OK      bool   `json:"ok"`
	Message string `json:"message"`
}

func NewApp() *App {
	return &App{clipboardCancel: func() {}}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	base, err := os.UserConfigDir()
	if err != nil {
		base = "."
	}
	if err := os.MkdirAll(filepath.Join(base, "KeyOne Pass"), 0o700); err != nil {
		base = "."
	}
	svc, err := vault.New(filepath.Join(base, "KeyOne Pass", "keyone.db"))
	if err != nil {
		svc = nil
	}
	a.vault = svc
	if svc != nil {
		prefs, _ := svc.GetPreferences()
		a.prefs = prefs
	} else {
		a.prefs = vault.DefaultPreferences()
	}

	// Single instance (best-effort; do not hard-fail dev).
	inst, err := platform.AcquireSingleInstance("Local\\KeyOnePass_SingleInstance")
	if err == nil {
		a.instance = inst
	}

	a.hotkey = platform.NewHotkeyManager(func() {
		runtime.EventsEmit(a.ctx, "quick-access:toggle")
		go a.ToggleQuickAccess()
	})
	if err := a.hotkey.Start(); err != nil {
		// Hotkey conflict is non-fatal; UI will show status.
		runtime.EventsEmit(a.ctx, "hotkey:error", err.Error())
	}

	a.tray = platform.NewTrayManager(platform.TrayCallbacks{
		OnOpen:        func() { a.OpenMainWindow() },
		OnQuickAccess: func() { a.OpenQuickAccess() },
		OnLock:        func() { _ = a.Lock(); runtime.EventsEmit(a.ctx, "vault:locked", "locked") },
		OnSettings:    func() { a.OpenMainWindow(); runtime.EventsEmit(a.ctx, "navigate", "settings") },
		OnExit:        func() { a.ExitApp() },
		OnSessionLock: func() { _ = a.Lock(); runtime.EventsEmit(a.ctx, "vault:locked", "session") },
	})
	_ = a.tray.Start()

	if a.vault != nil {
		a.bridge = bridge.New(a.vault)
		token, ok, _ := a.vault.StoreGetSetting("browser_bridge_token")
		if !ok || token == "" {
			// generate and persist stable token
			b := make([]byte, 24)
			_, _ = rand.Read(b)
			token = hex.EncodeToString(b)
			_ = a.vault.StoreSetSetting("browser_bridge_token", token)
		}
		_, _ = a.bridge.Start(17891, token)
	}

	a.resetAutoLockTimer()
}

func (a *App) shutdown(ctx context.Context) {
	a.mu.Lock()
	if a.autoLockTimer != nil {
		a.autoLockTimer.Stop()
	}
	cancel := a.clipboardCancel
	a.mu.Unlock()
	if cancel != nil {
		cancel()
	}
	if a.hotkey != nil {
		a.hotkey.Stop()
	}
	if a.tray != nil {
		a.tray.Stop()
	}
	if a.bridge != nil {
		a.bridge.Stop()
	}
	if a.vault != nil {
		a.vault.Close()
	}
	if a.instance != nil {
		a.instance.Release()
	}
}

func (a *App) service() (*vault.Service, error) {
	if a.vault == nil {
		return nil, fmt.Errorf("local vault storage could not be opened")
	}
	return a.vault, nil
}

func (a *App) Status() Status {
	s, err := a.service()
	if err != nil {
		return Status{}
	}
	return Status{Initialized: s.IsInitialized(), Unlocked: s.IsUnlocked()}
}

func (a *App) Initialize(req InitRequest) error {
	s, err := a.service()
	if err != nil {
		return err
	}
	if err := s.Initialize([]byte(req.MasterPassword)); err != nil {
		return err
	}
	a.RecordActivity()
	return nil
}

func (a *App) Unlock(req UnlockRequest) error {
	s, err := a.service()
	if err != nil {
		return err
	}
	if err := s.Unlock([]byte(req.MasterPassword)); err != nil {
		a.mu.Lock(); a.failedUnlocks++; count := a.failedUnlocks; a.mu.Unlock()
		a.logEvent("warn", "unlock_failed", fmt.Sprintf("Failed master password attempt (%d)", count))
		policy, _ := a.GetAlertPolicy()
		if policy.NotifyOnFailedUnlock && count >= policy.FailedUnlockThreshold {
			a.sendAlert("KeyOne Pass alert: failed unlock attempts", fmt.Sprintf("%d failed master password attempts detected on this device.", count))
			a.logEvent("alert", "unlock_alert_sent", fmt.Sprintf("Alert sent after %d failed unlock attempts", count))
		}
		return err
	}
	a.mu.Lock(); a.failedUnlocks = 0; a.mu.Unlock()
	a.logEvent("info", "unlock_success", "Vault unlocked successfully")
	_, _ = a.CleanupExpiredSecureFiles()
	a.RecordActivity()
	return nil
}

func (a *App) Lock() error {
	s, err := a.service()
	if err != nil {
		return err
	}
	s.LockVault()
	a.mu.Lock()
	cancel := a.clipboardCancel
	a.clipboardCancel = func() {}
	a.mu.Unlock()
	cancel()
	runtime.EventsEmit(a.ctx, "vault:locked", "manual")
	return nil
}

func (a *App) Refresh() (*RefreshResponse, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	resp := &RefreshResponse{Status: a.Status()}
	if resp.Status.Unlocked {
		resp.Dashboard, err = s.Dashboard()
		if err != nil {
			return nil, err
		}
	}
	a.RecordActivity()
	return resp, nil
}

func (a *App) Dashboard() (*vault.DashboardData, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.Dashboard()
}

func (a *App) ListCredentials(filter vault.CredentialFilter) ([]vault.CredentialView, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.ListCredentials(filter)
}

func (a *App) GetCredential(id string) (*vault.CredentialView, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.GetCredential(id)
}

func (a *App) CreateCredential(input vault.CredentialInput) (*vault.CredentialView, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.CreateCredential(input)
}

func (a *App) UpdateCredential(id string, input vault.CredentialInput) (*vault.CredentialView, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.UpdateCredential(id, input)
}

func (a *App) DeleteCredential(id string) error {
	s, err := a.service()
	if err != nil {
		return err
	}
	a.RecordActivity()
	return s.DeleteCredential(id)
}

func (a *App) ToggleFavorite(id string, favorite bool) error {
	s, err := a.service()
	if err != nil {
		return err
	}
	a.RecordActivity()
	detail, err := s.GetCredential(id)
	if err != nil {
		return err
	}
	input := vault.CredentialInput{
		Title: detail.Title, WebsiteURL: detail.WebsiteURL, Username: detail.Username,
		Password: detail.Password, Notes: detail.Notes, Category: detail.Category,
		Tags: detail.Tags, Favorite: favorite, IconURL: detail.IconURL,
	}
	_, err = s.UpdateCredential(id, input)
	return err
}

func (a *App) SecurityReport() (*vault.SecurityReport, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.SecurityReport()
}

func (a *App) GeneratePassword(req GenerateRequest) (*GenerateResponse, error) {
	password, err := crypto.GeneratePassword(req.Length, req.Upper, req.Digits, req.Symbols, req.ExcludeAmbiguous)
	if err != nil {
		return nil, err
	}
	return &GenerateResponse{Password: password, Score: crypto.PasswordScore(password)}, nil
}

func (a *App) PasswordScore(password string) int {
	return crypto.PasswordScore(password)
}

// --- Phase 2: Quick Access / Windows integration ---

func (a *App) QuickAccessData() (*vault.QuickAccessData, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	a.RecordActivity()
	return s.QuickAccessData()
}

func (a *App) GetPreferences() (vault.Preferences, error) {
	s, err := a.service()
	if err != nil {
		return vault.DefaultPreferences(), err
	}
	prefs, err := s.GetPreferences()
	if err == nil {
		a.mu.Lock()
		a.prefs = prefs
		a.mu.Unlock()
	}
	return prefs, err
}

func (a *App) SavePreferences(prefs vault.Preferences) error {
	s, err := a.service()
	if err != nil {
		return err
	}
	if err := s.SavePreferences(prefs); err != nil {
		return err
	}
	a.mu.Lock()
	a.prefs = prefs
	a.mu.Unlock()
	a.resetAutoLockTimer()
	return nil
}

func (a *App) RecordActivity() {
	a.resetAutoLockTimer()
}

func (a *App) resetAutoLockTimer() {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.autoLockTimer != nil {
		a.autoLockTimer.Stop()
		a.autoLockTimer = nil
	}
	minutes := a.prefs.AutoLockMinutes
	if minutes <= 0 {
		return
	}
	a.autoLockTimer = time.AfterFunc(time.Duration(minutes)*time.Minute, func() {
		_ = a.Lock()
		runtime.EventsEmit(a.ctx, "vault:locked", "timeout")
	})
}

func (a *App) OpenMainWindow() {
	a.mu.Lock()
	a.quickAccessOpen = false
	a.mu.Unlock()
	runtime.WindowShow(a.ctx)
	runtime.WindowUnmaximise(a.ctx)
	runtime.WindowSetSize(a.ctx, 1280, 820)
	runtime.WindowCenter(a.ctx)
	runtime.EventsEmit(a.ctx, "window:mode", "main")
	// Best-effort remove always-on-top.
	h := platform.FindWindowByTitle("KeyOne Pass")
	h.SetAlwaysOnTop(false)
}

func (a *App) OpenQuickAccess() {
	a.mu.Lock()
	a.prevForeground = platform.CaptureForegroundWindow()
	a.quickAccessOpen = true
	a.mu.Unlock()

	runtime.WindowShow(a.ctx)
	runtime.WindowSetAlwaysOnTop(a.ctx, true)
	runtime.WindowSetSize(a.ctx, 760, 560)
	runtime.WindowCenter(a.ctx)
	runtime.EventsEmit(a.ctx, "window:mode", "quick-access")
	runtime.EventsEmit(a.ctx, "quick-access:open")

	// Best-effort native always-on-top as well.
	h := platform.FindWindowByTitle("KeyOne Pass")
	h.SetAlwaysOnTop(true)
	h.Show()
	a.RecordActivity()
}

func (a *App) CloseQuickAccess() {
	a.mu.Lock()
	wasOpen := a.quickAccessOpen
	a.quickAccessOpen = false
	a.mu.Unlock()
	if !wasOpen {
		return
	}
	h := platform.FindWindowByTitle("KeyOne Pass")
	h.SetAlwaysOnTop(false)
	runtime.WindowSetAlwaysOnTop(a.ctx, false)
	runtime.WindowHide(a.ctx)
	runtime.EventsEmit(a.ctx, "window:mode", "hidden")
}

func (a *App) ToggleQuickAccess() {
	a.mu.Lock()
	open := a.quickAccessOpen
	a.mu.Unlock()
	if open {
		a.CloseQuickAccess()
		return
	}
	a.OpenQuickAccess()
}

func (a *App) HideToTray() {
	a.mu.Lock()
	a.quickAccessOpen = false
	a.mu.Unlock()
	h := platform.FindWindowByTitle("KeyOne Pass")
	h.SetAlwaysOnTop(false)
	runtime.WindowSetAlwaysOnTop(a.ctx, false)
	runtime.WindowHide(a.ctx)
	runtime.EventsEmit(a.ctx, "window:mode", "hidden")
}

func (a *App) ExitApp() {
	a.mu.Lock()
	a.quitting = true
	a.mu.Unlock()
	runtime.Quit(a.ctx)
}

func (a *App) beforeClose(ctx context.Context) (prevent bool) {
	a.mu.Lock()
	quitting := a.quitting
	a.mu.Unlock()
	if quitting {
		return false
	}
	// Hide to tray instead of quitting; explicit Exit quits.
	a.HideToTray()
	return true
}

func (a *App) CopyUsername(id string) (*QuickAccessActionResult, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	username, _, _, err := s.GetSecretForAction(id)
	if err != nil {
		return nil, err
	}
	prefs, _ := s.GetPreferences()
	cancel, err := platform.CopyTextWithAutoClear(username, platform.ClipboardClearDelay(prefs.ClipboardClearSeconds))
	if err != nil {
		return nil, err
	}
	a.replaceClipboardCancel(cancel)
	a.RecordActivity()
	return &QuickAccessActionResult{OK: true, Message: "Username copied"}, nil
}

func (a *App) CopyPassword(id string) (*QuickAccessActionResult, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	_, password, _, err := s.GetSecretForAction(id)
	if err != nil {
		return nil, err
	}
	prefs, _ := s.GetPreferences()
	cancel, err := platform.CopyTextWithAutoClear(password, platform.ClipboardClearDelay(prefs.ClipboardClearSeconds))
	if err != nil {
		return nil, err
	}
	a.replaceClipboardCancel(cancel)
	a.RecordActivity()
	return &QuickAccessActionResult{OK: true, Message: "Password copied. Clipboard will clear automatically."}, nil
}

func (a *App) PastePassword(id string) (*QuickAccessActionResult, error) {
	s, err := a.service()
	if err != nil {
		return nil, err
	}
	_, password, _, err := s.GetSecretForAction(id)
	if err != nil {
		return nil, err
	}
	a.mu.Lock()
	target := a.prevForeground
	a.mu.Unlock()
	if !target.IsValid() {
		return nil, fmt.Errorf("no target window was captured; use Copy Password instead")
	}
	prefs, _ := s.GetPreferences()
	cancel, err := platform.CopyTextWithAutoClear(password, platform.ClipboardClearDelay(prefs.ClipboardClearSeconds))
	if err != nil {
		return nil, err
	}
	a.replaceClipboardCancel(cancel)

	// Hide quick access and restore focus to target, then paste.
	a.CloseQuickAccess()
	if err := target.RestoreFocus(); err != nil {
		return nil, fmt.Errorf("could not return focus to the target application: %w", err)
	}
	if err := platform.SendCtrlV(); err != nil {
		return nil, fmt.Errorf("paste command could not be sent: %w", err)
	}
	a.RecordActivity()
	return &QuickAccessActionResult{OK: true, Message: "Password pasted securely"}, nil
}

func (a *App) replaceClipboardCancel(cancel func()) {
	a.mu.Lock()
	old := a.clipboardCancel
	a.clipboardCancel = cancel
	a.mu.Unlock()
	if old != nil {
		old()
	}
}

func (a *App) ListSecureFiles() ([]vault.SecureFileView, error) {
	s, err := a.service()
	if err != nil { return nil, err }
	a.RecordActivity()
	_, _ = s.CleanupExpiredSecureFiles()
	return s.ListSecureFiles()
}

func (a *App) PickAndAddSecureFile(expiresMinutes int) (*vault.SecureFileView, error) {
	s, err := a.service()
	if err != nil { return nil, err }
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{Title: "Select file to encrypt"})
	if err != nil { return nil, err }
	if path == "" { return nil, nil }
	a.RecordActivity()
	return s.AddSecureFile(path, expiresMinutes)
}

func (a *App) ExportSecureFile(id string, suggestedName string) error {
	s, err := a.service()
	if err != nil { return err }
	dest, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{Title: "Export decrypted file", DefaultFilename: suggestedName})
	if err != nil { return err }
	if dest == "" { return nil }
	a.RecordActivity()
	return s.ExportSecureFile(id, dest)
}

func (a *App) DeleteSecureFile(id string) error {
	s, err := a.service()
	if err != nil { return err }
	a.RecordActivity()
	return s.DeleteSecureFile(id)
}

func (a *App) CleanupExpiredSecureFiles() (int, error) {
	s, err := a.service()
	if err != nil { return 0, err }
	n, err := s.CleanupExpiredSecureFiles()
	if err == nil && n > 0 {
		a.logEvent("warn", "secure_file_auto_deleted", fmt.Sprintf("%d expired secure file(s) were deleted by policy", n))
		policy, _ := a.GetAlertPolicy()
		if policy.NotifyOnAutoDelete {
			a.sendAlert("KeyOne Pass alert: secure files auto-deleted", fmt.Sprintf("%d expired secure file(s) were automatically deleted by policy.", n))
		}
	}
	return n, err
}

func (a *App) UpdateSecureFileExpiry(id string, expiresMinutes int) error {
	s, err := a.service()
	if err != nil { return err }
	a.RecordActivity()
	return s.UpdateSecureFileExpiry(id, expiresMinutes)
}

func (a *App) GetBrowserExtensionPath() (string, error) {
	wd, err := os.Getwd()
	if err != nil { return "", err }
	return filepath.Join(wd, "browser-extension"), nil
}


func (a *App) RevealBrowserExtension() (string, error) {
	path, err := a.GetBrowserExtensionPath()
	if err != nil { return "", err }
	cmd := exec.Command("explorer.exe", path)
	_ = cmd.Start()
	return path, nil
}

type BrowserBridgeStatus struct {
	Running bool   `json:"running"`
	Address string `json:"address"`
	Token   string `json:"token"`
}

func (a *App) BrowserBridgeStatus() (*BrowserBridgeStatus, error) {
	if a.bridge == nil {
		return &BrowserBridgeStatus{}, nil
	}
	addr := a.bridge.Addr()
	return &BrowserBridgeStatus{Running: addr != "", Address: addr, Token: a.bridge.Token()}, nil
}

type SMTPSettings struct {
	Host     string `json:"host"`
	Port     int    `json:"port"`
	Username string `json:"username"`
	Password string `json:"password"`
	From     string `json:"from"`
	To       string `json:"to"`
	UseTLS   bool   `json:"useTLS"`
	Enabled  bool   `json:"enabled"`
}

func (a *App) GetSMTPSettings() (*SMTPSettings, error) {
	s, err := a.service()
	if err != nil { return &SMTPSettings{Port: 587, UseTLS: true}, err }
	raw, ok, err := s.StoreGetSetting("smtp_settings")
	if err != nil || !ok || raw == "" { return &SMTPSettings{Port: 587, UseTLS: true}, err }
	var cfg SMTPSettings
	if err := json.Unmarshal([]byte(raw), &cfg); err != nil { return &SMTPSettings{Port: 587, UseTLS: true}, nil }
	if cfg.Port == 0 { cfg.Port = 587 }
	if cfg.Password != "" {
		if b, err := base64.StdEncoding.DecodeString(cfg.Password); err == nil {
			if dec, err := platform.Unprotect(b); err == nil { cfg.Password = string(dec) }
		}
	}
	return &cfg, nil
}

func (a *App) SaveSMTPSettings(cfg SMTPSettings) error {
	s, err := a.service()
	if err != nil { return err }
	if cfg.Port == 0 { cfg.Port = 587 }
	storeCfg := cfg
	if storeCfg.Password != "" {
		if enc, err := platform.Protect([]byte(storeCfg.Password)); err == nil {
			storeCfg.Password = base64.StdEncoding.EncodeToString(enc)
		}
	}
	raw, err := json.Marshal(storeCfg)
	if err != nil { return err }
	return s.StoreSetSetting("smtp_settings", string(raw))
}

func (a *App) TestSMTP(cfg SMTPSettings) error {
	if cfg.Host == "" || cfg.Port == 0 || cfg.From == "" || cfg.To == "" {
		return fmt.Errorf("host, port, from, and to are required")
	}
	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	msg := []byte("From: " + cfg.From + "\r\nTo: " + cfg.To + "\r\nSubject: KeyOne Pass SMTP Test\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nThis is a KeyOne Pass SMTP test email.\r\n")
	auth := smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)
	tlsCfg := &tls.Config{ServerName: cfg.Host}

	send := func(c *smtp.Client) error {
		defer c.Close()
		if cfg.Username != "" {
			if ok, _ := c.Extension("AUTH"); ok {
				if err := c.Auth(auth); err != nil { return err }
			}
		}
		if err := c.Mail(cfg.From); err != nil { return err }
		if err := c.Rcpt(cfg.To); err != nil { return err }
		w, err := c.Data()
		if err != nil { return err }
		if _, err := w.Write(msg); err != nil { return err }
		if err := w.Close(); err != nil { return err }
		return c.Quit()
	}

	if cfg.UseTLS && cfg.Port == 465 {
		conn, err := tls.Dial("tcp", addr, tlsCfg)
		if err != nil { return err }
		c, err := smtp.NewClient(conn, cfg.Host)
		if err != nil { return err }
		return send(c)
	}

	c, err := smtp.Dial(addr)
	if err != nil { return err }
	if cfg.UseTLS {
		if ok, _ := c.Extension("STARTTLS"); ok {
			if err := c.StartTLS(tlsCfg); err != nil { c.Close(); return err }
		}
	}
	return send(c)
}

func (a *App) HasRecovery() (bool, error) {
	s, err := a.service(); if err != nil { return false, err }
	return s.HasRecovery(), nil
}
func (a *App) SetupRecovery() (string, error) {
	s, err := a.service(); if err != nil { return "", err }
	return s.SetupRecovery()
}
func (a *App) ResetMasterPasswordWithRecovery(code string, newMaster string) error {
	s, err := a.service(); if err != nil { return err }
	if err := s.ResetMasterPasswordWithRecovery(code, []byte(newMaster)); err != nil { return err }
	a.RecordActivity()
	return nil
}

type AlertPolicy struct {
	FailedUnlockThreshold int  `json:"failedUnlockThreshold"`
	NotifyOnAutoDelete    bool `json:"notifyOnAutoDelete"`
	NotifyOnFailedUnlock  bool `json:"notifyOnFailedUnlock"`
}

func defaultAlertPolicy() AlertPolicy { return AlertPolicy{FailedUnlockThreshold: 5, NotifyOnAutoDelete: true, NotifyOnFailedUnlock: true} }

func (a *App) GetAlertPolicy() (AlertPolicy, error) {
	s, err := a.service(); if err != nil { return defaultAlertPolicy(), err }
	raw, ok, err := s.StoreGetSetting("alert_policy")
	if err != nil || !ok || raw == "" { return defaultAlertPolicy(), err }
	p := defaultAlertPolicy()
	if err := json.Unmarshal([]byte(raw), &p); err != nil { return defaultAlertPolicy(), nil }
	if p.FailedUnlockThreshold <= 0 { p.FailedUnlockThreshold = 5 }
	return p, nil
}
func (a *App) SaveAlertPolicy(p AlertPolicy) error {
	s, err := a.service(); if err != nil { return err }
	if p.FailedUnlockThreshold <= 0 { p.FailedUnlockThreshold = 5 }
	raw, _ := json.Marshal(p)
	return s.StoreSetSetting("alert_policy", string(raw))
}

func (a *App) logEvent(level, eventType, message string) {
	s, err := a.service()
	if err != nil || s == nil { return }
	_ = s.StoreAddAuditLog(level, eventType, message)
}

func (a *App) sendAlert(subject, body string) {
	cfg, err := a.GetSMTPSettings()
	if err != nil || cfg.Host == "" || cfg.To == "" || cfg.From == "" { return }
	cfgCopy := *cfg
	cfgCopy.To = cfg.To
	msg := []byte("From: " + cfgCopy.From + "\r\nTo: " + cfgCopy.To + "\r\nSubject: " + subject + "\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + body + "\r\n")
	_ = msg
	// best effort; reuse TestSMTP-like send by constructing settings with custom subject? simple direct call:
	_ = a.sendSMTPMessage(cfgCopy, subject, body)
}

func (a *App) sendSMTPMessage(cfg SMTPSettings, subject, body string) error {
	if cfg.Host == "" || cfg.Port == 0 || cfg.From == "" || cfg.To == "" { return fmt.Errorf("smtp not configured") }
	addr := fmt.Sprintf("%s:%d", cfg.Host, cfg.Port)
	msg := []byte("From: " + cfg.From + "\r\nTo: " + cfg.To + "\r\nSubject: " + subject + "\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\n" + body + "\r\n")
	auth := smtp.PlainAuth("", cfg.Username, cfg.Password, cfg.Host)
	tlsCfg := &tls.Config{ServerName: cfg.Host}
	send := func(c *smtp.Client) error {
		defer c.Close()
		if cfg.Username != "" { if ok, _ := c.Extension("AUTH"); ok { if err := c.Auth(auth); err != nil { return err } } }
		if err := c.Mail(cfg.From); err != nil { return err }
		if err := c.Rcpt(cfg.To); err != nil { return err }
		w, err := c.Data(); if err != nil { return err }
		if _, err := w.Write(msg); err != nil { return err }
		if err := w.Close(); err != nil { return err }
		return c.Quit()
	}
	if cfg.UseTLS && cfg.Port == 465 {
		conn, err := tls.Dial("tcp", addr, tlsCfg); if err != nil { return err }
		c, err := smtp.NewClient(conn, cfg.Host); if err != nil { return err }
		return send(c)
	}
	c, err := smtp.Dial(addr); if err != nil { return err }
	if cfg.UseTLS { if ok, _ := c.Extension("STARTTLS"); ok { if err := c.StartTLS(tlsCfg); err != nil { c.Close(); return err } } }
	return send(c)
}

func (a *App) ListAuditLogs() ([]map[string]any, error) {
	s, err := a.service(); if err != nil { return nil, err }
	return s.StoreListAuditLogs(100)
}

func (a *App) ExportVault(format string, exportPassword string) (string, error) {
	s, err := a.service()
	if err != nil { return "", err }
	format = strings.ToLower(strings.TrimSpace(format))
	var data string
	var defaultName string
	var filters []runtime.FileFilter
	switch format {
	case "csv_plain":
		data, err = s.ExportCredentialsCSV()
		defaultName = "keyone-pass-export-PLAINTEXT.csv"
		filters = []runtime.FileFilter{{DisplayName: "CSV (plaintext)", Pattern: "*.csv"}}
	case "json_plain":
		data, err = s.ExportCredentialsJSON()
		defaultName = "keyone-pass-export-PLAINTEXT.json"
		filters = []runtime.FileFilter{{DisplayName: "JSON (plaintext)", Pattern: "*.json"}}
	default:
		format = "encrypted"
		if strings.TrimSpace(exportPassword) == "" {
			return "", fmt.Errorf("export password is required for encrypted backup")
		}
		data, err = s.ExportCredentialsEncrypted(exportPassword)
		defaultName = "keyone-pass-backup.keyone.json"
		filters = []runtime.FileFilter{{DisplayName: "KeyOne encrypted backup", Pattern: "*.json"}}
	}
	if err != nil { return "", err }
	path, err := runtime.SaveFileDialog(a.ctx, runtime.SaveDialogOptions{DefaultFilename: defaultName, Title: "Export vault", Filters: filters})
	if err != nil { return "", err }
	if path == "" { return "", nil }
	if err := os.WriteFile(path, []byte(data), 0o600); err != nil { return "", err }
	a.logEvent("warn", "vault_exported", fmt.Sprintf("Vault exported to %s (%s)", filepath.Base(path), format))
	return path, nil
}

func (a *App) ImportVault(format string, exportPassword string) (*vault.ImportResult, error) {
	s, err := a.service()
	if err != nil { return nil, err }
	path, err := runtime.OpenFileDialog(a.ctx, runtime.OpenDialogOptions{Title: "Import credentials", Filters: []runtime.FileFilter{{DisplayName: "Supported", Pattern: "*.json;*.csv;*.1pux;*.kdbx"}, {DisplayName: "JSON", Pattern: "*.json"}, {DisplayName: "CSV", Pattern: "*.csv"}, {DisplayName: "All files", Pattern: "*.*"}}})
	if err != nil { return nil, err }
	if path == "" { return &vault.ImportResult{}, nil }
	// #nosec G304 -- local user selected file
	b, err := os.ReadFile(path)
	if err != nil { return nil, err }
	lower := strings.ToLower(path)
	if strings.HasSuffix(lower, ".kdbx") {
		return nil, fmt.Errorf("KeePass .kdbx import is not supported yet. Export from KeePass as CSV or XML/JSON-compatible format, then import CSV")
	}
	if strings.HasSuffix(lower, ".1pux") {
		return nil, fmt.Errorf("1Password .1pux import is not supported yet. Export from 1Password as CSV, then import as 1Password CSV")
	}

	content := string(b)
	trimmed := strings.TrimSpace(content)
	// Detect encrypted backup
	var probe map[string]any
	if err := json.Unmarshal([]byte(trimmed), &probe); err == nil {
		if _, hasData := probe["data"]; hasData {
			if _, hasSalt := probe["salt"]; hasSalt {
				if strings.TrimSpace(exportPassword) == "" {
					return nil, fmt.Errorf("this is an encrypted backup. Enter export password to import")
				}
				res, err := s.ImportCredentialsEncrypted(exportPassword, trimmed)
				if err != nil { return nil, err }
				a.logEvent("info", "vault_imported", fmt.Sprintf("Imported %d credentials (skipped %d) from %s", res.Imported, res.Skipped, filepath.Base(path)))
				return res, nil
			}
		}
	}

	if format == "auto" || strings.TrimSpace(format) == "" {
		if strings.HasSuffix(lower, ".csv") { format = "csv" } else { format = "auto" }
	}
	res, err := s.ImportCredentials(format, content)
	if err != nil { return nil, err }
	a.logEvent("info", "vault_imported", fmt.Sprintf("Imported %d credentials (skipped %d) from %s", res.Imported, res.Skipped, filepath.Base(path)))
	return res, nil
}
