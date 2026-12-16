# Release & Signing

## Artifacts

Release builds should publish:

- `keyone-pass-windows-amd64.exe` (portable executable)
- `keyone-pass-windows-amd64-portable.zip` (portable zip)
- `keyone-pass-windows-amd64-installer.exe` (NSIS installer, when built)
- `SHA256SUMS.txt` (checksums)

## Local Build

```powershell
cd C:\xampp\htdocs\keyvulte
$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"
wails build -clean
```

Output: `build/bin/keyone-pass.exe`

## Local NSIS Installer Build

Requires NSIS (`makensis`) installed.

```powershell
cd C:\xampp\htdocs\keyvulte
$env:Path = "C:\Program Files\Go\bin;$env:USERPROFILE\go\bin;$env:Path"
wails build -nsis
```

## Authenticode Signing (Windows)

Signing requires a code-signing certificate (`.pfx`). Do **not** commit certificates or passwords to Git.

### Local signing

```powershell
$signtool = "C:\Program Files (x86)\Windows Kits\10\App Certification Kit\signtool.exe"
& $signtool sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /f .\codesign.pfx /p "YOUR_PASSWORD" .\build\bin\keyone-pass.exe
& $signtool verify /pa .\build\bin\keyone-pass.exe
```

Also sign the installer before publishing:

```powershell
& $signtool sign /fd SHA256 /tr http://timestamp.digicert.com /td SHA256 /f .\codesign.pfx /p "YOUR_PASSWORD" .\build\bin\keyone-pass-amd64-installer.exe
```

## GitHub Actions Release

Workflow: `.github/workflows/release.yml`

Trigger:
- push a tag like `v0.2.0`
- or run manually (`workflow_dispatch`)

The workflow:
1. Builds Windows executable
2. Builds NSIS installer
3. Optionally signs files (if secrets exist)
4. Packages zip + SHA256 checksums
5. Publishes GitHub Release assets

### Required GitHub Secrets (for signing)

- `WINDOWS_CERT_PFX_BASE64` — base64-encoded `.pfx`
- `WINDOWS_CERT_PASSWORD` — certificate password

If secrets are not set, the release is built unsigned.

## Release Checklist

- [ ] Tests pass (`go test ./...`, frontend tests/build)
- [ ] Version/tag updated
- [ ] Release notes reviewed
- [ ] EXE/installer tested on clean Windows VM
- [ ] Artifacts signed (Authenticode)
- [ ] SHA256 checksums published
- [ ] GitHub Release published
