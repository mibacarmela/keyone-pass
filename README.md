# KeyOne Pass

**KeyOne Pass** is a secure, local-first password manager for Windows, built with Go, Wails, React, and TypeScript.

Phase 1 provides an encrypted local password vault with credential management, search, favorites, and secure vault locking and unlocking.

## Technology Stack

- **Backend:** Go
- **Desktop Framework:** Wails v2
- **Frontend:** React + TypeScript
- **Build Tool:** Vite
- **Platform:** Windows 10 / 11
- **Storage:** Encrypted local vault

## System Requirements

Make sure the following dependencies are installed:

| Dependency | Requirement |
|---|---|
| Windows | Windows 10 / 11 |
| WebView2 | Microsoft Edge WebView2 Runtime |
| Go | 1.26+ |
| Node.js | 22+ |
| Wails CLI | v2.17.3 |

### Install Wails CLI

Open PowerShell and execute:

```powershell
go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.3
```

Add Go and Wails to your current PowerShell PATH:

```powershell
$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"
```

Verify the installation:

```powershell
go version
wails version
node --version
npm --version
```

## Project Setup

Navigate to the project directory:

```powershell
cd C:\xampp\htdocs\keyvulte
```

Install frontend dependencies:

```powershell
cd frontend
npm install
cd ..
```

## Development

Start the application in development mode:

```powershell
cd C:\xampp\htdocs\keyvulte

$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"

wails dev
```

This starts the Wails development environment with frontend hot reload.

## Production Build

Build the Windows desktop application:

```powershell
cd C:\xampp\htdocs\keyvulte

$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"

wails build
```

**Output executable:**

```text
build/bin/keyone-pass.exe
```

## Running Tests

### Backend Tests (Go)

Run from the project root:

```powershell
cd C:\xampp\htdocs\keyvulte

$env:Path = "C:\Program Files\Go\bin;$env:Path"

go test ./...
```

### Frontend Tests

Run from the frontend directory:

```powershell
cd C:\xampp\htdocs\keyvulte\frontend

npm test -- --run
```

## Project Documentation

The following documentation is available in the `docs/` directory:

| Document | Description |
|---|---|
| `IMPLEMENTATION_PLAN.md` | Development plan and implementation phases |
| `ARCHITECTURE.md` | System architecture |
| `THREAT_MODEL.md` | Security threat analysis |
| `CRYPTOGRAPHY.md` | Encryption and cryptographic design |
| `SECURITY.md` | Security implementation and policies |
| `DESIGN_SYSTEM.md` | UI/UX design guidelines |
| `ROADMAP.md` | Product roadmap and future features |

## Development Roadmap

### Phase 1 — Core Password Manager

- Local encrypted password vault
- Secure master password authentication
- Credential creation, editing, and deletion
- Search and filtering
- Favorites
- Vault lock and unlock

### Phase 2+ — Advanced Features

The following features are planned for future development and are not included in Phase 1:

- Global keyboard shortcuts
- Floating Quick Access window
- Secure clipboard integration
- System tray integration
- Backend infrastructure
- Encrypted cloud synchronization
- Multi-factor authentication (MFA)
- Enterprise SSO integration

## Security Philosophy

KeyOne Pass follows a security-first, local-first architecture.

The application is designed to protect stored credentials through encryption, controlled vault access, and secure application workflows.

Security-sensitive features must be implemented and verified before being considered production-ready.

---

**KeyOne Pass — Your credentials. Your control. Your security.**
