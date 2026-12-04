import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { Toaster } from '@/components/ui/sonner'
import '@/index.css'
import { useNotice } from './use-notice'

afterEach(cleanup)

function Example({
  type,
  withAction = false,
}: {
  type: 'success' | 'error'
  withAction?: boolean
}) {
  const notify = useNotice()
  return (
    <div className="fixed inset-x-0 bottom-0">
      <button
        onClick={() =>
          notify({
            type,
            title: 'Update result',
            action: withAction
              ? { label: 'View record', onClick: () => {} }
              : undefined,
          })
        }
      >
        Show notice
      </button>
      <Toaster richColors />
    </div>
  )
}

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds))

it.each(['success', 'error'] as const)('uses the theme palette for %s', async (type) => {
  render(<Example type={type} />)
  await page.getByRole('button', { name: 'Show notice' }).click()
  const theme = getComputedStyle(document.documentElement)
  await expect.element(page.getByRole('listitem')).toHaveStyle({
    backgroundColor: theme.getPropertyValue('--popover').trim(),
    color: theme.getPropertyValue(type === 'success' ? '--success' : '--destructive').trim(),
    borderTopColor: theme.getPropertyValue('--border').trim(),
  })
})

it('updates an open notice when the theme changes', async () => {
  const { container } = render(<Example type="success" />)
  await page.getByRole('button', { name: 'Show notice' }).click()
  const notice = page.getByRole('listitem')
  await expect.element(notice).toBeVisible()
  container.style.setProperty('--popover', 'navy')
  container.style.setProperty('--success', 'white')
  await expect.element(notice).toHaveStyle({ backgroundColor: 'navy', color: 'white' })
  const scope = container.firstElementChild!
  scope.classList.add('dark')
  const darkTheme = getComputedStyle(scope)
  expect(darkTheme.getPropertyValue('--success').trim()).not.toBe('white')
  await expect.element(notice).toHaveStyle({
    backgroundColor: darkTheme.getPropertyValue('--popover').trim(),
    color: darkTheme.getPropertyValue('--success').trim(),
  })
})

it.each([
  ['success', false, 4000],
  ['success', true, 8000],
  ['error', false, 8000],
  ['error', true, 8000],
] as const)(
  'dismisses %s with action=%s after %i ms',
  async (type, withAction, duration) => {
    render(<Example type={type} withAction={withAction} />)
    await page.getByRole('button', { name: 'Show notice' }).click()
    const result = page.getByText('Update result', { exact: true })
    await expect.element(result).toBeVisible()
    await wait(duration - 750)
    expect(result.query()).toBeVisible()
    await expect.element(result, { timeout: 1750 }).not.toBeInTheDocument()
  },
)

it.each(['hover', 'keyboard'] as const)(
  'pauses on %s and resumes the remaining time',
  async (mode) => {
    render(<Example type="success" />)
    const show = page.getByRole('button', { name: 'Show notice' })
    await show.click()
    const result = page.getByText('Update result', { exact: true })
    await expect.element(result).toBeVisible()
    await wait(2000)
    if (mode === 'hover') await result.hover()
    else {
      await userEvent.tab()
      await expect.element(page.getByRole('listitem')).toHaveFocus()
    }
    await wait(4500)
    expect(result.query()).toBeVisible()
    if (mode === 'hover') await show.hover()
    else await userEvent.tab({ shift: true })
    await wait(1000)
    expect(result.query()).toBeVisible()
    await expect.element(result, { timeout: 2000 }).not.toBeInTheDocument()
  },
)

it('stacks consecutive notices and reveals earlier messages on hover', async () => {
  function ExampleStack() {
    const notify = useNotice()
    return (
      <div className="fixed inset-x-0 bottom-0">
        {['First', 'Second', 'Third'].map((title) => (
          <button key={title} onClick={() => notify({ type: 'error', title })}>
            Show {title}
          </button>
        ))}
        <Toaster />
      </div>
    )
  }
  render(<ExampleStack />)
  for (const title of ['First', 'Second', 'Third']) {
    await page.getByRole('button', { name: 'Show ' + title }).click()
  }
  const first = page.getByText('First', { exact: true })
  const third = page.getByText('Third', { exact: true })
  await expect.element(third).toBeVisible()
  const firstCard = page.getByRole('listitem').filter({ has: first })
  const thirdCard = page.getByRole('listitem').filter({ has: third })
  const overlaps = () =>
    firstCard.element().getBoundingClientRect().top <
    thirdCard.element().getBoundingClientRect().bottom
  await expect.poll(overlaps).toBe(true)
  await third.hover()
  await expect.poll(overlaps).toBe(false)
  await expect.element(first).toBeVisible()
  await expect.element(page.getByText('Second', { exact: true })).toBeVisible()
  await expect.element(third).toBeVisible()
})

it('clips the countdown control to the rounded top corners', async () => {
  render(<Example type="error" />)
  await page.getByRole('button', { name: 'Show notice' }).click()
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByText('Update result', { exact: true }) })
  await card.hover()
  const dismiss = page
    .getByRole('button', { name: 'Dismiss notification' })
    .element()
  const { left, right, top, width } = card.element().getBoundingClientRect()
  const hitsBar = (x: number) =>
    dismiss.contains(document.elementFromPoint(x, top + 2))
  expect(hitsBar(left + width / 2)).toBe(true)
  expect(hitsBar(left + 2)).toBe(false)
  expect(hitsBar(right - 2)).toBe(false)
})
