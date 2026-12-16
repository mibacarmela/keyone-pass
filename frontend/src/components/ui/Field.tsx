import { useId } from 'react'
import type { ReactNode } from 'react'
import { AlertCircle } from 'lucide-react'
import clsx from 'clsx'
import type { ClassNameProps } from './types'

/** Stable, collision-free ids that tie labels, hints and errors to controls. */
export function useFieldIds(providedId?: string) {
  const generatedId = useId()
  const id = providedId ?? `kop-field-${generatedId}`

  return {
    id,
    hintId: `${id}-hint`,
    errorId: `${id}-error`,
  }
}

export type FieldIds = ReturnType<typeof useFieldIds>

export function describedBy(ids: FieldIds, hint?: ReactNode, error?: string): string | undefined {
  const parts = [hint ? ids.hintId : null, error ? ids.errorId : null].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : undefined
}

interface FieldLabelProps extends ClassNameProps {
  htmlFor: string
  children: ReactNode
  required?: boolean
}

export function FieldLabel({ htmlFor, children, required, className }: FieldLabelProps) {
  return (
    <label htmlFor={htmlFor} className={clsx('mb-1.5 block text-12 font-ui text-text', className)}>
      {children}
      {required ? <span className="ml-0.5 text-danger" aria-hidden="true">*</span> : null}
    </label>
  )
}

interface FieldMessageProps extends ClassNameProps {
  id: string
  children: ReactNode
  error?: boolean
}

export function FieldMessage({ id, children, error, className }: FieldMessageProps) {
  if (!children) return null

  return (
    <p
      id={id}
      className={clsx(
        'mt-1.5 flex items-start gap-1 text-11',
        error ? 'text-danger-text' : 'text-muted-strong',
        className,
      )}
    >
      {error ? <AlertCircle size={12} className="mt-px shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </p>
  )
}
