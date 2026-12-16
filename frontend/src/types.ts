export interface CredentialView {
  id: string
  title: string
  websiteUrl: string
  username: string
  password: string
  notes: string
  category: string
  tags: string[]
  favorite: boolean
  iconUrl: string
  createdAt: string
  modifiedAt: string
  lastAccessed: string
  accessCount: number
  passwordScore: number
}

export interface DashboardData {
  totalCredentials: number
  sharedCredentials: number
  favorites: number
  recent: CredentialView[]
  categoryCounts: Record<string, number>
  weakCount: number
  reusedCount: number
  vaultCreatedAt: string
  shortcut: string
}

export interface FindingItem {
  id: string
  title: string
}

export interface SecurityReport {
  weak: FindingItem[]
  reused: FindingItem[]
  duplicates: FindingItem[]
  total: number
  strong: number
}

export interface CredentialSummary {
  id: string
  title: string
  websiteUrl: string
  username: string
  category: string
  tags: string[]
  favorite: boolean
  iconUrl: string
  lastAccessed: string
  accessCount: number
  passwordScore: number
}

export interface QuickAccessData {
  favorites: CredentialSummary[]
  recent: CredentialSummary[]
  all: CredentialSummary[]
  shortcut: string
  locked: boolean
}

export interface Preferences {
  autoLockMinutes: number
  clipboardClearSeconds: number
  quickAccessShortcut: string
  compactMode: boolean
  lockOnSessionLock: boolean
}

export type AppRoute = 'overview' | 'vault' | 'shared' | 'favorites' | 'recent' | 'security' | 'files' | 'settings'

export interface SecureFileView {
  id: string
  name: string
  sizeBytes: number
  createdAt: string
  expiresAt: string
  expired: boolean
  storagePath: string
}
