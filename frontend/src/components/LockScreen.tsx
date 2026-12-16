import { useState } from 'react'
import type { FormEvent } from 'react'
import { Eye, EyeOff, KeyRound, Lock, Shield, ShieldCheck } from 'lucide-react'
import { Button, Card, Input } from './ui'
import { ResetMasterPasswordWithRecovery } from '../../wailsjs/go/main/App'

export type LockScreenMode = 'create' | 'unlock'

export interface LockScreenProps {
  /** Whether the user is creating a new vault or unlocking an existing one. */
  mode: LockScreenMode
  /** Called after the user submits a valid master password. */
  onSuccess: (masterPassword: string) => void | Promise<void>
  /** Optional message shown above the form (e.g. after an automatic lock). */
  notice?: string
}

function characterCount(value: string): number {
  // Count Unicode characters, not UTF-16 code units or encoded bytes.
  return Array.from(value).length
}

function validatePassword(password: string): string | null {
  if (!password) return 'Master password is required.'
  const count = characterCount(password)
  if (count < 10) return 'Use at least 10 characters for your master password.'
  if (count > 256) return 'Use at most 256 characters for your master password.'
  return null
}

export function LockScreen({ mode, onSuccess, notice }: LockScreenProps) {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({})
  const [localBusy, setLocalBusy] = useState(false)
  const [recoveryMode, setRecoveryMode] = useState(false)
  const [recoveryCode, setRecoveryCode] = useState('')
  const [newMaster, setNewMaster] = useState('')
  const [newMaster2, setNewMaster2] = useState('')
  const [recoveryMsg, setRecoveryMsg] = useState<string | null>(null)
  const busy = localBusy

  const isCreate = mode === 'create'

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return

    const nextErrors: { password?: string; confirm?: string } = {}
    const passwordError = validatePassword(password)
    if (passwordError) nextErrors.password = passwordError

    if (isCreate) {
      if (!confirmPassword) {
        nextErrors.confirm = 'Please confirm your master password.'
      } else if (password !== confirmPassword) {
        nextErrors.confirm = 'Passwords do not match.'
      }
    }

    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setError(null)
    setLocalBusy(true)
    try {
      await onSuccess(password)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to complete the request.'
      setError(message)
    } finally {
      setLocalBusy(false)
      setPassword('')
      setConfirmPassword('')
    }
  }

  const handleRecovery = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    setError(null)
    setRecoveryMsg(null)
    if (!recoveryCode.trim()) { setError('Recovery key is required.'); return }
    const pwErr = validatePassword(newMaster)
    if (pwErr) { setError(pwErr); return }
    if (newMaster !== newMaster2) { setError('Passwords do not match.'); return }
    setLocalBusy(true)
    try {
      await ResetMasterPasswordWithRecovery(recoveryCode.trim(), newMaster)
      setRecoveryMsg('Master password reset. Vault unlocked.')
      setRecoveryCode(''); setNewMaster(''); setNewMaster2('')
      setRecoveryMode(false)
      await onSuccess(newMaster)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Recovery failed.')
    } finally {
      setLocalBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-text">
      <div className="w-full max-w-[440px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-panel bg-navy text-white">
            <Shield size={22} aria-hidden="true" />
          </div>
          <p className="mt-4 text-14 font-semibold tracking-heading text-text">KeyOne Pass</p>
          <p className="mt-1 text-12 text-muted-strong">Local-first password manager</p>
        </div>

        <Card padding="lg">
          <div className="mb-6">
            <div className="flex items-center gap-2 text-muted-strong">
              {isCreate ? <ShieldCheck size={16} aria-hidden="true" /> : <Lock size={16} aria-hidden="true" />}
              <p className="text-12 font-ui uppercase tracking-label">{isCreate ? 'Create vault' : 'Unlock vault'}</p>
            </div>
            <h1 className="mt-2 text-20 font-semibold text-text">
              {isCreate ? 'Set a master password' : 'Welcome back'}
            </h1>
            <p className="mt-2 text-13 leading-normal text-muted-strong">
              {isCreate
                ? 'This password protects your local vault. It cannot be recovered, so store it somewhere safe.'
                : 'Enter your master password to unlock your vault on this device.'}
            </p>
          </div>

          {notice ? (
            <div className="mb-4 rounded-control border border-border bg-background px-3 py-2.5 text-12 text-muted-strong">
              {notice}
            </div>
          ) : null}

          {error ? (
            <div
              className="mb-4 rounded-control border border-danger/20 bg-danger/5 px-3 py-2.5 text-12 text-danger-text"
              role="alert"
            >
              {error}
            </div>
          ) : null}

          {recoveryMsg ? (
            <div className="mb-4 rounded-control border border-success/20 bg-success/5 px-3 py-2.5 text-12 text-success-text">{recoveryMsg}</div>
          ) : null}

          {!recoveryMode ? (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <Input
              label="Master password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }))
              }}
              autoComplete={isCreate ? 'new-password' : 'current-password'}
              required
              disabled={busy}
              error={fieldErrors.password}
              trailingAdornment={
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-control text-muted-strong transition-colors duration-micro ease-kop hover:bg-text/5 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/20"
                  aria-label={showPassword ? 'Hide master password' : 'Show master password'}
                  aria-pressed={showPassword}
                  disabled={busy}
                >
                  {showPassword ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                </button>
              }
            />

            {isCreate ? (
              <Input
                label="Confirm master password"
                type={showConfirm ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value)
                  if (fieldErrors.confirm) setFieldErrors((prev) => ({ ...prev, confirm: undefined }))
                }}
                autoComplete="new-password"
                required
                disabled={busy}
                error={fieldErrors.confirm}
                trailingAdornment={
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-control text-muted-strong transition-colors duration-micro ease-kop hover:bg-text/5 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue/20"
                    aria-label={showConfirm ? 'Hide confirmation password' : 'Show confirmation password'}
                    aria-pressed={showConfirm}
                    disabled={busy}
                  >
                    {showConfirm ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  </button>
                }
              />
            ) : null}

            <Button type="submit" fullWidth loading={busy} disabled={busy}>
              {isCreate ? 'Create vault' : 'Unlock'}
            </Button>
            {!isCreate ? (
              <button type="button" className="w-full text-center text-12 text-blue hover:underline" onClick={() => { setRecoveryMode(true); setError(null) }}>
                Forgot master password?
              </button>
            ) : null}
          </form>
          ) : (
          <form className="space-y-4" onSubmit={handleRecovery} noValidate>
            <div className="rounded-control border border-warning/20 bg-warning/5 px-3 py-2.5 text-12 text-warning-text">
              Recovery uses your Recovery Key. If you don't have it, the vault cannot be safely recovered.
            </div>
            <Input label="Recovery key" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} placeholder="XXXX-XXXX-..." required disabled={busy} />
            <Input label="New master password" type="password" value={newMaster} onChange={(e) => setNewMaster(e.target.value)} required disabled={busy} autoComplete="new-password" />
            <Input label="Confirm new master password" type="password" value={newMaster2} onChange={(e) => setNewMaster2(e.target.value)} required disabled={busy} autoComplete="new-password" />
            <Button type="submit" fullWidth loading={busy} disabled={busy}>Reset & unlock</Button>
            <button type="button" className="w-full text-center text-12 text-muted-strong hover:underline" onClick={() => { setRecoveryMode(false); setError(null) }}>Back to unlock</button>
          </form>
          )}

          <p className="mt-5 text-11 leading-normal text-muted-strong">
            {isCreate
              ? 'Your master password is never stored or logged. Only you can unlock this vault.'
              : 'Unlock is verified locally. Your master password is never logged.'}
          </p>
        </Card>
      </div>
    </div>
  )
}

