import { render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '../components/ui'

const { bindings } = vi.hoisted(() => ({
  bindings: {
    ListCredentials: vi.fn(),
    CreateCredential: vi.fn(),
    UpdateCredential: vi.fn(),
    DeleteCredential: vi.fn(),
    ToggleFavorite: vi.fn(),
    GeneratePassword: vi.fn(),
    PasswordScore: vi.fn(),
  },
}))

vi.mock('../../wailsjs/go/main/App', () => bindings)

import { MyVaultScreen } from './MyVaultScreen'

const item = {
  id: '1',
  title: 'GitHub',
  websiteUrl: 'https://github.com',
  username: 'dev@example.com',
  password: '',
  notes: '',
  category: 'Work',
  tags: [],
  favorite: false,
  createdAt: '2026-01-01T00:00:00Z',
  modifiedAt: '2026-01-01T00:00:00Z',
  lastAccessed: '',
  accessCount: 0,
  passwordScore: 80,
}

function Parent() {
  const [state, setState] = useState({ vaultCount: 0 })
  return (
    <div>
      <span data-testid="vault-count">{state.vaultCount}</span>
      <MyVaultScreen searchQuery="" onCountChange={(count) => setState({ vaultCount: count })} />
    </div>
  )
}

describe('MyVaultScreen count changes', () => {
  it('loads credentials only once when the parent creates a new callback each render', async () => {
    bindings.ListCredentials.mockResolvedValue([item])

    render(
      <ToastProvider>
        <Parent />
      </ToastProvider>,
    )

    await waitFor(() => expect(screen.getByTestId('vault-count')).toHaveTextContent('1'))
    expect(bindings.ListCredentials).toHaveBeenCalledTimes(1)
  })
})
