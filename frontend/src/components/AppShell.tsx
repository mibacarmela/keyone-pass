import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Header, type HeaderProps } from './Header'
import { Sidebar, type SidebarNavItem, type SidebarProps } from './Sidebar'
import type { AppRoute } from '../types'

export interface AppShellProps {
  activeView: AppRoute
  onNavigate: (view: AppRoute) => void
  navItems: SidebarNavItem[]
  searchValue: string
  onSearchChange: (value: string) => void
  onAdd: () => void
  onLock?: () => void
  userName?: string
  userEmail?: string
  statusLabel?: string
  statusTone?: SidebarProps['statusTone']
  children: ReactNode
  headerActions?: HeaderProps['actions']
  className?: string
}

export function AppShell({
  activeView,
  onNavigate,
  navItems,
  searchValue,
  onSearchChange,
  onAdd,
  onLock,
  userName,
  userEmail,
  statusLabel = 'Vault unlocked',
  statusTone = 'success',
  children,
  headerActions,
  className,
}: AppShellProps) {
  return (
    <div className={clsx('flex min-h-screen bg-background text-text', className)}>
      <Sidebar
        activeView={activeView}
        items={navItems}
        onNavigate={onNavigate}
        onLock={onLock}
        statusLabel={statusLabel}
        statusTone={statusTone}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          searchValue={searchValue}
          onSearchChange={onSearchChange}
          onAdd={onAdd}
          userName={userName}
          userEmail={userEmail}
          actions={headerActions}
        />
        <main className="min-w-0 flex-1 overflow-auto px-content-pad py-8">
          <div className="mx-auto w-full max-w-content">{children}</div>
        </main>
      </div>
    </div>
  )
}
