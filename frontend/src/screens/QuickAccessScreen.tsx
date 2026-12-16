import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, Clock3, Copy, ExternalLink, Globe2, KeyRound, Lock, LogIn, Search, Settings, Shield, Star, X } from 'lucide-react'
import { BrowserOpenURL, EventsOn } from '../../wailsjs/runtime/runtime'
import { CloseQuickAccess, CopyPassword, CopyUsername, GetPreferences, OpenMainWindow, PastePassword, QuickAccessData, Unlock } from '../../wailsjs/go/main/App'
import type { CredentialSummary, Preferences, QuickAccessData as QuickAccessDataType } from '../types'
import { Badge, Button, Input } from '../components/ui'

type Feedback = { tone: 'success' | 'error' | 'info'; message: string } | null

function hostOf(url: string) {
  if (!url) return ''
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

function normalizeUrl(url: string) {
  const value = url.trim()
  if (!value) return ''
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(value)) return value
  return `https://${value}`
}

function matches(item: CredentialSummary, query: string) {
  const q = query.toLowerCase().trim()
  if (!q) return true
  const hay = [item.title, item.username, item.websiteUrl, item.category, ...(item.tags || [])].join(' ').toLowerCase()
  return hay.includes(q)
}

function groupByTitle(items: CredentialSummary[]) {
  const map = new Map<string, CredentialSummary[]>()
  for (const item of items) {
    const key = item.title.trim().toLowerCase() || item.id
    const arr = map.get(key) || []
    arr.push(item)
    map.set(key, arr)
  }
  return Array.from(map.entries()).map(([key, accounts]) => ({ key, title: accounts[0].title, accounts }))
}

export function QuickAccessScreen() {
  const [data, setData] = useState<QuickAccessDataType | null>(null)
  const [prefs, setPrefs] = useState<Preferences | null>(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<Feedback>(null)
  const [unlockPassword, setUnlockPassword] = useState('')
  const [unlockBusy, setUnlockBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const searchRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [next, p] = await Promise.all([QuickAccessData(), GetPreferences()])
      setData(next as unknown as QuickAccessDataType)
      setPrefs(p as Preferences)
      const first = (next as unknown as QuickAccessDataType)?.favorites?.[0] || (next as unknown as QuickAccessDataType)?.recent?.[0] || (next as unknown as QuickAccessDataType)?.all?.[0]
      setSelectedId((prev) => prev && (next as unknown as QuickAccessDataType).all?.some((i: CredentialSummary) => i.id === prev) ? prev : first?.id ?? null)
    } catch (e) {
      setFeedback({ tone: 'error', message: String(e) })
    } finally {
      setLoading(false)
      setTimeout(() => searchRef.current?.focus(), 30)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const offOpen = EventsOn('quick-access:open', () => { void load(); setQuery(''); setTimeout(() => searchRef.current?.focus(), 30) })
    const offLocked = EventsOn('vault:locked', () => { void load(); setUnlockPassword('') })
    return () => { offOpen(); offLocked() }
  }, [load])

  useEffect(() => {
    if (!feedback) return
    const t = window.setTimeout(() => setFeedback(null), 2200)
    return () => window.clearTimeout(t)
  }, [feedback])

  const visible = useMemo(() => {
    if (!data || data.locked) return [] as CredentialSummary[]
    const source = query.trim() ? data.all.filter((i) => matches(i, query)) : []
    return source
  }, [data, query])

  const favoriteItems = useMemo(() => (data?.favorites || []).slice(0, 6), [data])
  const recentItems = useMemo(() => (data?.recent || []).slice(0, 8), [data])

  const flatNavItems = useMemo(() => {
    if (query.trim()) return visible
    const ids = new Set<string>()
    const out: CredentialSummary[] = []
    for (const item of [...favoriteItems, ...recentItems]) {
      if (!ids.has(item.id)) { ids.add(item.id); out.push(item) }
    }
    return out
  }, [query, visible, favoriteItems, recentItems])

  useEffect(() => {
    if (!selectedId && flatNavItems[0]) setSelectedId(flatNavItems[0].id)
    if (selectedId && flatNavItems.length > 0 && !flatNavItems.some((i) => i.id === selectedId)) setSelectedId(flatNavItems[0].id)
  }, [flatNavItems, selectedId])

  const selected = useMemo(() => (data?.all || []).find((i) => i.id === selectedId) || flatNavItems.find((i) => i.id === selectedId) || null, [data, flatNavItems, selectedId])

  const runAction = async (action: 'copy-user' | 'copy-pass' | 'paste-pass', id: string) => {
    setBusyId(id)
    try {
      if (action === 'copy-user') {
        await CopyUsername(id)
        setFeedback({ tone: 'success', message: 'Username copied.' })
      } else if (action === 'copy-pass') {
        await CopyPassword(id)
        setFeedback({ tone: 'success', message: 'Password copied. Clipboard will clear automatically.' })
      } else {
        const res = await PastePassword(id)
        setFeedback({ tone: 'success', message: (res as any)?.message || 'Password pasted securely.' })
      }
      await load()
    } catch (e) {
      setFeedback({ tone: 'error', message: String(e) })
    } finally {
      setBusyId(null)
    }
  }

  const openWebsite = (url: string) => {
    const target = normalizeUrl(url)
    if (!target) return
    try { BrowserOpenURL(target) } catch { window.open(target, '_blank', 'noopener,noreferrer') }
  }

  const onKeyDown = async (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      if (query) { setQuery(''); return }
      await CloseQuickAccess()
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (flatNavItems.length === 0) return
      const idx = Math.max(0, flatNavItems.findIndex((i) => i.id === selectedId))
      const next = e.key === 'ArrowDown' ? Math.min(flatNavItems.length - 1, idx + 1) : Math.max(0, idx - 1)
      setSelectedId(flatNavItems[next].id)
      return
    }
    if (e.key === 'Enter' && selected) {
      e.preventDefault()
      if (e.ctrlKey && e.shiftKey) { await runAction('paste-pass', selected.id); return }
      if (e.ctrlKey) { await runAction('copy-pass', selected.id); return }
      await runAction('copy-pass', selected.id)
      return
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'u' && selected) {
      e.preventDefault()
      await runAction('copy-user', selected.id)
    }
  }

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault()
    setUnlockBusy(true)
    try {
      await Unlock({ masterPassword: unlockPassword })
      setUnlockPassword('')
      await load()
      setFeedback({ tone: 'success', message: 'Vault unlocked.' })
    } catch {
      setFeedback({ tone: 'error', message: 'Unlock failed. Check your master password.' })
    } finally {
      setUnlockBusy(false)
    }
  }

  const renderRow = (item: CredentialSummary) => {
    const active = item.id === selectedId
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setSelectedId(item.id)}
        onDoubleClick={() => void runAction('copy-pass', item.id)}
        className={`flex w-full items-center gap-3 rounded-control px-3 py-2.5 text-left transition-colors duration-micro ${active ? 'bg-blue/10 ring-1 ring-blue/20' : 'hover:bg-text/[0.03]'}`}
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-control bg-navy/[0.06] text-navy">
          {item.iconUrl ? (
            <img src={item.iconUrl} alt="" className="h-full w-full object-contain bg-white" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
          ) : (
            <Globe2 size={16} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-13 font-ui text-text">{item.title}</span>
            {item.favorite ? <Star size={12} className="shrink-0 fill-warning text-warning" aria-label="Favorite" /> : null}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-11 text-muted-strong">
            <span className="truncate">{item.username || 'No username'}</span>
            {hostOf(item.websiteUrl) ? <span className="truncate text-muted">Â· {hostOf(item.websiteUrl)}</span> : null}
          </div>
        </div>
        <Badge tone="neutral">{item.category || 'General'}</Badge>
      </button>
    )
  }

  const groupedResults = useMemo(() => groupByTitle(visible), [visible])

  return (
    <div className="flex h-screen flex-col bg-background text-text" onKeyDown={onKeyDown}>
      <div className="border-b border-border bg-surface px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-control bg-navy text-white">
            <Shield size={17} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-14 font-semibold tracking-heading text-text">KeyOne Pass</p>
            <p className="text-11 text-muted-strong">Quick Access</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden items-center gap-2 rounded-pill border border-border bg-background px-3 py-1.5 text-11 text-muted-strong sm:flex">
              <span className="font-ui">{data?.shortcut || prefs?.quickAccessShortcut || 'Ctrl+Shift+V'}</span>
            </div>
            <button type="button" onClick={() => void OpenMainWindow()} className="inline-flex h-9 items-center gap-2 rounded-control border border-border px-3 text-12 text-muted-strong hover:bg-text/[0.03]" aria-label="Open KeyOne Pass">
              <Settings size={14} aria-hidden="true" />
              <span className="hidden sm:inline">Open app</span>
            </button>
            <button type="button" onClick={() => void CloseQuickAccess()} className="inline-flex h-9 w-9 items-center justify-center rounded-control border border-border text-muted-strong hover:bg-text/[0.03]" aria-label="Close Quick Access">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="mt-4">
          <Input
            ref={searchRef}
            aria-label="Search credentials"
            placeholder="Search systems, websites, usernames..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            leadingIcon={<Search size={16} />}
            disabled={Boolean(data?.locked)}
          />
        </div>
      </div>

      {feedback ? (
        <div className={`mx-5 mt-4 rounded-control border px-3 py-2 text-12 ${feedback.tone === 'error' ? 'border-danger/20 bg-danger/5 text-danger-text' : feedback.tone === 'success' ? 'border-success/20 bg-success/5 text-success-text' : 'border-border bg-surface text-muted-strong'}`} role="status" aria-live="polite">
          {feedback.message}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 gap-4 p-5">
        <div className="min-w-0 flex-1 overflow-auto rounded-panel border border-border bg-surface">
          {loading ? (
            <div className="flex h-full items-center justify-center text-13 text-muted-strong">Loadingâ€¦</div>
          ) : data?.locked ? (
            <div className="flex h-full flex-col items-center justify-center px-8 py-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-panel bg-navy/6 text-navy"><Lock size={22} aria-hidden="true" /></div>
              <h2 className="mt-4 text-20 font-semibold text-text">Vault locked</h2>
              <p className="mt-2 max-w-[36ch] text-13 text-muted-strong">Unlock KeyOne Pass to search and use your credentials.</p>
              <form className="mt-5 flex w-full max-w-sm flex-col gap-3" onSubmit={handleUnlock}>
                <Input type="password" label="Master password" value={unlockPassword} onChange={(e) => setUnlockPassword(e.target.value)} autoFocus />
                <Button type="submit" loading={unlockBusy}>Unlock</Button>
              </form>
            </div>
          ) : query.trim() ? (
            <div className="p-2">
              <div className="px-3 py-2 text-11 font-ui uppercase tracking-label text-muted-strong">Results ({visible.length})</div>
              {groupedResults.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-14 font-ui text-text">No credentials found</p>
                  <p className="mt-2 text-13 text-muted-strong">Try a system name, website, username, category, or tag.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {groupedResults.map((group) => (
                    <div key={group.key} className="rounded-control border border-transparent">
                      {group.accounts.length > 1 ? (
                        <div className="px-3 pt-2 pb-1 text-12 font-ui text-muted-strong">{group.title} Â· {group.accounts.length} accounts</div>
                      ) : null}
                      <div className="space-y-1">
                        {group.accounts.map(renderRow)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-2 p-2">
              <div className="px-3 py-2 text-11 font-ui uppercase tracking-label text-muted-strong">Favorites</div>
              {favoriteItems.length ? favoriteItems.map(renderRow) : <div className="px-3 py-3 text-12 text-muted-strong">No favorites yet.</div>}
              <div className="mt-2 px-3 py-2 text-11 font-ui uppercase tracking-label text-muted-strong">Recently used</div>
              {recentItems.length ? recentItems.map(renderRow) : <div className="px-3 py-3 text-12 text-muted-strong">Recently used credentials will appear here.</div>}
            </div>
          )}
        </div>

        <div className="w-[280px] shrink-0 rounded-panel border border-border bg-surface p-4">
          <p className="text-11 font-ui uppercase tracking-label text-muted-strong">Selected credential</p>
          {selected && !data?.locked ? (
            <div className="mt-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-control bg-blue/10 text-blue"><KeyRound size={18} aria-hidden="true" /></div>
                <div className="min-w-0">
                  <p className="truncate text-14 font-ui text-text">{selected.title}</p>
                  <p className="mt-1 truncate text-12 text-muted-strong">{selected.username || 'No username'}</p>
                  <p className="mt-1 truncate text-11 text-muted">{hostOf(selected.websiteUrl) || 'No website'}</p>
                </div>
              </div>
              <div className="mt-4 space-y-2">
                <Button variant="secondary" fullWidth leadingIcon={<Copy size={14} />} onClick={() => void runAction('copy-user', selected.id)} disabled={busyId === selected.id}>Copy username</Button>
                <Button fullWidth leadingIcon={<KeyRound size={14} />} onClick={() => void runAction('copy-pass', selected.id)} disabled={busyId === selected.id}>Copy password</Button>
                <Button variant="secondary" fullWidth leadingIcon={<LogIn size={14} />} onClick={() => void runAction('paste-pass', selected.id)} disabled={busyId === selected.id}>Paste password</Button>
                <Button variant="ghost" fullWidth leadingIcon={<ExternalLink size={14} />} onClick={() => openWebsite(selected.websiteUrl)} disabled={!selected.websiteUrl}>Open website</Button>
              </div>
              <p className="mt-4 text-11 leading-normal text-muted-strong">Password is never shown in Quick Access. Clipboard clears automatically.</p>
            </div>
          ) : (
            <div className="mt-6 text-13 text-muted-strong">
              {data?.locked ? 'Unlock the vault to use credentials.' : 'Select a credential to copy or paste it securely.'}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-4 border-t border-border bg-surface px-5 py-3 text-11 text-muted-strong">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span><span className="font-ui text-text">â†‘â†“</span> Navigate</span>
          <span><span className="font-ui text-text">Enter</span> Copy password</span>
          <span><span className="font-ui text-text">Ctrl+Shift+Enter</span> Paste</span>
          <span><span className="font-ui text-text">Esc</span> Close</span>
        </div>
        <div className="flex items-center gap-2">
          <Clock3 size={12} aria-hidden="true" />
          <span>{data?.locked ? 'Locked' : 'Local vault'}</span>
        </div>
      </div>
    </div>
  )
}

