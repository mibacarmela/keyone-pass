import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Copy,
  ExternalLink,
  Eye,
  Globe,
  KeyRound,
  Pencil,
  Search,
  Star,
  UserRound,
} from 'lucide-react'
import { BrowserOpenURL } from '../../wailsjs/runtime/runtime'
import {
  ListCredentials,
  CreateCredential,
  UpdateCredential,
  DeleteCredential,
  ToggleFavorite,
} from '../../wailsjs/go/main/App'
import { vault } from '../../wailsjs/go/models'
import {
  Badge,
  Button,
  Card,
  EmptyState,
  IconButton,
  Input,
  Select,
  Spinner,
  useToast,
} from '../components/ui'
import { CredentialEditor } from './CredentialEditor'

export interface MyVaultScreenProps {
  searchQuery: string
  onCountChange?: (count: number) => void
  /** When set, opens the create editor on mount/update trigger. */
  createSignal?: number
  onCreateSignalConsumed?: () => void
}

const CATEGORY_ALL = 'all'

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

function scoreBadge(score: number): { label: string; tone: 'success' | 'warning' | 'danger' | 'neutral' } {
  if (!score && score !== 0) return { label: 'Unknown', tone: 'neutral' }
  if (score >= 80) return { label: 'Strong', tone: 'success' }
  if (score >= 55) return { label: 'Fair', tone: 'warning' }
  return { label: 'Weak', tone: 'danger' }
}

function formatDate(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

export function MyVaultScreen({ searchQuery, onCountChange, createSignal, onCreateSignalConsumed }: MyVaultScreenProps) {
  const toast = useToast()
  const [items, setItems] = useState<vault.CredentialView[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [category, setCategory] = useState<string>(CATEGORY_ALL)
  const [localQuery, setLocalQuery] = useState(searchQuery || '')

  useEffect(() => { setLocalQuery(searchQuery || '') }, [searchQuery])
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create')
  const [selected, setSelected] = useState<vault.CredentialView | null>(null)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Keep the latest callback without making the load effect depend on its identity.
  const onCountChangeRef = useRef(onCountChange)
  onCountChangeRef.current = onCountChange

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const filter = new vault.CredentialFilter({
        query: localQuery || searchQuery,
        category: category === CATEGORY_ALL ? '' : category,
        favoritesOnly: false,
        recentOnly: false,
      })
      const result = await ListCredentials(filter)
      const next = Array.isArray(result) ? result : []
      setItems(next)
      onCountChangeRef.current?.(next.length)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load credentials.'
      setLoadError(message)
    } finally {
      setLoading(false)
    }
  }, [localQuery, searchQuery, category])

  useEffect(() => {
    void load()
  }, [load])

  const lastCreateSignalRef = useRef<number>(0)
  useEffect(() => {
    if (typeof createSignal === 'number' && createSignal > 0 && createSignal !== lastCreateSignalRef.current) {
      lastCreateSignalRef.current = createSignal
      setEditorMode('create')
      setSelected(null)
      setEditorOpen(true)
      onCreateSignalConsumed?.()
    }
  }, [createSignal, onCreateSignalConsumed])

  const categories = useMemo(() => {
    const values = new Set<string>()
    items.forEach((item) => {
      if (item.category) values.add(item.category)
    })
    return Array.from(values).sort((a, b) => a.localeCompare(b))
  }, [items])

  const categoryOptions = useMemo(
    () => [{ value: CATEGORY_ALL, label: 'All categories' }, ...categories.map((c) => ({ value: c, label: c }))],
    [categories],
  )

  const notify = useCallback(
    (tone: 'success' | 'error', msg: string) => {
      if (tone === 'success') toast.success(msg)
      else toast.error(msg)
    },
    [toast],
  )

  const handleCreate = () => {
    setEditorMode('create')
    setSelected(null)
    setEditorOpen(true)
  }

  const handleEdit = (item: vault.CredentialView) => {
    setEditorMode('edit')
    setSelected(item)
    setEditorOpen(true)
  }

  const handleSave = async (input: vault.CredentialInput) => {
    setSaving(true)
    try {
      if (editorMode === 'create') {
        await CreateCredential(input)
        toast.success('Credential created.')
      } else if (selected) {
        await UpdateCredential(selected.id, input)
        toast.success('Credential updated.')
      }
      setEditorOpen(false)
      setSelected(null)
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save credential.'
      toast.error(message)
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
      const message = err instanceof Error ? err.message : 'Could not delete credential.'
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleFavorite = async (item: vault.CredentialView) => {
    setBusyId(item.id)
    try {
      await ToggleFavorite(item.id, !item.favorite)
      await load()
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not update favorite.'
      toast.error(message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">My vault</p>
          <h1 className="mt-1 text-28 font-semibold text-text">All credentials</h1>
          <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">
            Store, find, and manage your logins. Passwords stay hidden until you choose to reveal them.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
          <Button onClick={handleCreate}>Add credential</Button>
        </div>
      </div>

      <Card padding="md" className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-sm">
            <Input
              label="Search"
              value={localQuery}
              onChange={(e) => setLocalQuery(e.target.value)}
              placeholder="Search by name, website, username, tag..."
              leadingIcon={<Search size={15} aria-hidden="true" />}
            />
          </div>
          <div className="w-full max-w-xs">
            <Select
              label="Category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              options={categoryOptions}
            />
          </div>
          <div className="pb-2 text-12 text-muted-strong">
            {loading ? 'Loading…' : `${items.length} item${items.length === 1 ? '' : 's'}`}
            {searchQuery.trim() ? <span> for “{searchQuery.trim()}”</span> : null}
          </div>
        </div>

        {loadError ? (
          <div className="rounded-panel border border-danger/20 bg-danger/5 px-4 py-3 text-13 text-danger-text">
            <p className="font-ui">Could not load credentials</p>
            <p className="mt-1 text-12">{loadError}</p>
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>
              Try again
            </Button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-16 text-muted-strong">
            <div className="flex items-center gap-3 text-13">
              <Spinner size="md" />
              <span>Loading credentials…</span>
            </div>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={KeyRound}
            title={searchQuery.trim() || category !== CATEGORY_ALL ? 'No matching credentials' : 'No credentials yet'}
            description={
              searchQuery.trim() || category !== CATEGORY_ALL
                ? 'Try a different search or category filter.'
                : 'Add your first credential to keep it safe and easy to find.'
            }
            actionLabel={searchQuery.trim() || category !== CATEGORY_ALL ? undefined : 'Add credential'}
            onAction={searchQuery.trim() || category !== CATEGORY_ALL ? undefined : handleCreate}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse">
              <thead>
                <tr className="border-b border-border text-left text-11 font-ui uppercase tracking-label text-muted-strong">
                  <th className="px-3 py-3 font-ui">Title</th>
                  <th className="px-3 py-3 font-ui">Username</th>
                  <th className="px-3 py-3 font-ui">Category</th>
                  <th className="px-3 py-3 font-ui">Strength</th>
                  <th className="px-3 py-3 font-ui">Modified</th>
                  <th className="px-3 py-3 font-ui text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const badge = scoreBadge(item.passwordScore)
                  return (
                    <tr
                      key={item.id}
                      className="group border-b border-border/70 align-middle transition-colors duration-micro ease-kop hover:bg-background/70"
                    >
                      <td className="px-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-control bg-navy/6 text-navy">
                            {(item as any).iconUrl ? (
                              <img src={(item as any).iconUrl} alt="" className="h-full w-full object-contain bg-white" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                            ) : (
                              <Globe size={15} aria-hidden="true" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="truncate text-13 font-ui text-text">{item.title || 'Untitled'}</p>
                              {item.favorite ? <Star size={13} className="shrink-0 fill-warning text-warning" aria-label="Favorite" /> : null}
                            </div>
                            <p className="truncate text-12 text-muted-strong">{item.websiteUrl || 'No website'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2 text-13 text-text">
                          <UserRound size={14} className="shrink-0 text-muted" aria-hidden="true" />
                          <span className="truncate">{item.username || '—'}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone="neutral">{item.category || 'General'}</Badge>
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={badge.tone} dot>
                          {badge.label}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5 text-12 text-muted-strong">{formatDate(item.modifiedAt || item.createdAt)}</td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <IconButton
                            label={item.favorite ? 'Remove from favorites' : 'Add to favorites'}
                            icon={Star}
                            size="sm"
                            pressed={item.favorite}
                            onClick={() => void handleToggleFavorite(item)}
                            disabled={busyId === item.id}
                            className={item.favorite ? 'text-warning hover:text-warning' : undefined}
                          />
                          <IconButton
                            label="Copy username"
                            icon={Copy}
                            size="sm"
                            onClick={() => void copyText(item.username, 'Username', notify)}
                          />
                          <IconButton
                            label="Copy password"
                            icon={KeyRound}
                            size="sm"
                            onClick={() => void copyText(item.password, 'Password', notify)}
                          />
                          <IconButton
                            label="Open website"
                            icon={ExternalLink}
                            size="sm"
                            onClick={() => openUrl(item.websiteUrl)}
                            disabled={!item.websiteUrl}
                          />
                          <IconButton
                            label="Edit credential"
                            icon={Pencil}
                            size="sm"
                            onClick={() => handleEdit(item)}
                          />
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <CredentialEditor
        open={editorOpen}
        mode={editorMode}
        credential={selected}
        categories={categories}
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

