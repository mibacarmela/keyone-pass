# KeyOne Pass

Enterprise password manager for Windows, built with Go + Wails + React + TypeScript. Phase 1 delivers a local-first encrypted vault with credential CRUD, search, favorites, and lock/unlock.

## Requirements

- Windows 10/11 with WebView2 runtime
- Go 1.26+
- Node.js 22+
- Wails CLI: `go install github.com/wailsapp/wails/v2/cmd/wails@v2.17.3`

## Development

```powershell
$env:Path = "C:\Program Files\Go\bin;C:\Users\$env:USERNAME\go\bin;$env:Path"
cd C:\xampp\htdocs\keyvulte
wails dev
```

## Build Windows executable

```powershell
cd C:\xampp\htdocs\keyvulte
wails build
```

Executable: `build/bin/keyone-pass.exe`

## Tests

```powershell
$env:Path = "C:\Program Files\Go\bin;$env:Path"
cd C:\xampp\htdocs\keyvulte
go test ./...
cd frontend
npm test -- --run
```

## Documentation

- `docs/IMPLEMENTATION_PLAN.md`
- `docs/ARCHITECTURE.md`
- `docs/THREAT_MODEL.md`
- `docs/CRYPTOGRAPHY.md`
- `docs/SECURITY.md`
- `docs/DESIGN_SYSTEM.md`
- `docs/ROADMAP.md`

Phase 2+ features (global hotkey, floating Quick Access window, clipboard, tray, backend, sync, MFA/SSO) are intentionally not implemented in Phase 1.
