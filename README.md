# 🔐 KeyOne Pass

<h1 align="center">KeyOne Pass</h1>

<p align="center">
  <strong>One Vault. Total Control. Advanced Security.</strong>
</p>

<p align="center">
  A modern password and digital credential management platform designed to protect your passwords, sensitive files, and digital identity.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-Desktop-0078D4?style=for-the-badge&logo=windows&logoColor=white"/>
  <img src="https://img.shields.io/badge/Security-First-16A34A?style=for-the-badge&logo=shield&logoColor=white"/>
  <img src="https://img.shields.io/badge/Go-Powered-00ADD8?style=for-the-badge&logo=go&logoColor=white"/>
  <img src="https://img.shields.io/badge/React-TypeScript-3178C6?style=for-the-badge&logo=react&logoColor=white"/>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Privacy-Local--First-success?style=flat-square"/>
  <img src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-blue?style=flat-square"/>
  <img src="https://img.shields.io/badge/Product-KeyOne%20Security-black?style=flat-square"/>
</p>

---

## Current Status

- **Phase 1 (Desktop Foundation):** implemented
- **Phase 2 (Premium Quick Access & Windows Integration):** implemented in code; manual Windows runtime verification is still recommended (global hotkey/tray/paste/session-lock across real apps)
- **Post-Phase 2 enhancements:** browser extension bridge MVP, recovery key, secure files vault, SMTP alerts/logging
- **Phase 3+ (enterprise backend/sync/SSO/MFA):** not started

## 🛡️ Your Digital Security, All in One Place.

Your passwords, accounts, and sensitive documents deserve the highest level of protection.

**KeyOne Pass** is a security-focused password management solution built to help individuals and organizations securely manage their digital credentials.

From encrypted password storage to secure file management, browser integration, and security notifications, KeyOne Pass brings essential digital protection into one streamlined experience.

**Your data. Your vault. Your control.**

## ✨ Powerful Security Features

- **Advanced Password Protection:** encrypted local vault, master password, lock/unlock, search, favorites.
- **Quick Access (Windows):** global shortcut, quick copy/paste flow, tray integration, auto-lock options.
- **Secure File Storage:** encrypted local file vault with per-file expiry policy.
- **Recovery Key:** offline recovery key for master-password reset flow.
- **Email Security / Alerts:** SMTP settings, test email, alert policy, local audit logs.
- **Browser Integration (MVP):** Chrome/Edge extension connected to desktop app via local token-protected bridge, autofill and save prompt.

## 🔒 Security Is Our Foundation

- **Strong Encryption:** cryptographic protection for sensitive stored information.
- **Protected Vault Access:** master-password-based access control.
- **Local-First Privacy:** core vault functionality operates locally.
- **Secure Data Handling:** sensitive actions handled by Go backend/vault layers.
- **Recovery:** master password cannot be recovered without a recovery key.

## ⚡ Built With Modern Technology

| Technology | Purpose |
|---|---|
| Go | Secure backend application logic |
| Wails v2 | Native Windows desktop framework |
| React + TypeScript | Frontend UI |
| Vite | Frontend build and development |
| SQLite (local) | Encrypted local vault storage |

## 🖥️ System Requirements

| Dependency | Requirement |
|---|---|
| Windows | Windows 10 / 11 |
| WebView2 | Microsoft Edge WebView2 Runtime |
| Go | 1.21+ |
| Node.js | 22+ |
| Wails CLI | v2.x |

## Download (Recommended)

For most users, no build is needed:

1. Open: https://github.com/mibacarmela/keyone-pass/releases/latest
2. Download **`keyone-pass-windows-amd64-installer.exe`** (recommended) or **`keyone-pass-windows-amd64.exe`** (portable).
3. Run the file and install/open KeyOne Pass.

> If Windows SmartScreen shows a warning (unsigned build), click **More info** → **Run anyway** only if the file was downloaded from the official KeyOne Pass release page.

## Developer Setup

```powershell
cd C:\xampp\htdocs\keyvulte
cd frontend
npm install
cd ..
```

## Development

```powershell
cd C:\xampp\htdocs\keyvulte
$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"
wails dev
```

## Production Build

```powershell
cd C:\xampp\htdocs\keyvulte
$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"
wails build
```

Output:

```text
build/bin/keyone-pass.exe
```

## Tests

```powershell
cd C:\xampp\htdocs\keyvulte
go test ./...
```

```powershell
cd C:\xampp\htdocs\keyvulte\frontend
npm test -- --run
```

## Browser Extension (MVP)

The extension lives in `browser-extension/` and connects to the running desktop app via a local authenticated bridge.

1. Open the desktop app and unlock the vault.
2. Go to **Settings → Browser extension** and copy the Bridge URL + Pairing token.
3. Open `chrome://extensions` / `edge://extensions`, enable Developer mode, click **Load unpacked**, and select `browser-extension/`.
4. Open the extension popup, paste URL/token, and click **Connect**.
5. On supported login pages, KeyOne can autofill matching credentials and offer to save new logins.

Notes:
- Vault must be unlocked for autofill/save.
- The extension communicates only with the local desktop bridge (token required).
- Autofill/save detection is MVP quality and may need per-site tuning.

## 📚 Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Threat Model](docs/THREAT_MODEL.md)
- [Cryptographic Design](docs/CRYPTOGRAPHY.md)
- [Security Documentation](docs/SECURITY.md)
- [Design System](docs/DESIGN_SYSTEM.md)
- [Implementation Documentation](docs/IMPLEMENTATION_PLAN.md)
- [Product Roadmap](docs/ROADMAP.md)
- [Phase 2 Report](docs/PHASE_2_REPORT.md)
- [Release & Signing](docs/RELEASE.md)

## 🎯 Roadmap

- **Phase 1:** Core local vault ✅
- **Phase 2:** Quick Access + Windows integration ✅ (manual desktop verification pending)
- **Phase 3+:** Backend, sync, MFA/SSO, enterprise features ⏳

See [docs/ROADMAP.md](docs/ROADMAP.md) for details.

---

<p align="center">
  <strong>KEYONE PASS</strong>
  <br/>
  Secure Your Digital World.
  <br/><br/>
  <sub>Developed by KeyOne Security</sub>
  <br/>
  <a href="https://key1sec.tech">key1sec.tech</a>
</p>
