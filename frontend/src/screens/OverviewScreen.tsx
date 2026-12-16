import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  Clock3,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Star,
  AlertTriangle,
  Keyboard,
  Vault,
} from 'lucide-react'
import { Dashboard } from '../../wailsjs/go/main/App'
import type { DashboardData, AppRoute } from '../types'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, Spinner } from '../components/ui'

export interface OverviewScreenProps {
  /** Called when the user wants to navigate to another area. */
  onNavigate: (route: AppRoute) => void
}

function formatDate(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatDateTime(value: string): string {
  if (!value) return '—'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function scoreTone(score: number): 'success' | 'warning' | 'danger' | 'neutral' {
  if (!score && score !== 0) return 'neutral'
  if (score >= 80) return 'success'
  if (score >= 55) return 'warning'
  return 'danger'
}

function scoreLabel(score: number): string {
  if (!score && score !== 0) return 'Unknown'
  if (score >= 80) return 'Strong'
  if (score >= 55) return 'Fair'
  return 'Weak'
}

interface StatCardProps {
  label: string
  value: number
  icon: typeof KeyRound
  tone?: 'neutral' | 'blue' | 'success' | 'warning' | 'danger'
  detail: string
}

function StatCard({ label, value, icon: Icon, tone = 'neutral', detail }: StatCardProps) {
  const iconTone = {
    neutral: 'bg-text/5 text-muted-strong',
    blue: 'bg-blue/10 text-blue',
    success: 'bg-success/10 text-success-text',
    warning: 'bg-warning/10 text-warning-text',
    danger: 'bg-danger/10 text-danger-text',
  }[tone]

  return (
    <Card padding="md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">{label}</p>
          <p className="mt-3 text-28 font-semibold text-text">{value}</p>
          <p className="mt-2 text-12 text-muted-strong">{detail}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control ${iconTone}`}>
          <Icon size={18} aria-hidden="true" />
        </div>
      </div>
    </Card>
  )
}

export function OverviewScreen({ onNavigate }: OverviewScreenProps) {
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const result = await Dashboard()
      setData(result as unknown as DashboardData)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  if (loading) {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Overview</p>
          <h1 className="mt-1 text-28 font-semibold text-text">Dashboard</h1>
        </div>
        <Card padding="lg">
          <div className="flex items-center justify-center py-10 text-muted-strong">
            <div className="flex items-center gap-3 text-13">
              <Spinner size="md" />
              <span>Loading your vault overview.</span>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Overview</p>
          <h1 className="mt-1 text-28 font-semibold text-text">Dashboard</h1>
        </div>
        <Card padding="md">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-danger/10 text-danger-text">
              <ShieldAlert size={18} aria-hidden="true" />
            </div>
            <div>
              <p className="text-14 font-ui text-text">Could not load dashboard</p>
              <p className="mt-1 text-13 text-muted-strong">{error ?? 'An unexpected error occurred.'}</p>
              <Button variant="secondary" size="sm" className="mt-3" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  const recent = Array.isArray(data.recent) ? data.recent : []
  const issueCount = (data.weakCount || 0) + (data.reusedCount || 0)
  const hasIssues = issueCount > 0

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-12 font-ui uppercase tracking-label text-muted-strong">Overview</p>
          <h1 className="mt-1 text-28 font-semibold text-text">Dashboard</h1>
          <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">
            A clear view of your personal vault. Your data stays local and protected on this device.
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()}>
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total credentials"
          value={data.totalCredentials ?? 0}
          icon={KeyRound}
          tone="blue"
          detail="Saved in your personal vault"
        />
        <StatCard
          label="Favorites"
          value={data.favorites ?? 0}
          icon={Star}
          tone="warning"
          detail="Quick access items"
        />
        <StatCard
          label="Weak passwords"
          value={data.weakCount ?? 0}
          icon={AlertTriangle}
          tone={(data.weakCount ?? 0) > 0 ? 'warning' : 'success'}
          detail={(data.weakCount ?? 0) > 0 ? 'Should be updated' : 'No weak passwords found'}
        />
        <StatCard
          label="Reused passwords"
          value={data.reusedCount ?? 0}
          icon={ShieldAlert}
          tone={(data.reusedCount ?? 0) > 0 ? 'danger' : 'success'}
          detail={(data.reusedCount ?? 0) > 0 ? 'Used on multiple accounts' : 'No reuse detected'}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card padding="md" className="min-w-0">
          <CardHeader className="mb-0">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Recently added or updated credentials. Passwords are never shown here.</CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              trailingIcon={<ArrowRight size={14} />}
              onClick={() => onNavigate('vault')}
            >
              Open vault
            </Button>
          </CardHeader>
          <CardContent className="mt-4">
            {recent.length === 0 ? (
              <EmptyState
                icon={Clock3}
                title="No recent activity"
                description="Credentials you add or update will appear here for quick access."
                actionLabel="Go to vault"
                onAction={() => onNavigate('vault')}
              />
            ) : (
              <ul className="divide-y divide-border/70">
                {recent.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 py-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-control bg-navy/6 text-navy">
                      {(item as any).iconUrl ? (
                        <img src={(item as any).iconUrl} alt="" className="h-full w-full object-contain bg-white" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }} />
                      ) : (
                        <Vault size={16} aria-hidden="true" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-13 font-ui text-text">{item.title || 'Untitled'}</p>
                        {item.favorite ? <Star size={13} className="shrink-0 fill-warning text-warning" aria-label="Favorite" /> : null}
                      </div>
                      <p className="mt-0.5 truncate text-12 text-muted-strong">
                        {item.username || 'No username'}
                        {item.websiteUrl ? <span className="text-muted"> · {item.websiteUrl}</span> : null}
                      </p>
                    </div>
                    <div className="hidden flex-col items-end gap-1 sm:flex">
                      <Badge tone={scoreTone(item.passwordScore)} size="sm" dot>
                        {scoreLabel(item.passwordScore)}
                      </Badge>
                      <span className="text-11 text-muted-strong">{formatDateTime(item.modifiedAt || item.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card padding="md">
            <CardHeader className="mb-0">
              <div>
                <CardTitle>Security overview</CardTitle>
                <CardDescription>Local password health checks.</CardDescription>
              </div>
              <div
                className={[
                  'flex h-9 w-9 items-center justify-center rounded-control',
                  hasIssues ? 'bg-warning/10 text-warning-text' : 'bg-success/10 text-success-text',
                ].join(' ')}
              >
                {hasIssues ? <ShieldAlert size={18} aria-hidden="true" /> : <ShieldCheck size={18} aria-hidden="true" />}
              </div>
            </CardHeader>
            <CardContent className="mt-4 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-13 text-muted-strong">Overall status</p>
                <Badge tone={hasIssues ? 'warning' : 'success'} dot>
                  {hasIssues ? 'Attention needed' : 'Looking good'}
                </Badge>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 text-13">
                  <span className="text-muted-strong">Weak passwords</span>
                  <span className="font-ui text-text">{data.weakCount ?? 0}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-13">
                  <span className="text-muted-strong">Reused passwords</span>
                  <span className="font-ui text-text">{data.reusedCount ?? 0}</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-13">
                  <span className="text-muted-strong">Total credentials</span>
                  <span className="font-ui text-text">{data.totalCredentials ?? 0}</span>
                </div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                trailingIcon={<ArrowRight size={14} />}
                onClick={() => onNavigate('security')}
              >
                Open Security Center
              </Button>
            </CardContent>
          </Card>

          <Card padding="md">
            <CardHeader className="mb-0">
              <div>
                <CardTitle>Quick Access</CardTitle>
                <CardDescription>Open KeyOne Pass from anywhere.</CardDescription>
              </div>
              <div className="flex h-9 w-9 items-center justify-center rounded-control bg-blue/10 text-blue">
                <Keyboard size={18} aria-hidden="true" />
              </div>
            </CardHeader>
            <CardContent className="mt-4">
              <div className="flex items-center justify-between gap-3 rounded-control border border-border bg-background/60 px-3 py-3">
                <div>
                  <p className="text-12 text-muted-strong">Global shortcut</p>
                  <p className="mt-1 text-13 font-ui text-text">{data.shortcut || 'Not configured'}</p>
                </div>
                <Badge tone="blue" size="sm">
                  Shortcut
                </Badge>
              </div>
              <p className="mt-3 text-12 text-muted-strong">
                Use this shortcut to bring KeyOne Pass to the front when you need a password.
              </p>
              <div className="mt-4 border-t border-border/70 pt-3 text-12 text-muted-strong">
                <span className="text-muted">Vault created:</span>{' '}
                <span className="text-muted-strong">{formatDate(data.vaultCreatedAt)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
