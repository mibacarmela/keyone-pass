# KeyOne Pass — Threat Model (Phase 1)

## Assumption validation check-in

Key assumptions used for this Phase 1 model:

- Single-user Windows 11 desktop, local vault only; no backend in Phase 1.
- Attacker may obtain the SQLite file and app logs but cannot run arbitrary code as the logged-in user while the vault is unlocked.
- Master password is user-chosen and entered only into the local Go core.
- WebView2/React UI is untrusted with respect to crypto: all secret-handling logic stays in Go.
- No clipboard, tray, hotkey, or network surface exists in Phase 1.

Open questions that would materially change the ranking:

1. Is a hardware-backed key (TPM/Windows Hello) required before enterprise rollout?
2. What is the policy for process dumps / debuggers on managed endpoints?
3. Are offline cached credentials required for shared vaults in later phases?

If these cannot be answered, the model below remains valid for local-first Phase 1 but is conditional for enterprise deployment.

## Executive summary

The highest-risk assets are plaintext credentials in process memory, the master password during unlock, and the wrapped vault key at rest. The main Phase 1 risks are weak user master passwords, tampered local storage, secret leakage through logs/UI, and memory exposure while unlocked. The design mitigates at-rest risks with Argon2id + AES-GCM and versioned authentication, but process-memory exposure remains inherent to Go desktop applications.

## Scope and assumptions

In scope: `app.go`, `internal/crypto`, `internal/store`, `internal/vault`, `frontend/src`, Wails config, SQLite at `%APPDATA%\KeyOne Pass`.
Out of scope: enterprise API, network sync, hotkey/tray/clipboard, installer/signing.
Evidence anchors are Phase 1 code files created in this repository.

## System model

### Primary components

- React UI (`frontend/src/App.tsx`, design system components): collects master password and credential edits; renders decrypted data returned by Go.
- Wails bridge (`app.go`): typed methods, no generic command execution.
- Vault service (`internal/vault/service.go`): session state, CRUD orchestration, search, analytics.
- Crypto core (`internal/crypto/*`): Argon2id, AES-GCM, HKDF, generator, strength analysis.
- SQLite store (`internal/store/store.go`): encrypted records and vault metadata.
- Windows DPAPI helper (`internal/platform/windows.go`): current-user secret protector.

### Data flows and trust boundaries

- User → UI: master password and credential fields (HTTPS not applicable; local WebView2). Validation in UI and again in Go.
- UI → Go: Wails binding calls carrying master password only during setup/unlock and credential DTOs during CRUD. No logging.
- Go → SQLite: encrypted payloads, wrapped key, verifier, non-secret metadata. Schema constraints and prepared statements.
- Go → UI: decrypted credential DTOs only on explicit requests; passwords excluded from list payloads.
- Go → Windows DPAPI: local protector bytes; CurrentUser scope, UI forbidden.

### Diagram

```mermaid
flowchart TD
  U["User"] --> UI["React UI"]
  UI --> G["Go Vault Service"]
  G --> C["Crypto Core"]
  G --> DB["SQLite Store"]
  G --> W["Windows DPAPI"]
  C --> DB
```

## Assets and security objectives

| Asset | Why it matters | Security objective |
|---|---|---|
| Master password | Only human-held secret; compromise unlocks entire vault | Confidentiality |
| Vault key | Decrypts all local credentials | Confidentiality, integrity |
| Credential passwords | Direct access to enterprise systems | Confidentiality |
| Credential metadata | Supports phishing/targeting | Confidentiality, integrity |
| SQLite file | Theft is realistic (backup/laptop loss) | Confidentiality, integrity |
| Logs | Common exfiltration sink | Confidentiality |
| App process memory | Holds decrypted records while unlocked | Confidentiality |

## Attacker model

### Capabilities

- Read user files, backups, or SQLite database.
- Observe UI screenshots or shoulder-surf.
- Submit malformed UI/binding input.
- Modify local database bytes to test tamper detection.
- Run automated UI interactions.

### Non-capabilities

- No network endpoints in Phase 1.
- Assumed inability to inject code into the running process or read process memory while unlocked.
- No OS administrator compromise assumed.

## Entry points and attack surfaces

| Surface | How reached | Trust boundary | Notes | Evidence |
|---|---|---|---|---|
| Master password form | UI lock screen | User → Go | Validated, never logged | `frontend/src/components/LockScreen.tsx`, `app.go` |
| Wails methods | Frontend binding calls | UI → Go | Explicit DTOs, errors mapped | `app.go` |
| SQLite file | Local filesystem | Disk → Go | Versioned authenticated envelopes | `internal/store/store.go` |
| Credential fields | UI editor | User → Go | Length limits, URL validation | `frontend/src/components/CredentialEditor.tsx` |
| DPAPI protector | Windows API | Go → OS | CurrentUser scope | `internal/platform/windows.go` |

## Top abuse paths

1. Attacker copies `keyone.db` → offline brute force → mitigated by Argon2id with per-vault salt; weak master passwords remain vulnerable.
2. Attacker flips ciphertext bytes → app rejects GCM authentication → no plaintext returned.
3. Attacker submits huge/invalid fields → Go validation rejects them before storage.
4. Developer logs a credential DTO → prohibited by secret redaction policy and tests; no plaintext logging calls in core.
5. Malicious UI script attempts arbitrary crypto → no crypto exposed to frontend; all operations are Go-bound methods.
6. Attacker swaps vault meta version/params → parser validation and authenticated AAD reject mismatch.
7. User leaves vault unlocked → any local user with UI access can read records; auto-lock is recommended in Phase 2.
8. Process dump while unlocked → plaintext memory exposed; documented Go limitation.

## Threat model table

| ID | Source | Prerequisites | Action | Impact | Assets | Existing controls | Gaps | Recommended mitigations | Detection | Likelihood | Impact | Priority |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| TM-001 | Offline attacker | Copied DB | Brute-force master password | Full vault compromise | Master password, vault key | Argon2id 64MiB/3/4, salt | Weak user passwords | Enforce minimum length, optional complexity policy | Failed unlock counter | Medium | High | High |
| TM-002 | Offline attacker | Writable DB | Tamper with encrypted record | Integrity loss, possible app failure | Credentials, DB | AES-GCM + versioned AAD | No tamper alert yet | Surface corruption error, audit in Phase 3 | Error telemetry (no secrets) | Medium | Medium | Medium |
| TM-003 | Local user | Unlocked app | Shoulder-surf or UI read | Credential exposure | Credentials | Password hidden by default, reveal toggle explicit | No auto-lock in Phase 1 | Auto-lock after idle in Phase 2 | UI focus events | Medium | High | High |
| TM-004 | Malicious input | UI/binding | Oversized/malformed fields | Crash or storage corruption | Store | Validation in Go and UI | Need fuzz tests | Table-driven validation tests | Panic recovery logs (no secrets) | Low | Medium | Low |
| TM-005 | Developer/tooling | Logging | Secret written to log | Permanent secret exposure | All secrets | No secret logging in core | Static analysis not yet configured | Add log redaction lint in CI | Log scanning | Low | High | Medium |
| TM-006 | Local privileged attacker | Debugger/process dump | Read unlocked memory | Full vault compromise | Vault key, credentials | Zeroize best-effort | Go GC/strings cannot guarantee | OS hardening, minimize plaintext lifetime | EDR alerts | Low | Critical | Medium |
| TM-007 | Offline attacker | DB + DPAPI blob | Try to decrypt protector | Local key exposure | DPAPI protector | CurrentUser DPAPI | Machine compromise defeats DPAPI | Document scope; later TPM integration | Windows security logs | Low | High | Medium |

## Criticality calibration

- Critical: full vault compromise without user interaction or from a remote unauthenticated position (none in Phase 1).
- High: offline brute force of a weak master password; unlocked UI exposure.
- Medium: integrity tampering without plaintext disclosure; memory disclosure requiring local privileged access.
- Low: invalid input causing a controlled error with no data loss.

## Focus paths for security review

| Path | Why | Threats |
|---|---|---|
| `internal/crypto/vault.go` | Key derivation and envelope correctness | TM-001, TM-002 |
| `internal/crypto/record.go` | Nonce/AAD handling | TM-002, TM-005 |
| `internal/vault/service.go` | Session lifetime and DTO filtering | TM-003, TM-005 |
| `internal/store/store.go` | Persistence and schema constraints | TM-002, TM-004 |
| `app.go` | Wails binding surface | TM-004, TM-005 |
| `frontend/src/components/CredentialEditor.tsx` | User input and password reveal behavior | TM-003, TM-004 |
