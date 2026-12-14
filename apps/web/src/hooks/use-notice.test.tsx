import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { useNotice } from './use-notice'

afterEach(cleanup)

it.each([
  ['success', false],
  ['success', true],
  ['error', false],
  ['error', true],
] as const)('shows a %s notice with action=%s', async (type, withAction) => {
  const onClick = vi.fn()
  function Example() {
    const notify = useNotice()
    return (
      <button
        onClick={() =>
          notify({
            type,
            title: 'Update result',
            action: withAction ? { label: 'View record', onClick } : undefined,
          })
        }
      >
        Show notice
      </button>
    )
  }
  const user = userEvent.setup()
  render(
    <>
      <Toaster />
      <Example />
    </>,
  )
  await user.click(screen.getByRole('button', { name: 'Show notice' }))
  expect(await screen.findByText('Update result')).toBeVisible()
  if (withAction) {
    await user.click(screen.getByRole('button', { name: 'View record' }))
    expect(onClick).toHaveBeenCalledOnce()
  } else {
    expect(screen.queryByRole('button', { name: 'View record' })).toBeNull()
  }
})

it('keeps a replacement visible after the previous notice finishes closing', async () => {
  vi.useFakeTimers()
  function Example() {
    const notify = useNotice()
    return (
      <>
        <Toaster />
        {['First result', 'Second result'].map((title) => (
          <button
            key={title}
            onClick={() => notify({ type: 'success', title })}
          >
            Show {title}
          </button>
        ))}
      </>
    )
  }

  try {
    render(<Example />)
    fireEvent.click(screen.getByRole('button', { name: 'Show First result' }))
    await act(() => vi.advanceTimersByTimeAsync(50))
    fireEvent.click(
      screen.getByRole('button', { name: 'Dismiss notification' }),
    )
    await act(() => vi.advanceTimersByTimeAsync(50))
    fireEvent.click(screen.getByRole('button', { name: 'Show Second result' }))
    await act(() => vi.advanceTimersByTimeAsync(300))
    expect(screen.queryByText('First result')).not.toBeInTheDocument()
    expect(screen.getByText('Second result')).toBeVisible()
  } finally {
    cleanup()
    vi.useRealTimers()
  }
})

it('ignores a late result after its owner unmounts', async () => {
  vi.useFakeTimers()
  function Example() {
    const notify = useNotice()
    return (
      <button
        onClick={() => setTimeout(() => notify({ type: 'success', title: 'Saved' }), 10)}
      >
        Save
      </button>
    )
  }

  try {
    const { rerender } = render(
      <>
        <Toaster />
        <Example />
      </>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    rerender(<Toaster />)
    await act(() => vi.advanceTimersByTimeAsync(100))
    expect(screen.queryByText('Saved')).not.toBeInTheDocument()
  } finally {
    cleanup()
    vi.useRealTimers()
  }
})
