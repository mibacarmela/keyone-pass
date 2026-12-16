# KeyOne Pass — Implementation Plan

## Phase 1 acceptance criteria

1. User can create a master password and a local encrypted vault.
2. User can lock and unlock the vault with the master password. Wrong passwords fail without exposing secrets.
3. User can create, edit, delete, favorite, search, copy username/password, and open a website for credentials.
4. Dashboard, Security Center, and all shell screens display real data derived from the local vault.
5. Passwords are hidden by default and never logged or sent to the UI except when explicitly requested for editing/copy.
6. Automated tests verify crypto, storage persistence, corruption handling, CRUD, favorite/search behavior, lock/unlock, and UI interactions.

## Delivery order

1. Repository inspection and toolchain verification (complete)
2. Architecture, threat model, crypto, security, design system, roadmap docs (this phase)
3. Go core
   - `internal/crypto`: Argon2id envelope, AES-GCM, HKDF, generator, strength analysis
   - `internal/store`: SQLite schema and persistence
   - `internal/vault`: service, session, DTOs, CRUD, search, analytics
   - `app.go`: Wails-bound API surface with strict error mapping
4. React UI
   - design tokens and reusable primitives
   - lock screen, shell, overview, vault, editor, security center, simple placeholders for later phases
   - Wails binding client and hooks
   - tests
5. Build and run
   - `wails dev`
   - `wails build`
   - `go test ./...`
   - `npm test -- --run`

## Non-goals for Phase 1

- Enterprise backend, users, teams, orgs, RBAC, audit service
- Cloud sync and shared vault cryptography
- Real global hotkey, floating window, clipboard, tray
- Autofill / browser integration
- Installer, code signing, updates

These are deliberately deferred; no Phase 2+ behavior will be simulated or claimed as complete.
