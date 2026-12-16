import { forwardRef } from 'react'
import type { TextareaHTMLAttributes } from 'react'
import clsx from 'clsx'
import { FieldLabel, FieldMessage, describedBy, useFieldIds } from './Field'
import type { ClassNameProps } from './types'

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement>, ClassNameProps {
  label?: string
  hint?: string
  error?: string
  wrapperClassName?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  {
    label,
    hint,
    error,
    wrapperClassName,
    className,
    id,
    rows = 3,
    required,
    'aria-invalid': ariaInvalid,
    ...rest
  },
  ref,
) {
  const ids = useFieldIds(id)

  return (
    <div className={clsx('w-full', wrapperClassName)}>
      {label ? (
        <FieldLabel htmlFor={ids.id} required={required}>
          {label}
        </FieldLabel>
      ) : null}
      <textarea
        ref={ref}
        id={ids.id}
        rows={rows}
        required={required}
        aria-invalid={ariaInvalid ?? Boolean(error)}
        aria-describedby={describedBy(ids, hint, error)}
        className={clsx(
          'block min-h-[84px] w-full resize-y rounded-control border border-border bg-surface px-3 py-2.5 text-13 text-text',
          'placeholder:text-muted transition-colors duration-micro ease-kop',
          'focus-visible:outline-none focus-visible:border-blue focus-visible:ring-2 focus-visible:ring-blue/20',
          'aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:border-danger aria-[invalid=true]:focus-visible:ring-danger/20',
          'disabled:cursor-not-allowed disabled:bg-background disabled:text-muted read-only:bg-background',
          className,
        )}
        {...rest}
      />
      {error ? (
        <FieldMessage id={ids.errorId} error>
          {error}
        </FieldMessage>
      ) : (
        <FieldMessage id={ids.hintId}>{hint}</FieldMessage>
      )}
    </div>
  )
})
