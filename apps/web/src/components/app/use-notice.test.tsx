import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Toaster } from '@/components/ui/sonner'
import { useNotice } from './use-notice'

afterEach(cleanup)

it.each([
  ['success', false, '4s'],
  ['success', true, '8s'],
  ['error', false, '8s'],
  ['error', true, '8s'],
] as const)(
  'times a %s notice with action=%s',
  async (type, withAction, duration) => {
    const onClick = vi.fn()
    function Example() {
      const notify = useNotice()
      return (
        <button
          onClick={() =>
            notify({
              type,
              title: 'Update result',
              action: withAction
                ? { label: 'View record', onClick }
                : undefined,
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
    expect(
      screen.getByRole('button', { name: 'Dismiss notification' })
        .firstElementChild,
    ).toHaveStyle({ animationDuration: duration })
    if (withAction) {
      await user.click(screen.getByRole('button', { name: 'View record' }))
      expect(onClick).toHaveBeenCalledOnce()
    } else {
      expect(screen.queryByRole('button', { name: 'View record' })).toBeNull()
    }
  },
)
