import type { HTMLAttributes } from 'react'
import clsx from 'clsx'
import type { ClassNameProps } from './types'

export interface SpinnerProps extends HTMLAttributes<HTMLSpanElement>, ClassNameProps {
  /** sm = 14px, md = 18px, lg = 24px. */
  size?: 'sm' | 'md' | 'lg'
  /** Supplying a label exposes an accessible status; omit it for decorative use. */
  label?: string
}

const sizeClasses = {
  sm: 'h-3.5 w-3.5',
  md: 'h-[18px] w-[18px]',
  lg: 'h-6 w-6',
} as const

export function Spinner({ size = 'md', label, className, ...rest }: SpinnerProps) {
  return (
    <span
      role={label ? 'status' : undefined}
      aria-hidden={label ? undefined : true}
      className={clsx('inline-flex shrink-0 items-center justify-center', className)}
      {...rest}
    >
      <svg
        className={clsx(sizeClasses[size], 'animate-spin motion-reduce:animate-none')}
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" />
        <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {label ? <span className="sr-only">{label}</span> : null}
    </span>
  )
}
