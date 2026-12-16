import { useCallback, useEffect, useRef, useState } from 'react'
import { Clock3, Copy, ExternalLink, KeyRound, Pencil, Star } from 'lucide-react'
import { BrowserOpenURL } from '../../wailsjs/runtime/runtime'
import {
  ListCredentials,
  ToggleFavorite,
  UpdateCredential,
  DeleteCredential,
} from '../../wailsjs/go/main/App'
import { vault } from '../../wailsjs/go/models'
import { Badge, Card, EmptyState, IconButton, Spinner, useToast } from '../components/ui'
import { CredentialEditor } from './CredentialEditor'

export interface RecentScreenProps {
  searchQuery: string
  onCountChange?: (count: number) => void
}

function normalizeUrl(url: string): string {
  const value = url.trim()
  if (!value) return ''
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value)) return value
  return `https://${value}`
}

async function copyText(value: string, label: string, notify: (tone: 'success' | 'error', msg: string) => void) {
  if (!value) {
    notify('error', `${label} is empty.`)
    return
  }
  try {
    await navigator.clipboard.writeText(value)
    notify('success', `${label} copied.`)
  } catch {
    notify('error', `Could not copy ${label.toLowerCase()}.`)
  }
}

function openUrl(url: string) {
  const target = normalizeUrl(url)
  if (!target) return
  try {
    BrowserOpenURL(target)
  } catch {
    window.open(target, '_blank', 'noopener,noreferrer')
  }
}

function formatDate(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
}

export function RecentScreen({ searchQuery, onCountChange }: RecentScreenProps) {
  const toast = useToast()
  const [items, setItems] = useState<vault.CredentialView[]>([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState<vault.CredentialView | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const onCountChangeRef = useRef(onCountChange)
  onCountChangeRef.current = onCountChange

  const notify = useCallback(
    (tone: 'success' | 'error', msg: string) => {
      if (tone === 'success') toast.success(msg)
      else toast.error(msg)
    },
    [toast],
  )

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await ListCredentials(
        new vault.CredentialFilter({
          query: searchQuery,
          category: '',
          favoritesOnly: false,
          recentOnly: true,
        }),
      )
      const next = Array.isArray(result) ? result : []
      setItems(next)
      onCountChangeRef.current?.(next.length)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load recent credentials.')
    } finally {
      setLoading(false)
    }
  }, [searchQuery, toast])

  useEffect(() => {
    void load()
  }, [load])

  const handleToggleFavorite = async (item: vault.CredentialView) => {
    try {
      await ToggleFavorite(item.id, !item.favorite)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update favorite.')
    }
  }

  const handleSave = async (input: vault.CredentialInput) => {
    if (!selected) return
    setSaving(true)
    try {
      await UpdateCredential(selected.id, input)
      toast.success('Credential updated.')
      setEditorOpen(false)
      setSelected(null)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save credential.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (item: vault.CredentialView) => {
    const confirmed = window.confirm(`Delete "${item.title}"? This cannot be undone.`)
    if (!confirmed) return
    setSaving(true)
    try {
      await DeleteCredential(item.id)
      toast.success('Credential deleted.')
      setEditorOpen(false)
      setSelected(null)
      await load()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete credential.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Recent</p>
        <h1 className="mt-1 text-28 font-semibold text-text">Recently used</h1>
        <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">
          Credentials you accessed most recently, so you can get back in quickly.
        </p>
      </div>

      <Card padding="md">
        {loading ? (
          <div className="flex items-center justify-center py-16 text-muted-strong">
            <div className="flex items-center gap-3 text-13">
              <Spinner size="md" />
              <span>Loading recent credentials…</span>
            </div>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={Clock3}
            title={searchQuery.trim() ? 'No matching recent credentials' : 'No recent activity yet'}
            description={
              searchQuery.trim()
                ? 'Try a different search term.'
                : 'Credentials you open or copy will appear here.'
            }
          />
        ) : (
          <ul className="divide-y divide-border/70">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-13 font-ui text-text">{item.title || 'Untitled'}</p>
                    {item.favorite ? <Badge tone="warning" size="sm">Favorite</Badge> : null}
                    {item.category ? <Badge tone="neutral" size="sm">{item.category}</Badge> : null}
                  </div>
                  <p className="mt-0.5 truncate text-12 text-muted-strong">
                    {item.username || 'No username'}
                    <span className="text-muted"> · Last accessed {formatDate(item.lastAccessed)}</span>
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <IconButton label={item.favorite ? 'Remove from favorites' : 'Add to favorites'} icon={Star} size="sm" pressed={item.favorite} className={item.favorite ? 'text-warning hover:text-warning' : undefined} onClick={() => void handleToggleFavorite(item)} />
                  <IconButton label="Copy username" icon={Copy} size="sm" onClick={() => void copyText(item.username, 'Username', notify)} />
                  <IconButton label="Copy password" icon={KeyRound} size="sm" onClick={() => void copyText(item.password, 'Password', notify)} />
                  <IconButton label="Open website" icon={ExternalLink} size="sm" onClick={() => openUrl(item.websiteUrl)} disabled={!item.websiteUrl} />
                  <IconButton
                    label="Edit credential"
                    icon={Pencil}
                    size="sm"
                    onClick={() => {
                      setSelected(item)
                      setEditorOpen(true)
                    }}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <CredentialEditor
        open={editorOpen}
        mode="edit"
        credential={selected}
        categories={Array.from(new Set(items.map((i) => i.category).filter(Boolean)))}
        busy={saving}
        onClose={() => {
          if (!saving) {
            setEditorOpen(false)
            setSelected(null)
          }
        }}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </div>
  )
}
