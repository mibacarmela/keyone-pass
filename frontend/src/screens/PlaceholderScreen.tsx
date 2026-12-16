import type { LucideIcon } from 'lucide-react'
import { Clock3, Share2, MonitorSmartphone, Settings } from 'lucide-react'
import { Card, EmptyState } from '../components/ui'
import type { AppRoute } from '../types'

type PlaceholderKind = 'shared' | 'devices' | 'settings'

export interface PlaceholderScreenProps {
  route: Extract<AppRoute, 'shared' | 'devices' | 'settings'>
}

const COPY: Record<
  PlaceholderKind,
  {
    eyebrow: string
    title: string
    description: string
    icon: LucideIcon
    phase: string
    detail: string
  }
> = {
  shared: {
    eyebrow: 'Shared vaults',
    title: 'Shared vaults are not available yet',
    description:
      'KeyOne Pass Phase 1 focuses on your personal local vault. Secure sharing is planned for a later phase and is not enabled in this build.',
    icon: Share2,
    phase: 'Planned for Phase 4',
    detail:
      'When sharing ships, it will include explicit access controls and clear recipient management. For now, credentials you create stay in your personal vault only.',
  },
  devices: {
    eyebrow: 'Devices',
    title: 'Device management is coming later',
    description:
      'This Phase 1 build runs as a local desktop vault on this device. Multi-device sync and trusted-device management are planned for a later phase.',
    icon: MonitorSmartphone,
    phase: 'Planned for Phase 3',
    detail:
      'No devices are connected and no sync is running. Your vault data remains on this machine until a future release adds secure device pairing.',
  },
  settings: {
    eyebrow: 'Settings',
    title: 'Settings will be expanded in a future phase',
    description:
      'Essential security actions like locking your vault are available today. A full settings experience is planned for a later phase.',
    icon: Settings,
    phase: 'Planned for Phase 3',
    detail:
      'Advanced preferences, backup options, and device controls are not part of Phase 1. Nothing is hidden or silently enabled.',
  },
}

export function PlaceholderScreen({ route }: PlaceholderScreenProps) {
  const copy = COPY[route]

  return (
    <div className="space-y-5">
      <div>
        <p className="text-12 font-ui uppercase tracking-label text-muted-strong">{copy.eyebrow}</p>
        <h1 className="mt-1 text-28 font-semibold text-text">{copy.title}</h1>
        <p className="mt-2 max-w-[60ch] text-13 text-muted-strong">{copy.description}</p>
      </div>

      <Card padding="md">
        <EmptyState
          icon={copy.icon}
          title={copy.phase}
          description={copy.detail}
        >
          <div className="mt-5 inline-flex items-center gap-2 rounded-pill border border-border bg-background px-3 py-1.5 text-12 text-muted-strong">
            <Clock3 size={14} aria-hidden="true" />
            <span>Not enabled in Phase 1</span>
          </div>
        </EmptyState>
      </Card>
    </div>
  )
}
