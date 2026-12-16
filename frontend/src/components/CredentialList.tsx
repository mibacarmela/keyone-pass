import clsx from 'clsx'
import { ExternalLink, Globe2, Star } from 'lucide-react'
import type { CredentialView } from '../types'
import { Badge, IconButton } from './ui'

interface CredentialListProps {
  items: CredentialView[]
  onOpen: (id: string) => void
  onToggleFavorite: (id: string, favorite: boolean) => void
  className?: string
}

function hostOf(url: string): string {
  if (!url) return 'No website'
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function CredentialList({ items, onOpen, onToggleFavorite, className }: CredentialListProps) {
  if (items.length === 0) {
    return <div className={clsx('rounded-panel border border-border bg-surface px-6 py-12 text-center text-14 text-muted', className)}>
      No credentials match this view.
    </div>
  }

  return (
    <ul className={clsx('divide-y divide-border overflow-hidden rounded-panel border border-border bg-surface', className)}>
      {items.map((item) => (
        <li key={item.id} className="group flex min-h-row items-center gap-4 px-4 py-3 transition-colors duration-micro hover:bg-text/[0.025]">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-blue/[0.08] text-blue">
            <Globe2 size={17} aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={() => onOpen(item.id)}
            aria-label={`Open ${item.title}`}
            className="flex min-w-0 flex-1 items-center gap-4 text-left focus-visible:outline-none"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-14 font-ui text-text">{item.title}</span>
                {item.favorite ? <Star size={13} className="fill-warning text-warning" aria-hidden="true" /> : null}
              </span>
              <span className="mt-0.5 block truncate text-12 text-muted">{item.username || 'No username'}</span>
            </span>
            <span className="hidden w-40 shrink-0 items-center gap-1.5 text-12 text-muted md:flex">
              <ExternalLink size={12} aria-hidden="true" />
              <span className="truncate">{hostOf(item.websiteUrl)}</span>
            </span>
            <Badge tone="neutral">{item.category}</Badge>
          </button>
          <IconButton
            label={item.favorite ? `Remove ${item.title} from favorites` : `Add ${item.title} to favorites`}
            icon={Star}
            className={item.favorite ? 'fill-warning text-warning' : undefined}
            onClick={() => onToggleFavorite(item.id, !item.favorite)}
          />
        </li>
      ))}
    </ul>
  )
}
