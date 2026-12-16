# KeyOne Pass Security Policy (Phase 1)

## Secret handling

- Master passwords: accepted by Go methods during setup/unlock, used for Argon2id, never returned, logged, persisted, or transmitted.
- Vault key: memory only while unlocked; zeroized best-effort on lock.
- Credential passwords: encrypted at rest; decrypted in Go only for explicit read/copy/edit requests; absent from list DTOs.
- Logs: only non-secret status/error messages. No request/response bodies containing credentials are logged.

## Local storage

- SQLite file in `%APPDATA%\KeyOne Pass\keyone.db` with restrictive directory permissions where supported.
- All credential payloads are versioned AES-256-GCM envelopes.
- Vault metadata stores wrapped vault key, verifier, salt, and KDF parameters; no plaintext master password.
- Windows DPAPI protects a local key protector for future device features.

## UI rules

- Passwords hidden by default.
- No password values in DOM attributes, browser storage, or console logs.
- Copy operations are explicit user actions and go through Go; clipboard clearing is Phase 2.
- Wails dev server must never be exposed outside localhost.

## Input validation

- Master password length is 10–256 Unicode characters (code points). Multibyte characters are counted once, consistently in the UI and Go validation.
- Titles 1–200 chars; usernames <= 256; passwords <= 1024; notes <= 8000; tags <= 20 items.
- URLs must parse as http/https; empty is allowed.
- Category is an enum.

## Development rules

- Never commit real credentials.
- Never add a log statement containing a secret.
- Use `crypto/rand`; never `math/rand` for security values.
- Keep cryptography in Go; do not port it to TypeScript.
- Review dependency updates before bumping pinned versions.

## Incident guidance

If a secret is suspected in logs or source history: rotate the affected credential immediately, purge the secret from logs/history, and record the event in the project security register (audit service arrives in Phase 3).
