# KeyOne Pass — Architecture (Phase 1)

## Purpose

KeyOne Pass is a Windows desktop password manager. Phase 1 delivers a local-first encrypted vault with a premium Wails/React application shell, credential CRUD, search, favorites, and lock/unlock. No backend or cloud synchronization is included in Phase 1.

## System shape

```
React + TypeScript UI (Wails WebView2)
        |
        | Wails bindings (typed Go methods)
        v
Go application core
  - VaultService (session state, lock/unlock, CRUD orchestration, analytics)
  - Crypto (Argon2id, AES-256-GCM, envelope encryption, versioned payloads)
  - Store (SQLite via modernc.org/sqlite, pure Go)
  - Windows integration stubs (Phase 2 implements real hotkey/tray/clipboard)
        |
        v
SQLite database in %APPDATA%\KeyOne Pass\keyone.db
```

## Process and trust boundaries

- UI process and Go core run in the same desktop process. Wails bindings are the only supported bridge. The UI must not perform cryptography.
- The master password crosses the UI → Go boundary only during setup/unlock and is cleared in Go after key derivation. It is never returned to the UI, logged, persisted, or sent over the network.
- The vault key exists in Go process memory only while unlocked. It is used to decrypt records on demand for CRUD/analytics and is zeroized on lock.
- SQLite stores encrypted credential records and metadata. Titles/usernames/URLs are encrypted in Phase 1; non-secret operational metadata (IDs, timestamps, favorite flag, category key, tags) is stored in clear columns to support search and sorting without decrypting every row.
- Local key material required across restarts is protected with Windows DPAPI. Phase 1 uses DPAPI for the master-password verifier helper; Phase 2/4 extends this to device keys.

## Crypto design summary

- KDF: Argon2id, 64 MiB, 3 iterations, parallelism 4, 16-byte random salt. Parameters are versioned with the vault header.
- Content cipher: AES-256-GCM, 96-bit random nonce per encryption operation, 16-byte tag.
- Vault key: 32 random bytes generated at enrollment.
- Envelope: `wrap_key = Argon2id(masterPassword, salt, params)`; wrapped vault key stored as versioned GCM payload.
- Verifier: authenticated encryption of a fixed label under the vault key with a dedicated info string; no password hash is stored.
- Key separation via HKDF-SHA256 with distinct info strings (`vault-record`, `vault-verifier`).
- Record payload format: `KOP1` magic, version, nonce, ciphertext. Tampering fails authentication.
- Go cannot guarantee zeroization because of garbage collection and string immutability. Phase 1 zeroes byte slices where possible and documents the limitation in `docs/CRYPTOGRAPHY.md`.

## Data model

`vault_meta`: one row holding version, salt, KDF params, wrapped vault key, verifier, creation time.

`credentials`: id, encrypted payload, category, favorite flag, timestamps, last accessed, tags JSON, version. Search is performed by decrypting unlocked records and filtering in Go; this avoids leaking plaintext search indexes to disk.

## Navigation hierarchy

- Lock screen (unlock or create vault)
- App shell
  - Overview
  - My Vault
  - Shared Vaults (Phase 3 placeholder with real explanatory empty state)
  - Favorites
  - Recently Used
  - Security Center
  - Devices (Phase 4 placeholder with real explanatory empty state)
  - Settings

All Phase 1 screens consume data from Go bindings. No hardcoded demo records.

## Phase boundaries

- Phase 1 (this delivery): local encrypted vault, UI shell, dashboard, credential CRUD, search, favorites, security findings, lock/unlock, tests.
- Phase 2: global hotkey, floating Quick Access window, clipboard, tray, recent usage tracking.
- Phase 3+: backend, sync, sharing, MFA/SSO, policies, installer/signing.

## Windows-specific risks

- WebView2 runtime dependency (present on Windows 11; must be checked by installer in Phase 6).
- DPAPI is user- or machine-scoped and must be consistently scoped to `CurrentUser`.
- Go's pure-Go SQLite avoids a C toolchain but has different performance characteristics from CGO SQLite.
- Global hotkey and controlled paste require foreground-window APIs and careful focus restoration (Phase 2).
- Third-party clipboard managers can read clipboard contents; documented limitation.

## Dependency choices (pinned in manifests)

- Wails v2.17.3 — desktop framework and binding generator.
- React 19.1 / TypeScript 5.6 / Vite 7 — UI toolchain from Wails template.
- Tailwind CSS 3.4.17 — stable utility-first styling.
- lucide-react — consistent icon language.
- Vitest 2 / React Testing Library 16 / jsdom 25 — frontend unit tests.
- modernc.org/sqlite v1.40.1 — pure-Go SQLite, avoids CGO on Windows.
- golang.org/x/crypto v0.57.0 — maintained Argon2id, HKDF, AES-GCM implementations.
- google/uuid v1.6.0 — RFC 4122 IDs.
