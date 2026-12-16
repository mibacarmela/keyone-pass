import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { LockScreen } from './LockScreen'

function fillMasterPassword(password: string) {
  fireEvent.change(screen.getByLabelText(/^Master password/), { target: { value: password } })
  fireEvent.change(screen.getByLabelText(/^Confirm master password/), { target: { value: password } })
}

describe('LockScreen master password validation', () => {
  it('rejects fewer than 10 Unicode characters even when encoded length is longer', async () => {
    const onSuccess = vi.fn()
    render(<LockScreen mode="create" onSuccess={onSuccess} />)

    fillMasterPassword('😀'.repeat(9))
    await userEvent.click(screen.getByRole('button', { name: /create vault/i }))

    expect(onSuccess).not.toHaveBeenCalled()
    expect(await screen.findByText(/at least 10 characters/i)).toBeInTheDocument()
  })

  it('rejects a password with more than 256 Unicode characters', async () => {
    const onSuccess = vi.fn()
    render(<LockScreen mode="create" onSuccess={onSuccess} />)

    fillMasterPassword('😀'.repeat(257))
    await userEvent.click(screen.getByRole('button', { name: /create vault/i }))

    expect(onSuccess).not.toHaveBeenCalled()
    expect(await screen.findByText(/at most 256 characters/i)).toBeInTheDocument()
  })

  it('accepts a multibyte password within 256 characters', async () => {
    const onSuccess = vi.fn().mockResolvedValue(undefined)
    render(<LockScreen mode="create" onSuccess={onSuccess} />)

    const password = '😀'.repeat(200)
    fillMasterPassword(password)
    await userEvent.click(screen.getByRole('button', { name: /create vault/i }))

    await waitFor(() => expect(onSuccess).toHaveBeenCalledWith(password))
  })
})
