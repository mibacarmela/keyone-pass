import { useRef } from 'react'
import type { KeyboardEvent } from 'react'
import clsx from 'clsx'
import type { ClassNameProps, ComponentSize, SegmentedOption } from './types'

export interface SegmentedControlProps<T extends string = string> extends ClassNameProps {
  /** Accessible name for the group. */
  label: string
  options: SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  size?: ComponentSize
  fullWidth?: boolean
}

export function SegmentedControl<T extends string = string>({
  label,
  options,
  value,
  onChange,
  size = 'md',
  fullWidth = false,
  className,
}: SegmentedControlProps<T>) {
  const buttons = useRef<Array<HTMLButtonElement | null>>([])

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled = options.map((option, i) => ({ option, i })).filter(({ option }) => !option.disabled)
    if (enabled.length === 0) return

    const current = enabled.findIndex(({ i }) => i === index)
    let nextIndex: number | undefined

    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = enabled[(current + 1) % enabled.length].i
        break
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex = enabled[(current - 1 + enabled.length) % enabled.length].i
        break
      case 'Home':
        nextIndex = enabled[0].i
        break
      case 'End':
        nextIndex = enabled[enabled.length - 1].i
        break
      default:
        return
    }

    event.preventDefault()
    buttons.current[nextIndex]?.focus()
    onChange(options[nextIndex].value)
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={clsx(
        'inline-flex rounded-panel bg-text/5 p-1',
        fullWidth && 'flex w-full',
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value
        const Icon = option.icon

        return (
          <button
            key={option.value}
            ref={(element) => {
              buttons.current[index] = element
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={clsx(
              'inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-control border font-ui',
              'transition-colors duration-micro ease-kop',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/20',
              'disabled:cursor-not-allowed disabled:opacity-40',
              size === 'sm' ? 'h-7 px-2 text-11' : 'h-8 px-3 text-12',
              selected
                ? 'border-border bg-surface text-text'
                : 'border-transparent text-muted-strong hover:text-text',
            )}
          >
            {Icon ? <Icon size={size === 'sm' ? 13 : 14} aria-hidden="true" /> : null}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
