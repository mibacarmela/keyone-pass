import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from './Button'

describe('Button', () => {
  it('calls onClick when activated by keyboard', async () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Save changes</Button>)

    await userEvent.tab()
    await userEvent.keyboard('{Enter}')

    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('does not fire a click while loading', async () => {
    const onClick = vi.fn()
    render(<Button loading onClick={onClick}>Saving</Button>)

    await userEvent.click(screen.getByRole('button', { name: /saving/i }))

    expect(onClick).not.toHaveBeenCalled()
  })
})
