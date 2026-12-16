import { forwardRef } from 'react'
import type { SelectHTMLAttributes } from 'react'
import { ChevronDown } from 'lucide-react'
import clsx from 'clsx'
import { FieldLabel, FieldMessage, describedBy, useFieldIds } from './Field'
import type { ClassNameProps } from './types'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement>, ClassNameProps {
  label?: string
  hint?: string
  error?: string
  /** Convenience alternative to passing <option> children. */
  options?: SelectOption[]
  wrapperClassName?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    label,
    hint,
    error,
    options,
    children,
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
        <select
          ref={ref}
          id={ids.id}
          required={required}
          aria-invalid={ariaInvalid ?? Boolean(error)}
          aria-describedby={describedBy(ids, hint, error)}
          className={clsx(
            'h-10 w-full appearance-none rounded-control border border-border bg-surface pl-3 pr-9 text-13 text-text',
            'transition-colors duration-micro ease-kop',
            'focus-visible:outline-none focus-visible:border-blue focus-visible:ring-2 focus-visible:ring-blue/20',
            'aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:border-danger aria-[invalid=true]:focus-visible:ring-danger/20',
            'disabled:cursor-not-allowed disabled:bg-background disabled:text-muted',
            className,
          )}
          {...rest}
        >
          {options
            ? options.map((option) => (
                <option key={option.value} value={option.value} disabled={option.disabled}>
                  {option.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown
          size={15}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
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
