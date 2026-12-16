import { forwardRef } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import clsx from 'clsx'
import { FieldLabel, FieldMessage, describedBy, useFieldIds } from './Field'
import type { ClassNameProps } from './types'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement>, ClassNameProps {
  label?: string
  hint?: string
  error?: string
  leadingIcon?: ReactNode
  trailingAdornment?: ReactNode
  /** Applies to the outer wrapper, not the input element. */
  wrapperClassName?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    label,
    hint,
    error,
    leadingIcon,
    trailingAdornment,
    wrapperClassName,
    className,
    id,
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
      <div className="relative">
        {leadingIcon ? (
          <span
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
            aria-hidden="true"
          >
            {leadingIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={ids.id}
          required={required}
          aria-invalid={ariaInvalid ?? Boolean(error)}
          aria-describedby={describedBy(ids, hint, error)}
          className={clsx(
            'h-10 w-full rounded-control border border-border bg-surface px-3 text-13 text-text',
            'placeholder:text-muted transition-colors duration-micro ease-kop',
            'focus-visible:outline-none focus-visible:border-blue focus-visible:ring-2 focus-visible:ring-blue/20',
            'aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:border-danger aria-[invalid=true]:focus-visible:ring-danger/20',
            'disabled:cursor-not-allowed disabled:bg-background disabled:text-muted read-only:bg-background',
            leadingIcon && 'pl-9',
            trailingAdornment && 'pr-10',
            className,
          )}
          {...rest}
        />
        {trailingAdornment ? (
          <span className="absolute right-2 top-1/2 -translate-y-1/2">{trailingAdornment}</span>
        ) : null}
      </div>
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
