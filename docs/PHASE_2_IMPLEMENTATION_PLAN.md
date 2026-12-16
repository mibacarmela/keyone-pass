# Phase 2 Implementation Plan

## Scope
Implement premium Quick Access, Windows hotkey/tray/clipboard/paste integration, auto-lock, personalization, tests, and docs. No Phase 3 backend/sync.

## Architecture Changes

### Go (sensitive operations)
- `internal/platform/hotkey_windows.go` (`//go:build windows`)
  - Register/unregister global hotkey using `RegisterHotKey` + message loop goroutine.
  - Configurable modifiers/key (default Ctrl+Shift+V).
  - Emits callback/channel; safe start/stop; conflict detection.
- `internal/platform/hotkey_other.go` stub.
- `internal/platform/clipboard_windows.go`
  - Native clipboard read/write via Win32 (`OpenClipboard`, `EmptyClipboard`, `SetClipboardData`, `GetClipboardData`).
  - Ownership-aware clear: only clear if clipboard still contains exact value previously written by app (and optional sequence check).
  - Configurable clear timeout.
- `internal/platform/clipboard_other.go` stub.
- `internal/platform/window_windows.go`
  - Foreground window capture/restore (`GetForegroundWindow`, `SetForegroundWindow`).
  - Always-on-top toggle, show/hide, position/resize helpers for Wails window handle.
  - Best-effort focus restoration.
- `internal/platform/paste_windows.go`
  - Controlled paste: capture target HWND, hide/focus target, send Ctrl+V via `SendInput`.
  - Safety checks: no paste if target missing; report unsupported/elevated cases.
- `internal/platform/tray_windows.go`
  - System tray icon using `Shell_NotifyIcon` + hidden message window.
  - Menu: Open KeyOne Pass, Quick Access, Lock Vault, Settings, Exit.
  - Callbacks into app.
- `internal/platform/autolock_windows.go`
  - Detect session lock/unlock (`WTSRegisterSessionNotification`) and idle timer.
- Stubs for non-Windows where appropriate.

### App layer
- `app.go`
  - Add Quick Access methods: `OpenQuickAccess()`, `CloseQuickAccess()`, `ToggleQuickAccess()`, `QuickAccessSearch(filter)`, `CopyUsername(id)`, `CopyPassword(id)`, `PastePassword(id)`, `GetQuickAccessData()`, `Lock()`, `GetPreferences()`, `SavePreferences()`.
  - Never return passwords in search/list responses; only on explicit copy/paste actions.
  - Track active window handle before showing quick access.
  - Manage auto-lock timer + lock on Windows session lock.
  - Manage tray lifecycle and single-instance mutex.
- `main.go`
  - Wails options: start hidden option support, single instance, frameless toggle handling hooks.
  - Register hotkey on startup; cleanup on shutdown.

### Vault/service
- `internal/vault/service.go`
  - Add `SearchQuickAccess(query)` returning safe view (no password/notes).
  - Add `Recent(limit)`, `Favorites(limit)`, `MostUsed(limit)`.
  - Add `MarkUsed(id)` (updates last accessed/access count) on explicit copy/paste.
  - Add preference storage (non-secret) in SQLite/meta table.
  - Add auto-lock settings (minutes, lock on idle/session lock).
  - Ensure locked checks on all quick-access retrieval/copy/paste paths.

### Store
- `internal/store/store.go`
  - Add `app_settings` table (key/value JSON) for non-sensitive preferences.
  - Add methods `GetSetting/SetSetting`.
  - Add query helpers for recent/frequent.

### Frontend
- `frontend/src/App.tsx`
  - Add quick-access mode route/state (`main` vs `quick-access`).
  - Listen for runtime events (`quick-access:open`, `vault:locked`, etc.).
  - Load quick-access data.
- `frontend/src/screens/QuickAccessScreen.tsx` (new)
  - Premium compact UI per UX plan.
  - Search, favorites/recent/results, multi-account grouping, keyboard navigation.
  - Copy/paste actions via Go bindings (no WebView clipboard for secrets).
  - Locked/unlock state.
- `frontend/src/components/QuickAccess*.tsx` as needed.
- `frontend/src/style.css` / tokens reuse; add minimal quick-access specific styles.
- Keep main app intact.

### Tests
- Go: `internal/platform/clipboard_test.go` (ownership logic with pure functions), `internal/vault/quick_access_test.go`, `internal/vault/autolock_test.go`, `internal/store/settings_test.go`.
- Frontend: `QuickAccessScreen.test.tsx` for search/keyboard/locked/empty states; update App tests.
- Native Windows APIs behind interfaces for unit tests; document manual Windows verification.

## Security Controls
- All secret copy/paste goes through Go.
- No plaintext passwords in list/search DTOs.
- Clipboard clear verifies ownership/value before clearing.
- Auto-lock zeros vault key (existing `LockVault`).
- Session lock event triggers lock.
- Quick access refuses when locked.
- No logging of secrets.

## Performance
- Preload safe metadata list in memory on unlock; refresh on CRUD.
- Local in-memory filter for search.
- Debounce UI input 30-50ms only if needed; prefer immediate.

## Incremental Order
1. Docs (this plan + UX plan).
2. Store settings + vault quick-access queries/tests.
3. Clipboard service + tests.
4. Hotkey/tray/window/paste Windows integration.
5. App bindings + auto-lock + lifecycle.
6. Quick Access frontend.
7. Main app integration/settings.
8. Run tests/build, update docs/ROADMAP/report.
