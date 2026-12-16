import { useEffect, useMemo, useState } from 'react'
import { Check, ExternalLink, Eye, EyeOff, ImageIcon, RefreshCw, Trash2 } from 'lucide-react'
import { Button, IconButton, Input, Modal, Select, Textarea } from '../components/ui'
import type { SelectOption } from '../components/ui'
import type { main } from '../../wailsjs/go/models'
import { vault } from '../../wailsjs/go/models'
import { GeneratePassword, PasswordScore } from '../../wailsjs/go/main/App'

export interface CredentialEditorValues {
  title: string
  websiteUrl: string
  username: string
  password: string
  notes: string
  category: string
  tags: string
  favorite: boolean
  iconUrl: string
}

export interface CredentialEditorProps {
  open: boolean
  mode: 'create' | 'edit'
  credential?: vault.CredentialView | null
  categories: string[]
  busy?: boolean
  onClose: () => void
  onSave: (input: vault.CredentialInput) => Promise<void> | void
  onDelete?: (credential: vault.CredentialView) => Promise<void> | void
}

const CATEGORY_OPTIONS = ['General', 'Social', 'Work', 'Finance', 'Personal', 'Developer', 'Email']

function toValues(credential?: vault.CredentialView | null): CredentialEditorValues {
  return {
    title: credential?.title ?? '',
    websiteUrl: credential?.websiteUrl ?? '',
    username: credential?.username ?? '',
    password: credential?.password ?? '',
    notes: credential?.notes ?? '',
    category: credential?.category ?? 'General',
    tags: (credential?.tags ?? []).join(', '),
    favorite: credential?.favorite ?? false,
    iconUrl: (credential as any)?.iconUrl ?? '',
  }
}

function toInput(values: CredentialEditorValues): vault.CredentialInput {
  return {
    title: values.title.trim(),
    websiteUrl: values.websiteUrl.trim(),
    username: values.username.trim(),
    password: values.password,
    notes: values.notes.trim(),
    category: values.category.trim() || 'General',
    tags: values.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean),
    favorite: values.favorite,
    iconUrl: values.iconUrl.trim(),
  } as any
}

function scoreTone(score: number): { label: string; className: string } {
  if (score >= 80) return { label: 'Strong', className: 'text-success-text' }
  if (score >= 55) return { label: 'Fair', className: 'text-warning-text' }
  return { label: 'Weak', className: 'text-danger-text' }
}

function guessDomain(websiteUrl: string, title: string): string {
  const raw = websiteUrl.trim()
  if (raw) {
    try {
      const u = new URL(/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(raw) ? raw : `https://${raw}`)
      return u.hostname.replace(/^www\./, '')
    } catch { /* ignore */ }
  }
  const t = title.trim().toLowerCase()
  if (!t) return ''
  // simple guess: "github" -> github.com
  const cleaned = t.replace(/[^a-z0-9.-\s]/g, '').trim().split(/\s+/)[0]
  if (!cleaned) return ''
  if (cleaned.includes('.')) return cleaned
  return `${cleaned}.com`
}

function logoCandidates(domain: string): { label: string; url: string }[] {
  if (!domain) return []
  const d = encodeURIComponent(domain)
  return [
    { label: 'Google', url: `https://www.google.com/s2/favicons?domain=${d}&sz=128` },
    { label: 'DuckDuckGo', url: `https://icons.duckduckgo.com/ip3/${domain}.ico` },
    { label: 'Site icon', url: `https://${domain}/favicon.ico` },
  ]
}

export function CredentialEditor({
  open,
  mode,
  credential,
  categories,
  busy = false,
  onClose,
  onSave,
  onDelete,
}: CredentialEditorProps) {
  const [values, setValues] = useState<CredentialEditorValues>(() => toValues(credential))
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Partial<Record<keyof CredentialEditorValues, string>>>({})
  const [score, setScore] = useState<number>(credential?.passwordScore ?? 0)
  const [scoring, setScoring] = useState(false)
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    if (!open) return
    setValues(toValues(credential))
    setErrors({})
    setShowPassword(false)
    setScore(credential?.passwordScore ?? 0)
  }, [open, credential])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    const password = values.password
    if (!password) {
      setScore(0)
      return
    }
    setScoring(true)
    PasswordScore(password)
      .then((value) => {
        if (!cancelled) setScore(typeof value === 'number' ? value : 0)
      })
      .catch(() => {
        if (!cancelled) setScore(0)
      })
      .finally(() => {
        if (!cancelled) setScoring(false)
      })
    return () => {
      cancelled = true
    }
  }, [open, values.password])

  const categoryOptions = useMemo<SelectOption[]>(() => {
    const merged = Array.from(new Set([...CATEGORY_OPTIONS, ...categories.filter(Boolean), values.category].filter(Boolean)))
    return merged.map((category) => ({ value: category, label: category }))
  }, [categories, values.category])

  const setField = <K extends keyof CredentialEditorValues>(key: K, value: CredentialEditorValues[K]) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => {
      if (!current[key]) return current
      const next = { ...current }
      delete next[key]
      return next
    })
  }

  const validate = () => {
    const next: Partial<Record<keyof CredentialEditorValues, string>> = {}
    if (!values.title.trim()) next.title = 'Title is required.'
    if (!values.username.trim()) next.username = 'Username is required.'
    if (!values.password) next.password = 'Password is required.'
    if (values.websiteUrl.trim()) {
      try {
        // Allow scheme-less input by checking with https prefix for validation only.
        const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(values.websiteUrl.trim())
          ? values.websiteUrl.trim()
          : `https://${values.websiteUrl.trim()}`
        // eslint-disable-next-line no-new
        new URL(candidate)
      } catch {
        next.websiteUrl = 'Enter a valid URL.'
      }
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSave = async () => {
    if (!validate()) return
    await onSave(toInput(values))
  }

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const req: main.GenerateRequest = {
        length: 20,
        upper: true,
        digits: true,
        symbols: true,
        excludeAmbiguous: true,
      }
      const result = await GeneratePassword(req)
      if (result?.password) {
        setField('password', result.password)
        if (typeof result.score === 'number') setScore(result.score)
      }
    } finally {
      setGenerating(false)
    }
  }

  const tone = scoreTone(score)

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={mode === 'create' ? 'Add credential' : 'Edit credential'}
      description={
        mode === 'create'
          ? 'Store a new login in your local vault.'
          : 'Update details. Changes are saved to your encrypted vault.'
      }
      size="lg"
      closeOnOverlayClick={!busy}
      closeOnEscape={!busy}
      footer={
        <div className="flex w-full items-center justify-between gap-3">
          <div>
            {mode === 'edit' && credential && onDelete ? (
              <Button
                variant="danger"
                onClick={() => onDelete(credential)}
                disabled={busy}
                leadingIcon={<Trash2 size={15} />}
              >
                Delete
              </Button>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={handleSave} loading={busy}>
              {mode === 'create' ? 'Create credential' : 'Save changes'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          label="Title"
          required
          value={values.title}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setField('title', e.target.value)}
          placeholder="e.g. GitHub"
          error={errors.title}
          autoFocus
        />
        <Input
          label="Website URL"
          value={values.websiteUrl}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setField('websiteUrl', e.target.value)}
          placeholder="https://example.com"
          error={errors.websiteUrl}
        />
        <Input
          label="Username"
          required
          value={values.username}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setField('username', e.target.value)}
          placeholder="name@example.com"
          error={errors.username}
          autoComplete="off"
        />
        <Select
          label="Category"
          value={values.category}
          onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setField('category', e.target.value)}
          options={categoryOptions}
        />

        <div className="sm:col-span-2">
          <div className="flex items-end gap-2">
            <Input
              label="Password"
              required
              type={showPassword ? 'text' : 'password'}
              value={values.password}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setField('password', e.target.value)}
              placeholder="Enter a strong password"
              error={errors.password}
              autoComplete="new-password"
              className="pr-10"
              trailingAdornment={
                <IconButton
                  label={showPassword ? 'Hide password' : 'Show password'}
                  icon={showPassword ? EyeOff : Eye}
                  size="sm"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-pressed={showPassword}
                />
              }
              wrapperClassName="flex-1"
            />
            <Button
              variant="secondary"
              onClick={handleGenerate}
              loading={generating}
              leadingIcon={<RefreshCw size={15} />}
              className="mb-[1px]"
              aria-label="Generate password"
            >
              Generate
            </Button>
          </div>
          <div className="mt-2 flex items-center gap-3 text-12">
            <div className="h-1.5 flex-1 overflow-hidden rounded-pill bg-text/10" aria-hidden="true">
              <div
                className={clsxScoreBar(score)}
                style={{ width: `${Math.max(0, Math.min(100, score))}%` }}
              />
            </div>
            <span className={tone.className}>
              {scoring ? 'Checking…' : values.password ? `${tone.label} (${score})` : 'No password'}
            </span>
          </div>
          <p className="mt-1 text-11 text-muted-strong">Password is only shown when you choose to reveal it.</p>
        </div>

        <div className="sm:col-span-2">
          <Input
            label="Tags"
            value={values.tags}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setField('tags', e.target.value)}
            placeholder="work, important, 2fa"
            hint="Separate tags with commas."
          />
        </div>

        <div className="sm:col-span-2">
          <div className="rounded-control border border-border bg-background/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-12 font-ui text-text">Logo (optional)</p>
                <p className="mt-1 text-11 text-muted-strong">Click a logo to select it. We suggest logos from the website/domain.</p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  leadingIcon={<ImageIcon size={14} />}
                  onClick={() => {
                    const d = guessDomain(values.websiteUrl, values.title)
                    const first = logoCandidates(d)[0]
                    if (first) setField('iconUrl', first.url)
                  }}
                >
                  Find logo
                </Button>
                {values.iconUrl ? (
                  <Button type="button" variant="ghost" size="sm" onClick={() => setField('iconUrl', '')}>Remove</Button>
                ) : null}
              </div>
            </div>

            {(() => {
              const domain = guessDomain(values.websiteUrl, values.title)
              const candidates = logoCandidates(domain)
              if (!domain) {
                return <p className="mt-3 text-11 text-muted-strong">Enter a website URL or title first to get logo suggestions.</p>
              }
              return (
                <div className="mt-3">
                  <p className="mb-2 text-11 text-muted-strong">Suggestions for <span className="font-ui text-text">{domain}</span></p>
                  <div className="flex flex-wrap gap-2">
                    {candidates.map((c) => {
                      const selected = values.iconUrl === c.url
                      return (
                        <button
                          key={c.url}
                          type="button"
                          onClick={() => setField('iconUrl', c.url)}
                          className={`group relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-control border bg-surface transition-colors ${selected ? 'border-blue ring-2 ring-blue/20' : 'border-border hover:border-blue/40'}`}
                          title={`Use ${c.label} logo`}
                          aria-label={`Use ${c.label} logo`}
                          aria-pressed={selected}
                        >
                          <img src={c.url} alt={`${c.label} logo`} className="h-8 w-8 object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).style.opacity = '0.2' }} />
                          {selected ? <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-blue text-white"><Check size={10} /></span> : null}
                        </button>
                      )
                    })}
                    <a
                      href={`https://brandfetch.com/${domain}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-12 items-center gap-2 rounded-control border border-border px-3 text-11 text-muted-strong hover:bg-text/[0.03]"
                      title="Open Brandfetch"
                    >
                      <ExternalLink size={13} aria-hidden="true" />
                      Brandfetch
                    </a>
                  </div>
                </div>
              )
            })()}

            <details className="mt-3">
              <summary className="cursor-pointer text-11 text-muted-strong">Advanced: paste image URL manually</summary>
              <div className="mt-2">
                <Input
                  label="Image URL"
                  value={values.iconUrl}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setField('iconUrl', e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </details>
          </div>
        </div>

        <div className="sm:col-span-2">
          <Textarea
            label="Notes"
            value={values.notes}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setField('notes', e.target.value)}
            placeholder="Optional notes"
            rows={4}
          />
        </div>

        <div className="sm:col-span-2">
          <label className="inline-flex items-center gap-2 text-13 text-text">
            <input
              type="checkbox"
              checked={values.favorite}
              onChange={(e) => setField('favorite', e.target.checked)}
              className="h-4 w-4 rounded border-border text-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/20"
            />
            <span>Mark as favorite</span>
          </label>
        </div>
      </div>
    </Modal>
  )
}

function clsxScoreBar(score: number): string {
  if (score >= 80) return 'h-full rounded-pill bg-success transition-all duration-micro ease-kop'
  if (score >= 55) return 'h-full rounded-pill bg-warning transition-all duration-micro ease-kop'
  if (score > 0) return 'h-full rounded-pill bg-danger transition-all duration-micro ease-kop'
  return 'h-full rounded-pill bg-transparent'
}
