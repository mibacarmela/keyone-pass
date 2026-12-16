import type { ReactNode } from 'react'
import clsx from 'clsx'
import { Button } from './Button'
import type { ClassNameProps, IconComponent } from './types'

export interface EmptyStateProps extends ClassNameProps {
  icon?: IconComponent
  title: string
  /** One short, specific explanation of what the user can do next. */
  description: string
  actionLabel?: string
  onAction?: () => void
  children?: ReactNode
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  children,
  className,
}: EmptyStateProps) {
  return (
    <div className={clsx('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {Icon ? (
        <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-panel bg-text/5 text-muted">
          <Icon size={20} aria-hidden="true" />
        </span>
      ) : null}
      <h3 className="text-16 font-semibold text-text">{title}</h3>
      <p className="mt-1 max-w-[52ch] text-13 leading-normal text-muted-strong">{description}</p>
      {actionLabel && onAction ? (
        <Button variant="primary" size="sm" className="mt-5" onClick={onAction}>
          {actionLabel}
        </Button>
      ) : null}
      {children}
    </div>
  )
}
