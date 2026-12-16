# Dependency choices

Pinned or manifest-locked versions used by Phase 1. Versions are recorded in `go.mod`, `go.sum`, `frontend/package.json`, and `frontend/package-lock.json`.

## Go

- `github.com/wailsapp/wails/v2 v2.17.3` — Windows desktop framework and typed binding generation. Chosen because it embeds WebView2, supports Go core + React frontend, and avoids shipping a browser runtime.
- `modernc.org/sqlite v1.64.0` — pure-Go SQLite. Chosen to avoid requiring a C toolchain for Windows builds.
- `golang.org/x/crypto v0.57.0` — Argon2id, HKDF, and AES-GCM support through the Go standard library.
- `github.com/google/uuid v1.6.0` — RFC 4122 credential identifiers.
- `golang.org/x/sys v0.49.0` — Windows API integration for DPAPI.

## Frontend

- React 19.1, TypeScript 5.6, Vite 7 — Wails React-TS template toolchain.
- Tailwind CSS 3.4.17 — stable utility CSS framework for the token-based design system.
- lucide-react — consistent line-icon set matching the enterprise visual direction.
- clsx — conditional class composition.
- @fontsource/inter — locally bundled Inter font; no network font dependency.
- Vitest 2.1.9, React Testing Library 16.1.0, jsdom 25.0.1, @testing-library/jest-dom 6.6.3 — frontend unit tests.

Rationale: all chosen dependencies are widely used, maintained, and avoid runtime network requirements. Production dependencies audit clean (`npm audit --omit=dev`: 0 vulnerabilities). Development dependencies currently report known advisories in older test-tooling transitive packages; these do not ship in the application bundle and should be addressed during Phase 6 hardening.
