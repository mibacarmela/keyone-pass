import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Clock3,
  FileLock2,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Star,
  Users,
  Vault,
} from 'lucide-react'
import { EventsOn } from '../wailsjs/runtime/runtime'
import {
  Dashboard,
  Initialize,
  ListCredentials,
  Lock,
  Refresh,
  SecurityReport,
  Status,
  Unlock,
} from '../wailsjs/go/main/App'
import { AppShell } from './components/AppShell'
import { LockScreen } from './components/LockScreen'
import { ToastProvider, useToast } from './components/ui'
import { FavoritesScreen } from './screens/FavoritesScreen'
import { MyVaultScreen } from './screens/MyVaultScreen'
import { OverviewScreen } from './screens/OverviewScreen'
import { PlaceholderScreen } from './screens/PlaceholderScreen'
import { RecentScreen } from './screens/RecentScreen'
import { SecurityCenterScreen } from './screens/SecurityCenterScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { SecureFilesScreen } from './screens/SecureFilesScreen'
import { QuickAccessScreen } from './screens/QuickAccessScreen'
import type { AppRoute, DashboardData, SecurityReport as SecurityReportType } from './types'
import './App.css'

interface AppState {
  ready: boolean
  initialized: boolean
  unlocked: boolean
}

const navItems = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'vault', label: 'My Vault', icon: Vault },
  { id: 'files', label: 'Secure Files', icon: FileLock2 },
  { id: 'favorites', label: 'Favorites', icon: Star },
  { id: 'recent', label: 'Recently Used', icon: Clock3 },
  { id: 'security', label: 'Security Center', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const

function asArray<T>(value: T[] | null | undefined): T[] {
  return Array.isArray(value) ? value : []
}

function AppContent() {
  const toast = useToast()
  const [state, setState] = useState<AppState>({ ready: false, initialized: false, unlocked: false })
  const [route, setRoute] = useState<AppRoute>('overview')
  const [windowMode, setWindowMode] = useState<'main' | 'quick-access'>('main')
  const [search, setSearch] = useState('')
  const [dashboard, setDashboard] = useState<DashboardData | null>(null)
  const [report, setReport] = useState<SecurityReportType | null>(null)
  const [counts, setCounts] = useState<Record<AppRoute, number | undefined>>({
    overview: undefined, vault: undefined, shared: undefined, files: undefined, favorites: undefined,
    recent: undefined, security: undefined, settings: undefined,
  })
  const [createSignal, setCreateSignal] = useState(0)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const status = await Status()
      // Update lock state first so a detail-load failure cannot leave the app on the lock screen.
      setState({ ready: true, initialized: Boolean(status.initialized), unlocked: Boolean(status.unlocked) })
      setDashboard(null)
      setReport(null)
      if (!status.unlocked) return

      try {
        const [dash, security, all, favorites, recent] = await Promise.all([
          Dashboard(),
          SecurityReport(),
          ListCredentials({ query: '', category: '', favoritesOnly: false, recentOnly: false }),
          ListCredentials({ query: '', category: '', favoritesOnly: true, recentOnly: false }),
          ListCredentials({ query: '', category: '', favoritesOnly: false, recentOnly: true }),
        ])
        const weak = asArray(security?.weak)
        const reused = asArray(security?.reused)
        const nextDashboard = dash as DashboardData | null
        const nextReport: SecurityReportType | null = security
          ? {
              ...security,
              weak,
              reused,
              duplicates: asArray(security.duplicates),
            }
          : null
        setDashboard(nextDashboard)
        setReport(nextReport)
        setCounts({
          overview: undefined,
          vault: asArray(all).length,
          shared: 0,
          files: undefined,
          favorites: asArray(favorites).length,
          recent: asArray(recent).length,
          security: weak.length + reused.length,
          settings: undefined,
        })
      } catch (error) {
        toast.error('Could not load vault details', { description: String(error) })
      }
    } catch (error) {
      toast.error('Could not load the vault', { description: String(error) })
      setState((prev) => ({ ...prev, ready: true }))
    }
  }, [toast])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const offMode = EventsOn('window:mode', (mode: string) => {
      if (mode === 'quick-access') setWindowMode('quick-access')
      else setWindowMode('main')
      if (mode === 'quick-access') return
      void load()
    })
    const offLocked = EventsOn('vault:locked', () => {
      void load()
    })
    const offNav = EventsOn('navigate', (target: string) => {
      setWindowMode('main')
      if (target) setRoute(target as AppRoute)
    })
    return () => { offMode(); offLocked(); offNav() }
  }, [load])

  const handleCreate = useCallback(async (masterPassword: string) => {
    setBusy(true)
    try {
      await Initialize({ masterPassword })
      await Refresh()
      await load()
      toast.success('Vault created', { description: 'Your local encrypted vault is ready.' })
    } catch (error) {
      toast.error('Vault creation failed', { description: String(error) })
    } finally {
      setBusy(false)
    }
  }, [load, toast])

  const handleUnlock = useCallback(async (masterPassword: string) => {
    setBusy(true)
    try {
      await Unlock({ masterPassword })
      await load()
      toast.success('Vault unlocked')
    } catch {
      toast.error('Unlock failed', { description: 'Check your master password and try again.' })
    } finally {
      setBusy(false)
    }
  }, [load, toast])

  const handleLock = useCallback(async () => {
    try {
      await Lock()
      setDashboard(null)
      setReport(null)
      setState((prev) => ({ ...prev, unlocked: false }))
      setRoute('overview')
      toast.success('Vault locked')
    } catch (error) {
      toast.error('Lock failed', { description: String(error) })
    }
  }, [toast])

  const nav = useMemo(
    () => navItems.map((item) => ({ ...item, count: counts[item.id] })),
    [counts],
  )

  if (windowMode === 'quick-access') {
    return <QuickAccessScreen />
  }

  if (!state.ready) {
    return (
      <div className="flex h-screen items-center justify-center bg-background text-14 text-muted">
        Loading KeyOne Pass...
      </div>
    )
  }

  if (!state.initialized || !state.unlocked) {
    return (
      <LockScreen
        mode={state.initialized ? 'unlock' : 'create'}
        onSuccess={(masterPassword) => (state.initialized ? handleUnlock(masterPassword) : handleCreate(masterPassword))}
      />
    )
  }

  const renderScreen = () => {
    switch (route) {
      case 'overview':
        return <OverviewScreen onNavigate={setRoute} />
      case 'vault':
        return (
          <MyVaultScreen
            searchQuery={search}
            createSignal={createSignal}
            onCreateSignalConsumed={() => setCreateSignal(0)}
            onCountChange={(count) => setCounts((prev) => ({ ...prev, vault: count }))}
          />
        )
      case 'favorites':
        return <FavoritesScreen searchQuery={search} onCountChange={(count) => setCounts((prev) => ({ ...prev, favorites: count }))} />
      case 'recent':
        return <RecentScreen searchQuery={search} />
      case 'security':
        return <SecurityCenterScreen />
      case 'files':
        return <SecureFilesScreen />
      case 'settings':
        return <SettingsScreen />
      case 'shared':
        return <PlaceholderScreen route="shared" />
      default:
        return <OverviewScreen onNavigate={setRoute} />
    }
  }

  return (
    <AppShell
      activeView={route}
      onNavigate={setRoute}
      navItems={nav}
      searchValue={search}
      onSearchChange={setSearch}
      onAdd={() => {
        setRoute('vault')
        setCreateSignal((value) => value + 1)
      }}
      onLock={() => void handleLock()}
      userName="Local user"
      userEmail="vault unlocked"
      statusLabel="Vault unlocked"
      statusTone="success"
    >
      {renderScreen()}
    </AppShell>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  )
}
