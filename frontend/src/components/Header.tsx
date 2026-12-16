import { Search, Plus, ShieldCheck, Bell } from 'lucide-react'
import clsx from 'clsx'
import { Button, IconButton, Input } from './ui'

export interface HeaderProps {
  searchValue: string
  onSearchChange: (value: string) => void
  onAdd: () => void
  userName?: string
  userEmail?: string
  actions?: import('react').ReactNode
  className?: string
}

function initials(name?: string) {
  if (!name) return 'KP'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('') || 'KP'
}

export function Header({
  searchValue,
  onSearchChange,
  onAdd,
  userName = 'KeyOne user',
  userEmail,
  actions,
  className,
}: HeaderProps) {
  return (
    <header
      className={clsx(
        'sticky top-0 z-20 flex h-16 items-center gap-4 border-b border-border bg-surface/95 px-content-pad backdrop-blur-sm',
        className,
      )}
    >
      <div className="min-w-0 flex-1 max-w-[420px]">
        <Input
          aria-label="Search credentials"
          placeholder="Search vault..."
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          leadingIcon={<Search size={16} />}
          className="h-9"
        />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-pill border border-success/20 bg-success/10 px-3 py-1.5 text-12 font-ui text-success-text md:inline-flex">
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Protected</span>
        </div>

        {actions}

        <IconButton label="Notifications" icon={Bell} size="sm" />
        <Button size="sm" leadingIcon={<Plus size={15} />} onClick={onAdd}>
          Add credential
        </Button>

        <div className="ml-2 flex items-center gap-3 border-l border-border pl-4">
          <div className="hidden text-right sm:block">
            <p className="text-13 font-ui text-text">{userName}</p>
            {userEmail ? <p className="text-11 text-muted-strong">{userEmail}</p> : null}
          </div>
          <div
            className="flex h-9 w-9 items-center justify-center rounded-pill bg-navy text-12 font-ui text-white"
            aria-hidden="true"
            title={userName}
          >
            {initials(userName)}
          </div>
        </div>
      </div>
    </header>
  )
}
