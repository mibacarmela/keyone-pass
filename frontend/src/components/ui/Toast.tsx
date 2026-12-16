import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import clsx from 'clsx'
import { IconButton } from './IconButton'
import type { ClassNameProps, IconComponent, ToastTone } from './types'

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface ToastOptions {
  description?: string
  /** Milliseconds before dismissal; 0 keeps the toast until dismissed. */
  duration?: number
  action?: ToastAction
}

export interface ToastItem extends ToastOptions {
  id: string
  tone: ToastTone
  title: string
}

export interface ToastProps extends ClassNameProps, ToastOptions {
  tone: ToastTone
  title: string
  onDismiss?: () => void
}

const toneIcons: Record<ToastTone, IconComponent> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: TriangleAlert,
  info: Info,
}

const toneClasses: Record<ToastTone, string> = {
  success: 'text-success-text',
  error: 'text-danger-text',
  warning: 'text-warning-text',
  info: 'text-blue',
}

export function Toast({ tone, title, description, action, onDismiss, className }: ToastProps) {
  const Icon = toneIcons[tone]

  return (
    <div
      role={tone === 'error' || tone === 'warning' ? 'alert' : 'status'}
      className={clsx(
        'pointer-events-auto flex w-full items-start gap-3 rounded-panel border border-border',
        'bg-surface px-4 py-3 shadow-flyout motion-safe:animate-kop-toast-in',
        className,
      )}
    >
      <Icon size={17} className={clsx('mt-px shrink-0', toneClasses[tone])} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-13 font-ui text-text">{title}</p>
        {description ? <p className="mt-0.5 text-12 text-muted-strong">{description}</p> : null}
        {action ? (
          <button
            type="button"
            onClick={action.onClick}
            className="mt-2 rounded-control text-12 font-ui text-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/20"
          >
            {action.label}
          </button>
        ) : null}
      </div>
      {onDismiss ? <IconButton label="Dismiss notification" icon={X} size="sm" onClick={onDismiss} /> : null}
    </div>
  )
}

export interface ToastViewportProps extends ClassNameProps {
  toasts: ToastItem[]
  onDismiss: (id: string) => void
}

export function ToastViewport({ toasts, onDismiss, className }: ToastViewportProps) {
  if (toasts.length === 0) return null

  return (
    <div
      aria-label="Notifications"
      className={clsx(
        'pointer-events-none fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2',
        className,
      )}
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          tone={toast.tone}
          title={toast.title}
          description={toast.description}
          action={toast.action}
          onDismiss={() => onDismiss(toast.id)}
        />
      ))}
    </div>
  )
}

export interface ToastContextValue {
  show: (tone: ToastTone, title: string, options?: ToastOptions) => string
  success: (title: string, options?: ToastOptions) => string
  error: (title: string, options?: ToastOptions) => string
  warning: (title: string, options?: ToastOptions) => string
  info: (title: string, options?: ToastOptions) => string
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside <ToastProvider>')
  return context
}

export interface ToastProviderProps {
  children: ReactNode
  /** Maximum number of simultaneously visible toasts. */
  max?: number
  defaultDuration?: number
}

export function ToastProvider({ children, max = 4, defaultDuration = 5000 }: ToastProviderProps) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toastsRef = useRef<ToastItem[]>([])
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const commit = useCallback((next: ToastItem[]) => {
    toastsRef.current = next
    setToasts(next)
  }, [])

  const dismiss = useCallback(
    (id: string) => {
      commit(toastsRef.current.filter((toast) => toast.id !== id))
      const timer = timers.current.get(id)
      if (timer) clearTimeout(timer)
      timers.current.delete(id)
    },
    [commit],
  )

  const show = useCallback(
    (tone: ToastTone, title: string, options?: ToastOptions) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const item: ToastItem = { id, tone, title, ...options }
      const next = [...toastsRef.current, item]
      const overflow = next.slice(0, Math.max(0, next.length - max))

      overflow.forEach((toast) => {
        const timer = timers.current.get(toast.id)
        if (timer) clearTimeout(timer)
        timers.current.delete(toast.id)
      })

      commit(next.slice(-max))

      const duration = options?.duration ?? defaultDuration
      if (duration > 0) {
        timers.current.set(id, setTimeout(() => dismiss(id), duration))
      }

      return id
    },
    [commit, defaultDuration, dismiss, max],
  )

  useEffect(
    () => () => {
      timers.current.forEach((timer) => clearTimeout(timer))
      timers.current.clear()
    },
    [],
  )

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      dismiss,
      success: (title, options) => show('success', title, options),
      error: (title, options) => show('error', title, options),
      warning: (title, options) => show('warning', title, options),
      info: (title, options) => show('info', title, options),
    }),
    [show, dismiss],
  )

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document === 'undefined'
        ? null
        : createPortal(<ToastViewport toasts={toasts} onDismiss={dismiss} />, document.body)}
    </ToastContext.Provider>
  )
}
