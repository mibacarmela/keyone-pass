import type { LucideIcon } from 'lucide-react'
import { Lock, Shield, Vault } from 'lucide-react'
import clsx from 'clsx'
import { Badge, IconButton } from './ui'
import type { StatusTone } from './ui'
import type { AppRoute } from '../types'

export interface SidebarNavItem {
  id: AppRoute
  label: string
  icon: LucideIcon
  count?: number
}

export interface SidebarProps {
  activeView: AppRoute
  items: SidebarNavItem[]
  onNavigate: (view: AppRoute) => void
  onLock?: () => void
  statusLabel?: string
  statusTone?: StatusTone
  className?: string
}

export function Sidebar({
  activeView,
  items,
  onNavigate,
  onLock,
  statusLabel = 'Vault unlocked',
  statusTone = 'success',
  className,
}: SidebarProps) {
  return (
    <aside
      className={clsx(
        'flex w-sidebar shrink-0 flex-col border-r border-white/10 bg-navy px-4 py-5 text-white',
        className,
      )}
    >
      <div className="flex items-center gap-3 px-2 pb-8">
        <div className="flex h-9 w-9 items-center justify-center rounded-control bg-white/10 text-white">
          <Shield size={18} aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-14 font-semibold tracking-heading text-white">KeyOne Pass</p>
          <p className="text-11 text-white/60">Personal vault</p>
        </div>
      </div>

      <div className="px-2 pb-3">
        <p className="text-11 font-ui uppercase tracking-label text-white/45">Workspace</p>
      </div>

      <nav aria-label="Vault navigation" className="flex flex-col gap-1">
        {items.map((item) => {
          const Icon = item.icon
          const active = item.id === activeView
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'group flex h-10 w-full items-center gap-3 rounded-control px-3 text-left text-13 font-ui transition-colors duration-micro ease-kop',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30',
                active
                  ? 'bg-white/12 text-white'
                  : 'text-white/72 hover:bg-white/8 hover:text-white',
              )}
            >
              <Icon size={17} className={clsx('shrink-0', active ? 'text-white' : 'text-white/70 group-hover:text-white')} aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {typeof item.count === 'number' ? (
                <span
                  className={clsx(
                    'inline-flex min-w-5 items-center justify-center rounded-pill px-1.5 text-11',
                    active ? 'bg-white/14 text-white' : 'bg-white/8 text-white/65',
                  )}
                >
                  {item.count}
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>

      <div className="mt-auto space-y-3 pt-6">
        <div className="rounded-panel border border-white/10 bg-white/5 px-3 py-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-12 font-ui text-white">
                <Vault size={14} className="text-white/70" aria-hidden="true" />
                Vault status
              </p>
              <div className="mt-2">
                <Badge tone={statusTone} size="sm" dot>
                  {statusLabel}
                </Badge>
              </div>
            </div>
            {onLock ? (
              <IconButton
                label="Lock vault"
                icon={Lock}
                size="sm"
                onClick={onLock}
                className="text-white/75 hover:bg-white/10 hover:text-white focus-visible:border-white/40 focus-visible:ring-white/20"
              />
            ) : null}
          </div>
        </div>
        <p className="px-2 text-11 leading-normal text-white/45">
          Your data stays local. Unlock is required before credentials are shown.
        </p>
      </div>
    </aside>
  )
}
