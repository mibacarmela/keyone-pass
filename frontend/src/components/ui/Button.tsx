import { forwardRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'
import { Spinner } from './Spinner'
import type { ButtonVariant, ClassNameProps, ComponentSize } from './types'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, ClassNameProps {
  variant?: ButtonVariant
  size?: ComponentSize
  loading?: boolean
  leadingIcon?: ReactNode
  trailingIcon?: ReactNode
  fullWidth?: boolean
}

const baseClasses = [
  'relative inline-flex shrink-0 items-center justify-center gap-2 rounded-control border',
  'font-ui transition-colors duration-micro ease-kop',
  'focus-visible:outline-none focus-visible:border-blue focus-visible:ring-2 focus-visible:ring-blue/20',
  'disabled:cursor-not-allowed disabled:opacity-50',
].join(' ')

const variantClasses: Record<ButtonVariant, string> = {
  primary: 'border-blue bg-blue text-white hover:border-blue-hover hover:bg-blue-hover active:border-blue-active active:bg-blue-active',
  secondary: 'border-border bg-surface text-text hover:border-border-strong hover:bg-text/5 active:bg-text/10',
  ghost: 'border-transparent bg-transparent text-muted-strong hover:bg-text/5 hover:text-text active:bg-text/10',
  danger: 'border-danger bg-danger text-white hover:border-danger-hover hover:bg-danger-hover active:border-danger-active active:bg-danger-active',
}

const sizeClasses: Record<ComponentSize, string> = {
  sm: 'h-8 px-3 text-12',
  md: 'h-10 px-4 text-13',
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    leadingIcon,
    trailingIcon,
    fullWidth = false,
    disabled,
    className,
    children,
    type = 'button',
    ...rest
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(baseClasses, variantClasses[variant], sizeClasses[size], fullWidth && 'w-full', className)}
      {...rest}
    >
      {loading ? (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <Spinner size="sm" />
        </span>
      ) : null}
      <span className={clsx('inline-flex items-center gap-2', loading && 'invisible')}>
        {leadingIcon ? <span className="inline-flex shrink-0" aria-hidden="true">{leadingIcon}</span> : null}
        {children}
        {trailingIcon ? <span className="inline-flex shrink-0" aria-hidden="true">{trailingIcon}</span> : null}
      </span>
    </button>
  )
})
