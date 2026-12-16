import { forwardRef } from 'react'
import type { ButtonHTMLAttributes } from 'react'
import clsx from 'clsx'
import type { ClassNameProps, ComponentSize, IconComponent } from './types'

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ClassNameProps {
  /** Required: icon-only controls must always have an accessible name. */
  label: string
  icon: IconComponent
  size?: ComponentSize
  tone?: 'default' | 'danger'
  pressed?: boolean
}

const sizeClasses: Record<ComponentSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon: Icon, size = 'md', tone = 'default', pressed, className, type = 'button', ...rest },
  ref,
) {
  const iconSize = size === 'sm' ? 15 : 17

  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded-control border border-transparent',
        'transition-colors duration-micro ease-kop',
        'focus-visible:outline-none focus-visible:border-blue focus-visible:ring-2 focus-visible:ring-blue/20',
        'disabled:cursor-not-allowed disabled:opacity-50',
        sizeClasses[size],
        tone === 'danger'
          ? 'text-muted-strong hover:bg-danger/10 hover:text-danger-text'
          : 'text-muted-strong hover:bg-text/5 hover:text-text',
        pressed && 'border-blue/20 bg-blue/10 text-blue',
        className,
      )}
      {...rest}
    >
      <Icon size={iconSize} aria-hidden="true" />
    </button>
  )
})
