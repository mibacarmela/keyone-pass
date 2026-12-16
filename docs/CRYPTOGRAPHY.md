# KeyOne Pass Cryptography

## Version 1 design (Phase 1)

KeyOne Pass uses standard, maintained primitives only. No custom ciphers, hashes, or MACs are implemented.

### Enrollment

1. Generate `vaultKey` = 32 bytes from `crypto/rand`.
2. Generate `salt` = 16 bytes from `crypto/rand`.
3. Derive `wrapKey = Argon2id(masterPassword, salt, time=3, memory=64MiB, threads=4, keyLen=32)`.
4. Wrap `vaultKey` with AES-256-GCM under `wrapKey`, unique 96-bit nonce, AAD = versioned context string.
5. Store a verifier: AES-256-GCM encryption of fixed label under an HKDF-derived `verifierKey`, AAD includes context and version.
6. Persist version, salt, KDF parameters, wrapped key, verifier, and timestamps in `vault_meta`.

The master password is never stored. Only the wrapped vault key and verifier are stored.

### Unlock

1. Load `vault_meta`, parse version and parameters.
2. Derive `wrapKey` from supplied password and stored salt/params.
3. Decrypt wrapped `vaultKey`; failure returns a generic "invalid master password" error.
4. Verify `verifierKey` and verifier; any mismatch fails authentication.
5. Hold `vaultKey` in memory for the unlocked session only.

### Records

Each credential's sensitive JSON payload (title, URL, username, password, notes, tags) is encrypted with AES-256-GCM using a key derived via HKDF-SHA256 from `vaultKey` with info `keyone-pass/record/v1`. A fresh random nonce is used for every write. Versioned binary envelope:

```
"KOP1" | uint32 version | 12-byte nonce | ciphertext+tag
```

Non-secret operational fields (IDs, category enum, favorite, timestamps) live in SQLite columns. Search decrypts unlocked records in Go and filters there; no plaintext index is persisted.

### Key separation

- Wrap key: Argon2id output, used only for the wrapped vault key.
- Record key: HKDF(vaultKey, info=`keyone-pass/record/v1`).
- Verifier key: HKDF(vaultKey, info=`keyone-pass/verifier/v1`).
- Context strings are bound as AAD so payloads cannot be moved between purposes.

### Windows DPAPI

Phase 1 protects a local key protector with Windows DPAPI (`CryptProtectData`/`CryptUnprotectData`, `CRYPTPROTECT_UI_FORBIDDEN`) scoped to the current Windows user. It is not a replacement for the master password. Later phases will use DPAPI as part of device registration.

### Randomness and passwords

- All salts, keys, nonces, and generated passwords use `crypto/rand`.
- Generated passwords are GETRANDOM-based with character-class constraints and rejection sampling to avoid modulo bias.
- Strength analysis is local/offline and never sends password data anywhere.

### Memory limitations

Go strings are immutable and the garbage collector may copy byte slices. Zeroization of `[]byte` is best-effort only. The UI must not log or persist plaintext passwords; the Go core clears byte slices where practical. A process dump or debugger on an unlocked machine can expose vault contents. Full protection against such attackers requires OS hardening outside this application.

### Shared vaults (Phase 3 design intent)

Shared vault access will use per-user public-key wrapping: each member receives a vault key wrapped to their device/public key. Revocation requires rotating the vault key, re-wrapping for remaining members, and invalidating cached content on offline devices. Administrators must not receive implicit plaintext access. Previously downloaded credentials cannot be cryptographically recalled; offline device policy and remote wipe are necessary compensating controls.
