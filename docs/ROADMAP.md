# KeyOne Pass Roadmap

Status key: `[ ]` not started, `[~]` in progress, `[x]` verified complete.

## Phase 1 �?" Desktop Foundation

- [x] Inspect repository and toolchain
- [x] Initialize Wails React + TypeScript project
- [x] Create architecture and implementation plan
- [x] Create threat model, cryptography, security, and design system docs
- [x] Implement Go crypto core and tests �?" Argon2id/AES-GCM/HKDF/versioned envelopes; `go test ./internal/crypto`
- [x] Implement SQLite store and tests �?" pure-Go SQLite; `go test ./internal/store`
- [x] Implement vault service and tests �?" CRUD/search/favorites/analytics/lock; `go test ./internal/vault`
- [x] Wire Wails bindings �?" all Phase 1 methods generated and bound; Wails build succeeded
- [x] Build complete design system �?" tokens, primitives, Tailwind, Inter, accessible states
- [x] Implement lock screen and app shell
- [x] Implement Overview, My Vault, Favorites, Recently Used, Security Center, placeholder screens
- [x] Implement credential CRUD/search/favorites/copy/open
- [x] Run and pass Go + frontend tests
- [x] Build Windows executable �?" `build/bin/keyone-pass.exe` built

## Phase 2 �?" Premium Quick Access & Windows Integration

- [x] Inspect Phase 1 and define Phase 2 UX/implementation plans (`docs/PHASE_2_UX_PLAN.md`, `docs/PHASE_2_IMPLEMENTATION_PLAN.md`)
- [x] Add non-sensitive app settings storage (SQLite `app_settings`) with tests
- [x] Add vault quick-access summaries (no password/notes), recent/favorites data, explicit secret-action retrieval, and preference model with tests
- [x] Implement native Windows clipboard copy/read/clear with ownership-aware auto-clear logic (testable pure logic + Win32 implementation)
- [x] Implement native Windows global hotkey manager (`Ctrl+Shift+V`, RegisterHotKey message loop)
- [x] Implement native Windows tray integration (open/quick access/lock/settings/exit + session-lock notification hook)
- [x] Implement focus capture/restore and controlled paste primitives (Win32 foreground + SendInput Ctrl+V)
- [x] Wire app lifecycle: single-instance mutex, hotkey/tray startup, auto-lock timer, lock-on-session-lock event, hide-to-tray on close
- [x] Implement Quick Access React screen (search, favorites/recent, multi-account groups, keyboard navigation, copy/paste actions, locked state)
- [x] Implement real Settings screen (auto-lock, clipboard clear, session-lock, shortcut preference display)
- [x] Regenerate/bind Wails methods and build Windows executable
- [x] Run Go tests and frontend build/tests
- [~] Manual Windows runtime verification (global hotkey across apps, tray menu behavior, real paste into target app, session-lock event) �?" code implemented; requires interactive Windows desktop validation

## Phase 3 �?" Enterprise Backend
[ ] Not started.

## Phase 4 �?" Enterprise Security
[ ] Not started.

## Phase 5 �?" Smart Features
[ ] Not started.

## Phase 6 �?" Production
[ ] Not started.

## Post-Phase 2 Enhancements (Implemented)

- [x] Browser extension MVP (Chrome/Edge) with local desktop bridge (token-authenticated localhost API)
- [x] Extension autofill chooser for multiple accounts
- [x] Extension save-prompt flow (capture login and save/update in local vault when unlocked)
- [x] Stable bridge connection settings (fixed local port + persisted token)
- [x] Recovery key flow for master-password reset (offline key)
- [x] Secure Files encrypted vault (AES-GCM via vault key) with per-file expiry policy
- [x] SMTP settings + test email
- [x] Alert policy + local audit logs (failed unlock threshold, secure-file auto-delete alerts)
- [~] Browser extension production hardening (broader site compatibility, native messaging/installer UX, deeper automated tests)
