import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { bindings } = vi.hoisted(() => ({
  bindings: {
    Status: vi.fn(),
    Initialize: vi.fn(),
    Unlock: vi.fn(),
    Refresh: vi.fn(),
    Lock: vi.fn(),
    Dashboard: vi.fn(),
    SecurityReport: vi.fn(),
    ListCredentials: vi.fn(),
  },
}))

vi.mock('../wailsjs/go/main/App', () => bindings)
vi.mock('../wailsjs/runtime/runtime', () => ({
  EventsOn: vi.fn(() => () => {}),
}))

import App from './App'

describe('App vault creation binding', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    bindings.Status.mockResolvedValue({ initialized: false, unlocked: false })
    bindings.Initialize.mockResolvedValue(undefined)
    bindings.Refresh.mockResolvedValue(undefined)
  })

  it('sends the entered master password to Initialize', async () => {
    render(<App />)

    const password = 'Haifa33x!@#'
    fireEvent.change(await screen.findByLabelText(/^Master password/), { target: { value: password } })
    fireEvent.change(screen.getByLabelText(/^Confirm master password/), { target: { value: password } })
    await userEvent.click(screen.getByRole('button', { name: /create vault/i }))

    await waitFor(() => expect(bindings.Initialize).toHaveBeenCalledWith({ masterPassword: password }))
  })

  it('sends the entered master password to Unlock', async () => {
    bindings.Status.mockResolvedValue({ initialized: true, unlocked: false })
    render(<App />)

    const password = 'Haifa33x!@#'
    fireEvent.change(await screen.findByLabelText(/^Master password/), { target: { value: password } })
    await userEvent.click(screen.getByRole('button', { name: /^Unlock$/i }))

    await waitFor(() => expect(bindings.Unlock).toHaveBeenCalledWith({ masterPassword: password }))
  })

  it('shows the unlocked shell when security findings come back null', async () => {
    bindings.Status
      .mockResolvedValueOnce({ initialized: true, unlocked: false })
      .mockResolvedValue({ initialized: true, unlocked: true })
    bindings.Unlock.mockResolvedValue(undefined)
    bindings.Dashboard.mockResolvedValue({
      totalCredentials: 0,
      favorites: 0,
      weakCount: 0,
      reusedCount: 0,
      recent: [],
      categoryCounts: {},
      vaultCreatedAt: '',
      shortcut: '',
    })
    bindings.SecurityReport.mockResolvedValue({ weak: null, reused: null, duplicates: null, total: 0, strong: 0 })
    bindings.ListCredentials.mockResolvedValue([])

    render(<App />)
    fireEvent.change(await screen.findByLabelText(/^Master password/), {
      target: { value: 'Haifa33x!@#' },
    })
    await userEvent.click(screen.getByRole('button', { name: /^Unlock$/i }))

    expect(await screen.findByRole('navigation', { name: /vault navigation/i })).toBeInTheDocument()
  })
})
