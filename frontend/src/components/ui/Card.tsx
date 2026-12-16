import { forwardRef } from 'react'
import type { HTMLAttributes } from 'react'
import clsx from 'clsx'
import type { ClassNameProps } from './types'

export interface CardProps extends HTMLAttributes<HTMLDivElement>, ClassNameProps {
  /** Adds a restrained blue emphasis on hover for selectable cards. */
  interactive?: boolean
  padding?: 'none' | 'sm' | 'md' | 'lg'
}

const paddingClasses = {
  none: '',
  sm: 'p-3',
  md: 'p-5',
  lg: 'p-8',
} as const

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { interactive = false, padding = 'md', className, children, ...rest },
  ref,
) {
  return (
    <div
      ref={ref}
      className={clsx(
        'rounded-panel border border-border bg-surface',
        paddingClasses[padding],
        interactive &&
          'transition-colors duration-micro ease-kop hover:border-blue/40 focus-visible:outline-none focus-visible:border-blue focus-visible:ring-2 focus-visible:ring-blue/20',
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
})

export interface CardHeaderProps extends HTMLAttributes<HTMLDivElement>, ClassNameProps {}

export function CardHeader({ className, ...rest }: CardHeaderProps) {
  return <div className={clsx('mb-4 flex items-start justify-between gap-4', className)} {...rest} />
}

export interface CardTitleProps extends HTMLAttributes<HTMLHeadingElement>, ClassNameProps {}

export function CardTitle({ className, ...rest }: CardTitleProps) {
  return <h3 className={clsx('text-16 font-semibold text-text', className)} {...rest} />
}

export interface CardDescriptionProps extends HTMLAttributes<HTMLParagraphElement>, ClassNameProps {}

export function CardDescription({ className, ...rest }: CardDescriptionProps) {
  return <p className={clsx('mt-1 text-13 text-muted-strong', className)} {...rest} />
}

export interface CardContentProps extends HTMLAttributes<HTMLDivElement>, ClassNameProps {}

export function CardContent({ className, ...rest }: CardContentProps) {
  return <div className={clsx('text-13 text-text', className)} {...rest} />
}

export interface CardFooterProps extends HTMLAttributes<HTMLDivElement>, ClassNameProps {}

export function CardFooter({ className, ...rest }: CardFooterProps) {
  return <div className={clsx('mt-5 flex items-center justify-end gap-2', className)} {...rest} />
}
