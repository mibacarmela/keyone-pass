import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Copy, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react'
import { SecurityReport as FetchSecurityReport } from '../../wailsjs/go/main/App'
import { vault } from '../../wailsjs/go/models'
import { Badge, Button, Card, EmptyState, Spinner, useToast } from '../components/ui'

export interface SecurityCenterScreenProps {
  /** Optional: navigate to a credential in the vault. */
  onOpenVault?: () => void
}

interface FindingSectionProps {
  title: string
  description: string
  items: vault.FindingItem[]
  tone: 'warning' | 'danger' | 'neutral'
  icon: typeof AlertTriangle
  emptyLabel: string
}

function FindingSection({ title, description, items, tone, icon: Icon, emptyLabel }: FindingSectionProps) {
  return (
    <Card padding="md" className="h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={[
              'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-control',
              tone === 'danger' ? 'bg-danger/10 text-danger-text' : '',
              tone === 'warning' ? 'bg-warning/10 text-warning-text' : '',
              tone === 'neutral' ? 'bg-text/5 text-muted-strong' : '',
            ].join(' ')}
          >
            <Icon size={18} aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-16 font-semibold text-text">{title}</h2>
            <p className="mt-1 text-12 text-muted-strong">{description}</p>
          </div>
        </div>
        <Badge tone={tone} size="sm">
          {items.length}
        </Badge>
      </div>

      <div className="mt-4">
        {items.length === 0 ? (
          <div className="rounded-control border border-border bg-background/60 px-3 py-3 text-12 text-muted-strong">
            {emptyLabel}
          </div>
        ) : (
          <ul className="divide-y divide-border/70 rounded-control border border-border bg-surface">
            {items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-13 font-ui text-text">{item.title || 'Untitled credential'}</p>
                  <p className="mt-0.5 text-11 text-muted-strong">Credential ID: {item.id}</p>
                </div>
                <Badge tone={tone} size="sm" dot>
                  Review
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  )
}

function percent(part: number, total: number): number {
  if (total <= 0) return 0
  return Math.round((part / total) * 100)
}

export function SecurityCenterScreen({ onOpenVault }: SecurityCenterScreenProps) {
  const toast = useToast()
  const [report, setReport] = useState<vault.SecurityReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await FetchSecurityReport()
      setReport(result)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to load the security report.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const weak = report?.weak ?? []
  const reused = report?.reused ?? []
  const duplicates = report?.duplicates ?? []
  const total = report?.total ?? 0
  const strong = report?.strong ?? 0
  const issueCount = weak.length + reused.length + duplicates.length
  const strongPct = percent(strong, total)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Security center</p>
          <h1 className="mt-1 text-28 font-semibold text-text">Vault health</h1>
          <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">
            Review passwords that may need attention. This report shows findings from your local vault and never displays
            password values.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onOpenVault ? (
            <Button variant="secondary" onClick={onOpenVault}>
              Open vault
            </Button>
          ) : null}
          <Button
            variant="secondary"
            leadingIcon={<RefreshCw size={15} />}
            onClick={() => void load()}
            disabled={loading}
          >
            Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <Card padding="md">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-danger/10 text-danger-text">
              <ShieldAlert size={18} aria-hidden="true" />
            </div>
            <div>
              <p className="text-14 font-ui text-text">Could not load security report</p>
              <p className="mt-1 text-13 text-muted-strong">{error}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          </div>
        </Card>
      ) : loading ? (
        <Card padding="lg">
          <div className="flex items-center justify-center py-10 text-muted-strong">
            <div className="flex items-center gap-3 text-13">
              <Spinner size="md" />
              <span>Analyzing vault security.</span>
            </div>
          </div>
        </Card>
      ) : report ? (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <Card padding="md">
              <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Strong passwords</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-28 font-semibold text-text">{strong}</p>
                <Badge tone="success" dot>
                  {strongPct}% of vault
                </Badge>
              </div>
              <p className="mt-2 text-12 text-muted-strong">Out of {total} total credential{total === 1 ? '' : 's'}.</p>
            </Card>

            <Card padding="md">
              <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Weak passwords</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-28 font-semibold text-text">{weak.length}</p>
                <Badge tone={weak.length > 0 ? 'warning' : 'success'} dot>
                  {weak.length > 0 ? 'Needs review' : 'All clear'}
                </Badge>
              </div>
              <p className="mt-2 text-12 text-muted-strong">Passwords that are too easy to guess.</p>
            </Card>

            <Card padding="md">
              <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Reused passwords</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-28 font-semibold text-text">{reused.length}</p>
                <Badge tone={reused.length > 0 ? 'danger' : 'success'} dot>
                  {reused.length > 0 ? 'Action needed' : 'All clear'}
                </Badge>
              </div>
              <p className="mt-2 text-12 text-muted-strong">Used on more than one account.</p>
            </Card>

            <Card padding="md">
              <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Duplicate entries</p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-28 font-semibold text-text">{duplicates.length}</p>
                <Badge tone={duplicates.length > 0 ? 'neutral' : 'success'} dot>
                  {duplicates.length > 0 ? 'Review' : 'All clear'}
                </Badge>
              </div>
              <p className="mt-2 text-12 text-muted-strong">Entries that may refer to the same account.</p>
            </Card>
          </div>

          <Card padding="md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div
                  className={[
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-control',
                    issueCount === 0 ? 'bg-success/10 text-success-text' : 'bg-warning/10 text-warning-text',
                  ].join(' ')}
                >
                  {issueCount === 0 ? <ShieldCheck size={20} aria-hidden="true" /> : <ShieldAlert size={20} aria-hidden="true" />}
                </div>
                <div>
                  <h2 className="text-16 font-semibold text-text">
                    {issueCount === 0 ? 'No security issues found' : `${issueCount} item${issueCount === 1 ? '' : 's'} need review`}
                  </h2>
                  <p className="mt-1 max-w-[60ch] text-13 text-muted-strong">
                    {issueCount === 0
                      ? 'Your saved passwords look healthy based on the checks available in Phase 1.'
                      : 'Update weak or reused passwords, and clean up duplicates. Open the affected credential in your vault to make changes.'}
                  </p>
                </div>
              </div>
              {issueCount === 0 ? (
                <Badge tone="success" dot>
                  Healthy
                </Badge>
              ) : (
                <Badge tone="warning" dot>
                  Attention needed
                </Badge>
              )}
            </div>
          </Card>

          {total === 0 ? (
            <Card padding="md">
              <EmptyState
                icon={ShieldCheck}
                title="No credentials to analyze yet"
                description="Add credentials to your vault to see password health, reuse, and duplicate findings here."
                actionLabel={onOpenVault ? 'Go to vault' : undefined}
                onAction={onOpenVault}
              />
            </Card>
          ) : (
            <div className="grid gap-4 xl:grid-cols-3">
              <FindingSection
                title="Weak passwords"
                description="These credentials have low-strength passwords. Consider replacing them with a strong, unique password."
                items={weak}
                tone="warning"
                icon={AlertTriangle}
                emptyLabel="No weak passwords found."
              />
              <FindingSection
                title="Reused passwords"
                description="These credentials share a password with another account. Reuse increases risk if one site is compromised."
                items={reused}
                tone="danger"
                icon={Copy}
                emptyLabel="No reused passwords found."
              />
              <FindingSection
                title="Duplicate entries"
                description="These entries may be duplicates. Review them in your vault and keep the one you need."
                items={duplicates}
                tone="neutral"
                icon={CheckCircle2}
                emptyLabel="No duplicate entries found."
              />
            </div>
          )}

          <p className="text-11 text-muted-strong">
            Security checks are performed locally. Password values are never shown in this report.
          </p>
        </>
      ) : null}
    </div>
  )
}
