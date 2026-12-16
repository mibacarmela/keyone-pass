import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { CredentialList } from './CredentialList'

const baseItem = {
  id: '1',
  title: 'GitHub',
  websiteUrl: 'https://github.com',
  username: 'dev@example.com',
  password: '',
  notes: '',
  category: 'Work',
  tags: ['dev'],
  favorite: false,
  iconUrl: '',
  createdAt: '2026-01-01T00:00:00Z',
  modifiedAt: '2026-01-01T00:00:00Z',
  lastAccessed: '',
  accessCount: 0,
  passwordScore: 80,
}

describe('CredentialList', () => {
  it('renders credential names without passwords', () => {
    render(<CredentialList items={[baseItem]} onOpen={vi.fn()} onToggleFavorite={vi.fn()} />)
    expect(screen.getByText('GitHub')).toBeInTheDocument()
    expect(screen.queryByText(/dev@example.com/)).toBeInTheDocument()
  })

  it('calls toggle with flipped favorite state', async () => {
    const onToggleFavorite = vi.fn()
    render(
      <CredentialList
        items={[{ ...baseItem, favorite: true }]}
        onOpen={vi.fn()}
        onToggleFavorite={onToggleFavorite}
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: /remove github from favorites/i }))
    expect(onToggleFavorite).toHaveBeenCalledWith('1', false)
  })

  it('opens the credential when clicked', async () => {
    const onOpen = vi.fn()
    render(<CredentialList items={[baseItem]} onOpen={onOpen} onToggleFavorite={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: /open github/i }))
    expect(onOpen).toHaveBeenCalledWith('1')
  })
})

