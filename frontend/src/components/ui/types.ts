import type { LucideIcon } from 'lucide-react'

/** Shared vocabulary for the KeyOne Pass design system. */
export type ComponentSize = 'sm' | 'md'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

export type StatusTone = 'neutral' | 'blue' | 'success' | 'warning' | 'danger'

export type ToastTone = 'success' | 'error' | 'warning' | 'info'

export interface ClassNameProps {
  className?: string
}

export type IconComponent = LucideIcon

export interface SegmentedOption<T extends string = string> {
  value: T
  label: string
  disabled?: boolean
  icon?: IconComponent
}
