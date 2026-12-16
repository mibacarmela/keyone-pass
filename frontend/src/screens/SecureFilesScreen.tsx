import { useCallback, useEffect, useState } from 'react'
import { Download, FileLock2, Plus, Shield, Trash2, Clock3 } from 'lucide-react'
import { CleanupExpiredSecureFiles, DeleteSecureFile, ExportSecureFile, ListSecureFiles, PickAndAddSecureFile, UpdateSecureFileExpiry } from '../../wailsjs/go/main/App'
import type { SecureFileView } from '../types'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Input, Select, useToast } from '../components/ui'

const expiryOptions = [
  { value: '0', label: 'No auto-delete' },
  { value: '10', label: 'Delete after 10 minutes' },
  { value: '60', label: 'Delete after 1 hour' },
  { value: '1440', label: 'Delete after 24 hours' },
  { value: '10080', label: 'Delete after 7 days' },
  { value: '43200', label: 'Delete after 30 days' },
]

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let i = 0; let n = bytes
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++ }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

function formatDate(value: string) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString()
}

export function SecureFilesScreen() {
  const toast = useToast()
  const [items, setItems] = useState<SecureFileView[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [expiry, setExpiry] = useState('0')
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      await CleanupExpiredSecureFiles()
      const res = await ListSecureFiles()
      setItems(Array.isArray(res) ? (res as SecureFileView[]) : [])
    } catch (e) {
      toast.error('Could not load secure files', { description: String(e) })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => { void load() }, [load])

  const addFile = async () => {
    setBusy(true)
    try {
      const res = await PickAndAddSecureFile(Number(expiry))
      if (res) {
        toast.success('File encrypted and stored securely')
        await load()
      }
    } catch (e) {
      toast.error('Could not add file', { description: String(e) })
    } finally {
      setBusy(false)
    }
  }

  const exportFile = async (item: SecureFileView) => {
    setBusy(true)
    try {
      await ExportSecureFile(item.id, item.name)
      toast.success('File exported (decrypted copy saved)')
    } catch (e) {
      toast.error('Could not export file', { description: String(e) })
    } finally {
      setBusy(false)
    }
  }

  const remove = async (item: SecureFileView) => {
    if (!window.confirm(`Delete "${item.name}" from the secure vault? This cannot be undone.`)) return
    setBusy(true)
    try {
      await DeleteSecureFile(item.id)
      toast.success('File deleted')
      await load()
    } catch (e) {
      toast.error('Could not delete file', { description: String(e) })
    } finally {
      setBusy(false)
    }
  }

  const updateExpiry = async (item: SecureFileView, minutes: number) => {
    setBusy(true)
    try {
      await UpdateSecureFileExpiry(item.id, minutes)
      toast.success('Deletion policy updated')
      await load()
    } catch (e) {
      toast.error('Could not update policy', { description: String(e) })
    } finally {
      setBusy(false)
    }
  }

  const filtered = items.filter((i) => i.name.toLowerCase().includes(query.trim().toLowerCase()))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Secure files</p>
          <h1 className="mt-1 text-28 font-semibold text-text">Encrypted file vault</h1>
          <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">Files are encrypted locally with your vault key (AES-256-GCM) and stored in your KeyOne Pass data folder. Expired files are deleted automatically.</p>
        </div>
        <div className="flex items-end gap-3">
          <div className="w-56">
            <Select label="Auto-delete" value={expiry} onChange={(e) => setExpiry(e.target.value)} options={expiryOptions} />
          </div>
          <Button onClick={() => void addFile()} loading={busy} leadingIcon={<Plus size={15} />}>Add file</Button>
        </div>
      </div>

      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Stored files</CardTitle>
            <CardDescription>Encrypted at rest. Unlock is required to view/export.</CardDescription>
          </div>
          <div className="flex h-9 w-9 items-center justify-center rounded-control bg-blue/10 text-blue"><Shield size={18} aria-hidden="true" /></div>
        </CardHeader>
        <CardContent>
          <div className="mb-4 max-w-sm">
            <Input label="Search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search files by name..." />
          </div>
          {loading ? (
            <div className="py-10 text-center text-13 text-muted-strong">Loading…</div>
          ) : filtered.length === 0 ? (
            <EmptyState icon={FileLock2} title={items.length === 0 ? "No secure files" : "No matching files"} description={items.length === 0 ? "Add a file to encrypt it and store it safely in your local vault." : "Try a different file name."} actionLabel={items.length === 0 ? "Add file" : undefined} onAction={items.length === 0 ? () => void addFile() : undefined} />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full border-collapse">
                <thead>
                  <tr className="border-b border-border text-left text-11 font-ui uppercase tracking-label text-muted-strong">
                    <th className="px-3 py-3 font-ui">Name</th>
                    <th className="px-3 py-3 font-ui">Size</th>
                    <th className="px-3 py-3 font-ui">Created</th>
                    <th className="px-3 py-3 font-ui">Auto-delete</th>
                    <th className="px-3 py-3 font-ui text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item) => (
                    <tr key={item.id} className="border-b border-border/70 align-middle">
                      <td className="px-3 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 items-center justify-center rounded-control bg-navy/6 text-navy"><FileLock2 size={15} aria-hidden="true" /></div>
                          <span className="text-13 font-ui text-text">{item.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-12 text-muted-strong">{formatBytes(item.sizeBytes)}</td>
                      <td className="px-3 py-3 text-12 text-muted-strong">{formatDate(item.createdAt)}</td>
                      <td className="px-3 py-3">
                        <div className="space-y-2">
                          {item.expiresAt ? (
                            <Badge tone={item.expired ? 'danger' : 'warning'} dot>{item.expired ? 'Expired' : formatDate(item.expiresAt)}</Badge>
                          ) : (
                            <span className="block text-12 text-muted-strong">Never</span>
                          )}
                          <select
                            className="h-8 rounded-control border border-border bg-surface px-2 text-11 text-text"
                            defaultValue=""
                            onChange={(e) => { const v = e.target.value; if (v !== '') void updateExpiry(item, Number(v)); e.currentTarget.value = '' }}
                            disabled={busy}
                            aria-label={`Update deletion policy for ${item.name}`}
                          >
                            <option value="">Change policy…</option>
                            <option value="0">Never</option>
                            <option value="10">10 minutes</option>
                            <option value="60">1 hour</option>
                            <option value="1440">24 hours</option>
                            <option value="10080">7 days</option>
                            <option value="43200">30 days</option>
                          </select>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="secondary" size="sm" leadingIcon={<Download size={14} />} onClick={() => void exportFile(item)} disabled={busy || item.expired}>Export</Button>
                          <Button variant="danger" size="sm" leadingIcon={<Trash2 size={14} />} onClick={() => void remove(item)} disabled={busy}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="rounded-panel border border-border bg-surface px-4 py-3 text-12 text-muted-strong">
        <div className="flex items-start gap-2">
          <Clock3 size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
          <p>Auto-delete removes the encrypted file and its metadata when the expiry time passes (checked when the vault is unlocked/opened). Export creates a decrypted copy in the location you choose.</p>
        </div>
      </div>
    </div>
  )
}
