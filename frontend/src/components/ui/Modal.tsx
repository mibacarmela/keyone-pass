import { useEffect, useId, useRef } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import clsx from 'clsx'
import { Button } from './Button'
import { IconButton } from './IconButton'
import type { ButtonVariant, ClassNameProps } from './types'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ')

export interface ModalProps extends ClassNameProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children?: ReactNode
  /** Replaces the default Cancel/Confirm footer. */
  footer?: ReactNode
  onConfirm?: () => void
  confirmLabel?: string
  cancelLabel?: string
  closeLabel?: string
  confirmVariant?: ButtonVariant
  confirmDisabled?: boolean
  size?: 'sm' | 'md' | 'lg'
  closeOnEscape?: boolean
  closeOnOverlayClick?: boolean
}

const sizeClasses = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
} as const

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  onConfirm,
  confirmLabel = 'Save',
  cancelLabel = 'Cancel',
  closeLabel = 'Close',
  confirmVariant = 'primary',
  confirmDisabled = false,
  size = 'md',
  closeOnEscape = true,
  closeOnOverlayClick = true,
  className,
}: ModalProps) {
  const titleId = useId()
  const descriptionId = useId()
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  const onConfirmRef = useRef(onConfirm)

  useEffect(() => {
    onCloseRef.current = onClose
    onConfirmRef.current = onConfirm
  })

  useEffect(() => {
    if (!open) return

    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const getFocusable = () =>
      Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? []).filter(
        (element) => element.getAttribute('aria-hidden') !== 'true' && !element.hidden,
      )

    ;(getFocusable()[0] ?? dialogRef.current)?.focus()

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && closeOnEscape) {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
        return
      }

      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && onConfirmRef.current) {
        event.preventDefault()
        onConfirmRef.current()
        return
      }

      if (event.key === 'Enter' && event.target === dialogRef.current && onConfirmRef.current) {
        event.preventDefault()
        onConfirmRef.current()
        return
      }

      if (event.key !== 'Tab') return

      const focusable = getFocusable()
      if (focusable.length === 0) {
        event.preventDefault()
        dialogRef.current?.focus()
        return
      }

      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      const active = document.activeElement

      if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && (active === last || !dialogRef.current?.contains(active))) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown, true)

    return () => {
      document.removeEventListener('keydown', handleKeyDown, true)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.()
    }
  }, [open, closeOnEscape])

  if (!open || typeof document === 'undefined') return null

  const handleDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Keep Enter on the dialog surface from submitting any nested form implicitly.
    if (event.key === 'Enter' && event.target === event.currentTarget) event.preventDefault()
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-navy/40 motion-safe:animate-kop-fade-in"
        aria-hidden="true"
        onMouseDown={closeOnOverlayClick ? onClose : undefined}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={handleDialogKeyDown}
        className={clsx(
          'relative flex max-h-[calc(100vh-2rem)] w-full flex-col overflow-hidden rounded-panel',
          'border border-border bg-surface shadow-flyout outline-none motion-safe:animate-kop-dialog-in',
          sizeClasses[size],
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 px-6 pb-4 pt-5">
          <div className="min-w-0">
            <h2 id={titleId} className="text-16 font-semibold text-text">{title}</h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-13 text-muted-strong">{description}</p>
            ) : null}
          </div>
          <IconButton label="Close dialog" icon={X} size="sm" onClick={onClose} />
        </div>

        {children ? <div className="min-h-0 overflow-y-auto px-6 pb-5 text-13 text-text">{children}</div> : null}

        <div className="flex items-center justify-end gap-2 border-t border-border/70 bg-background/60 px-6 py-4">
          {footer ?? (
            <>
              {onConfirm ? (
                <Button variant="secondary" onClick={onClose}>
                  {cancelLabel}
                </Button>
              ) : null}
              <Button
                variant={onConfirm ? confirmVariant : 'primary'}
                disabled={confirmDisabled}
                onClick={() => {
                  if (onConfirm) onConfirm()
                  else onClose()
                }}
              >
                {onConfirm ? confirmLabel : closeLabel}
              </Button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
