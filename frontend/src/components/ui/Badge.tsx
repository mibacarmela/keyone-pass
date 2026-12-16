import type { HTMLAttributes } from 'react'
import clsx from 'clsx'
import type { ClassNameProps, ComponentSize, StatusTone } from './types'

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, ClassNameProps {
  tone?: StatusTone
  size?: ComponentSize
  /** Adds a small dot using the badge's current text color. */
  dot?: boolean
}

const toneClasses: Record<StatusTone, string> = {
  neutral: 'border-border bg-text/5 text-muted-strong',
  blue: 'border-blue/20 bg-blue/10 text-blue',
  success: 'border-success/20 bg-success/10 text-success-text',
  warning: 'border-warning/25 bg-warning/10 text-warning-text',
  danger: 'border-danger/20 bg-danger/10 text-danger-text',
}

const sizeClasses: Record<ComponentSize, string> = {
  sm: 'h-5 px-2 text-11',
  md: 'h-6 px-2.5 text-12',
}

export function Badge({
  tone = 'neutral',
  size = 'sm',
  dot = false,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center gap-1.5 rounded-pill border font-ui',
        toneClasses[tone],
        sizeClasses[size],
        className,
      )}
      {...rest}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-pill bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
