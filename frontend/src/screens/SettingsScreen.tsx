import { useEffect, useState } from 'react'
import { Download, Puzzle, Save, Shield, Timer, Keyboard } from 'lucide-react'
import { BrowserBridgeStatus, ExportVault, GetAlertPolicy, GetPreferences, GetSMTPSettings, HasRecovery, ImportVault, ListAuditLogs, RevealBrowserExtension, SaveAlertPolicy, SavePreferences, SaveSMTPSettings, SetupRecovery, TestSMTP } from '../../wailsjs/go/main/App'
import type { Preferences } from '../types'
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Select, useToast } from '../components/ui'

const autoLockOptions = [
  { value: '1', label: '1 minute' },
  { value: '5', label: '5 minutes' },
  { value: '10', label: '10 minutes' },
  { value: '15', label: '15 minutes' },
  { value: '0', label: 'Never (not recommended)' },
]

export function SettingsScreen() {
  const toast = useToast()
  const [prefs, setPrefs] = useState<Preferences | null>(null)
  const [saving, setSaving] = useState(false)
  const [bridge, setBridge] = useState<any>(null)
  const [smtp, setSmtp] = useState<any>({ host:'', port:587, username:'', password:'', from:'', to:'', useTLS:true, enabled:false })
  const [smtpBusy, setSmtpBusy] = useState(false)
  const [hasRecovery, setHasRecovery] = useState<boolean>(false)
  const [recoveryCode, setRecoveryCode] = useState<string>('')
  const [alertPolicy, setAlertPolicy] = useState<any>({ failedUnlockThreshold: 5, notifyOnAutoDelete: true, notifyOnFailedUnlock: true })
  const [logs, setLogs] = useState<any[]>([])
  const [importFormat, setImportFormat] = useState<string>('auto')
  const [ioBusy, setIoBusy] = useState(false)
  const [exportPassword, setExportPassword] = useState('')
  const [importPassword, setImportPassword] = useState('')

  useEffect(() => {
    void (async () => {
      try {
        const [p, b, s, hr, ap, al] = await Promise.all([GetPreferences(), BrowserBridgeStatus().catch(() => null), GetSMTPSettings().catch(() => null), HasRecovery().catch(() => false), GetAlertPolicy().catch(() => null), ListAuditLogs().catch(() => [])])
        setPrefs(p as Preferences)
        setBridge(b)
        if (s) setSmtp(s)
        setHasRecovery(!!hr)
        if (ap) setAlertPolicy(ap)
        if (Array.isArray(al)) setLogs(al)
      } catch (e) {
        toast.error('Could not load settings', { description: String(e) })
      }
    })()
  }, [toast])

  const save = async () => {
    if (!prefs) return
    setSaving(true)
    try {
      await SavePreferences(prefs)
      toast.success('Settings saved')
    } catch (e) {
      toast.error('Could not save settings', { description: String(e) })
    } finally {
      setSaving(false)
    }
  }

  if (!prefs) {
    return <div className="text-13 text-muted-strong">Loading settings…</div>
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Settings</p>
        <h1 className="mt-1 text-28 font-semibold text-text">Preferences</h1>
        <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">Configure Quick Access and local security behavior. Settings are stored locally on this device.</p>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card padding="md">
          <CardHeader>
            <div>
              <CardTitle>Quick Access</CardTitle>
              <CardDescription>Global shortcut and quick access behavior.</CardDescription>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-control bg-blue/10 text-blue"><Keyboard size={18} aria-hidden="true" /></div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input label="Global shortcut" value={prefs.quickAccessShortcut} onChange={(e) => setPrefs({ ...prefs, quickAccessShortcut: e.target.value })} hint="Default: Ctrl+Shift+V. Shortcut customization is saved; native rebind requires app restart in this build." />
            <label className="flex items-center gap-3 text-13 text-text">
              <input type="checkbox" checked={prefs.compactMode} onChange={(e) => setPrefs({ ...prefs, compactMode: e.target.checked })} className="h-4 w-4 rounded border-border text-blue" />
              Compact mode (denser Quick Access list)
            </label>
          </CardContent>
        </Card>

        <Card padding="md">
          <CardHeader>
            <div>
              <CardTitle>Security</CardTitle>
              <CardDescription>Auto-lock and clipboard protection.</CardDescription>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-control bg-success/10 text-success-text"><Shield size={18} aria-hidden="true" /></div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Select label="Auto-lock after inactivity" value={String(prefs.autoLockMinutes)} onChange={(e) => setPrefs({ ...prefs, autoLockMinutes: Number(e.target.value) })} options={autoLockOptions} />
            <Input label="Clipboard clear (seconds)" type="number" min={5} max={300} value={String(prefs.clipboardClearSeconds)} onChange={(e) => setPrefs({ ...prefs, clipboardClearSeconds: Number(e.target.value || 20) })} hint="Password/username clipboard is cleared only if it still matches the copied value." />
            <label className="flex items-center gap-3 text-13 text-text">
              <input type="checkbox" checked={prefs.lockOnSessionLock} onChange={(e) => setPrefs({ ...prefs, lockOnSessionLock: e.target.checked })} className="h-4 w-4 rounded border-border text-blue" />
              Lock when Windows session locks
            </label>
          </CardContent>
        </Card>
      </div>

      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Browser extension</CardTitle>
            <CardDescription>Connect Chrome/Edge extension to the desktop vault (local secure bridge).</CardDescription>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-control bg-blue/10 text-blue"><Puzzle size={18} aria-hidden="true" /></div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-13 text-muted-strong">The extension reads matching credentials only from the local KeyOne Pass desktop app. It requires the pairing token and works only when the vault is unlocked.</p>
          <div className="rounded-control border border-border bg-background/60 px-3 py-3 text-12">
            <div className="flex items-center justify-between gap-3"><span className="text-muted-strong">Bridge URL</span><span className="font-ui text-text">{bridge?.address || 'Not running'}</span></div>
            <div className="mt-2 flex items-center justify-between gap-3"><span className="text-muted-strong">Pairing token</span><span className="font-ui text-text break-all">{bridge?.token || '—'}</span></div>
            <p className="mt-2 text-11 text-muted-strong">Paste URL + token into the extension popup. Keep token private.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" leadingIcon={<Download size={15} />} onClick={async () => {
              try { const p = await RevealBrowserExtension(); toast.success('Extension folder opened', { description: String(p) }) } catch (e) { toast.error('Could not open extension folder', { description: String(e) }) }
            }}>Open extension folder</Button>
            <Button variant="ghost" onClick={async () => { const b = await BrowserBridgeStatus().catch(() => null); setBridge(b); toast.success('Bridge status refreshed') }}>Refresh bridge</Button>
          </div>
          <div className="rounded-control border border-border bg-background/60 px-3 py-3 text-12 text-muted-strong">
            <p className="font-ui text-text">Install / connect</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>Open <span className="font-ui">chrome://extensions</span> / <span className="font-ui">edge://extensions</span> → Developer mode → Load unpacked → select <span className="font-ui">browser-extension</span>.</li>
              <li>Open extension popup and paste Bridge URL + Pairing token from here.</li>
              <li>Unlock KeyOne Pass desktop vault (master password).</li>
              <li>Go to GitHub/login page — KeyOne button appears when a matching credential exists; click to autofill.</li>
            </ol>
          </div>
        </CardContent>
      </Card>

      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Recovery key</CardTitle>
            <CardDescription>Safest way to recover access if you forget your master password.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-13 text-muted-strong">
            {hasRecovery ? 'Recovery key is configured for this vault. You can generate a new one (old one will stop working).' : 'No recovery key configured yet. Generate one and store it safely offline.'}
          </p>
          {recoveryCode ? (
            <div className="rounded-control border border-warning/20 bg-warning/5 px-3 py-3">
              <p className="text-12 font-ui text-text">Save this recovery key now (shown once):</p>
              <p className="mt-2 break-all font-mono text-13 text-text">{recoveryCode}</p>
            </div>
          ) : null}
          <div className="flex gap-2">
            <Button variant="secondary" onClick={async () => { try { const code = await SetupRecovery(); setRecoveryCode(String(code)); setHasRecovery(true); toast.success('Recovery key generated') } catch (e) { toast.error('Could not generate recovery key', { description: String(e) }) } }}>Generate recovery key</Button>
          </div>
          <p className="text-11 text-muted-strong">Important: master password cannot be recovered without this key. If you lose both master password and recovery key, the encrypted vault cannot be decrypted.</p>
        </CardContent>
      </Card>

      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Import / Export</CardTitle>
            <CardDescription>Move credentials in and out safely (encrypted by default).</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-control border border-warning/20 bg-warning/5 px-3 py-2.5 text-12 text-warning-text">
            Plaintext export (CSV/JSON) exposes passwords in clear text. Use encrypted backup unless you fully trust the destination.
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Export backup password" type="password" value={exportPassword} onChange={(e) => setExportPassword(e.target.value)} placeholder="Required for encrypted backup" />
            <Input label="Import backup password" type="password" value={importPassword} onChange={(e) => setImportPassword(e.target.value)} placeholder="Only for encrypted backup" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button loading={ioBusy} onClick={async () => { setIoBusy(true); try { const p = await ExportVault('encrypted', exportPassword); if (p) { toast.success('Encrypted backup exported', { description: String(p) }); setExportPassword('') } } catch (e) { toast.error('Export failed', { description: String(e) }) } finally { setIoBusy(false) } }}>Export encrypted backup</Button>
            <Button variant="secondary" loading={ioBusy} onClick={async () => { if (!window.confirm('CSV export is PLAINTEXT and will expose passwords. Continue?')) return; setIoBusy(true); try { const p = await ExportVault('csv_plain', ''); if (p) toast.success('Plaintext CSV exported', { description: String(p) }) } catch (e) { toast.error('Export failed', { description: String(e) }) } finally { setIoBusy(false) } }}>Export CSV (plaintext)</Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-[220px_auto] sm:items-end">
            <label className="block">
              <span className="mb-1.5 block text-12 font-ui text-muted-strong">Import format</span>
              <select value={importFormat} onChange={(e) => setImportFormat(e.target.value)} className="h-10 w-full rounded-control border border-border bg-surface px-3 text-13 text-text">
                <option value="auto">Auto detect</option>
                <option value="csv">CSV (generic)</option>
                <option value="bitwarden_json">Bitwarden JSON</option>
                <option value="onepassword_csv">1Password CSV</option>
                <option value="keyone_json">KeyOne JSON (plaintext)</option>
              </select>
            </label>
            <Button variant="secondary" loading={ioBusy} onClick={async () => { setIoBusy(true); try { const res = await ImportVault(importFormat, importPassword); if (res && ((res as any).imported > 0 || (res as any).skipped > 0)) { toast.success(`Import finished: ${(res as any).imported || 0} imported, ${(res as any).skipped || 0} skipped`); setImportPassword('') } else if (res && (res as any).imported === 0 && (res as any).skipped === 0) { /* cancelled */ } } catch (e) { toast.error('Import failed', { description: String(e) }) } finally { setIoBusy(false) } }}>Import file</Button>
          </div>
          <p className="text-11 text-muted-strong">Supported: encrypted KeyOne backup, generic CSV, Bitwarden JSON, 1Password CSV, KeyOne JSON. KeePass <span className="font-ui">.kdbx</span> / 1Password <span className="font-ui">.1pux</span>: export to CSV from source app, then import here.</p>
        </CardContent>
      </Card>

      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>SMTP alerts (email)</CardTitle><CardTitle>SMTP alerts (email)</CardTitle>
            <CardDescription>Configure SMTP for alerts/test emails. Password reset for the local master password is not possible by design.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="SMTP host" value={smtp.host || ''} onChange={(e) => setSmtp({ ...smtp, host: e.target.value })} placeholder="smtp.gmail.com" />
            <Input label="Port" type="number" value={String(smtp.port || 587)} onChange={(e) => setSmtp({ ...smtp, port: Number(e.target.value || 587) })} />
            <Input label="Username" value={smtp.username || ''} onChange={(e) => setSmtp({ ...smtp, username: e.target.value })} />
            <Input label="Password / App password" type="password" value={smtp.password || ''} onChange={(e) => setSmtp({ ...smtp, password: e.target.value })} />
            <Input label="From" value={smtp.from || ''} onChange={(e) => setSmtp({ ...smtp, from: e.target.value })} placeholder="alerts@example.com" />
            <Input label="To (test/alerts)" value={smtp.to || ''} onChange={(e) => setSmtp({ ...smtp, to: e.target.value })} placeholder="you@example.com" />
          </div>
          <label className="flex items-center gap-3 text-13 text-text">
            <input type="checkbox" checked={!!smtp.useTLS} onChange={(e) => setSmtp({ ...smtp, useTLS: e.target.checked })} className="h-4 w-4 rounded border-border text-blue" />
            Use TLS/STARTTLS
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" loading={smtpBusy} onClick={async () => { setSmtpBusy(true); try { await SaveSMTPSettings(smtp); toast.success('SMTP settings saved') } catch(e){ toast.error('Save failed', { description: String(e) }) } finally { setSmtpBusy(false) } }}>Save SMTP</Button>
            <Button loading={smtpBusy} onClick={async () => { setSmtpBusy(true); try { await SaveSMTPSettings(smtp); await TestSMTP(smtp); toast.success('SMTP test succeeded', { description: 'Test email sent.' }) } catch(e){ toast.error('SMTP test failed', { description: String(e) }) } finally { setSmtpBusy(false) } }}>Test connection</Button>
          </div>
          <p className="text-11 text-muted-strong">Note: local vault master password cannot be reset by email. SMTP here is for alerts/tests (and future account recovery flows).</p>
        </CardContent>
      </Card>

      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Alert policy & logs</CardTitle>
            <CardDescription>Automatic alerts and local audit log.</CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Failed unlock threshold" type="number" min={1} max={20} value={String(alertPolicy.failedUnlockThreshold || 5)} onChange={(e) => setAlertPolicy({ ...alertPolicy, failedUnlockThreshold: Number(e.target.value || 5) })} />
          </div>
          <label className="flex items-center gap-3 text-13 text-text">
            <input type="checkbox" checked={!!alertPolicy.notifyOnFailedUnlock} onChange={(e) => setAlertPolicy({ ...alertPolicy, notifyOnFailedUnlock: e.target.checked })} className="h-4 w-4 rounded border-border text-blue" />
            Alert on failed master unlock attempts
          </label>
          <label className="flex items-center gap-3 text-13 text-text">
            <input type="checkbox" checked={!!alertPolicy.notifyOnAutoDelete} onChange={(e) => setAlertPolicy({ ...alertPolicy, notifyOnAutoDelete: e.target.checked })} className="h-4 w-4 rounded border-border text-blue" />
            Alert when secure files are auto-deleted by policy
          </label>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={async () => { try { await SaveAlertPolicy(alertPolicy); toast.success('Alert policy saved') } catch (e) { toast.error('Save failed', { description: String(e) }) } }}>Save alert policy</Button>
            <Button variant="ghost" onClick={async () => { const l = await ListAuditLogs().catch(() => []); setLogs(Array.isArray(l) ? l : []) }}>Refresh logs</Button>
          </div>
          <div className="max-h-56 overflow-auto rounded-control border border-border bg-background/50">
            <table className="min-w-full border-collapse text-12">
              <thead><tr className="border-b border-border text-left text-muted-strong"><th className="px-3 py-2">Time</th><th className="px-3 py-2">Level</th><th className="px-3 py-2">Event</th><th className="px-3 py-2">Message</th></tr></thead>
              <tbody>
                {logs.length === 0 ? <tr><td className="px-3 py-3 text-muted-strong" colSpan={4}>No logs yet.</td></tr> : logs.map((l:any) => (
                  <tr key={l.id} className="border-b border-border/60"><td className="px-3 py-2 text-muted-strong">{l.createdAt || ''}</td><td className="px-3 py-2">{l.level}</td><td className="px-3 py-2">{l.eventType}</td><td className="px-3 py-2">{l.message}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center gap-3">
        <Button onClick={() => void save()} loading={saving} leadingIcon={<Save size={15} />}>Save settings</Button>
        <p className="text-12 text-muted-strong">Changes apply to auto-lock and clipboard clearing immediately.</p>
      </div>
    </div>
  )
}
